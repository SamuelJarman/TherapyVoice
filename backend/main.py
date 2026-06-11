import os
import tempfile
from contextlib import asynccontextmanager
from datetime import date
from typing import Optional

from apscheduler.schedulers.background import BackgroundScheduler
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Security, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field

import job_queue
from auth import (
    authenticate_user,
    bearer,
    change_password,
    create_token,
    is_pin_configured,
    register_user,
    validate_token,
)
from audit import init_audit_log, audit_log, get_log
from calendar_service import fetch_appointments
from database import (
    count_users,
    create_job,
    delete_expired_notes,
    delete_note,
    delete_old_jobs,
    delete_user,
    get_job,
    get_note,
    get_user_by_id,
    init_db,
    update_user_display_name,
    update_user_ical_url,
)
from profile_service import add_example, add_feedback, add_preference, get_profile, save_profile
from prompt_config import CUSTOM_FORMAT_KEY, NOTE_FORMATS
from transcription_service import load_model

load_dotenv()

scheduler = BackgroundScheduler()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    init_audit_log()
    load_model()
    scheduler.add_job(delete_expired_notes, "interval", hours=1)
    scheduler.add_job(delete_old_jobs, "interval", hours=24)
    scheduler.start()
    yield
    scheduler.shutdown()
    job_queue.shutdown()


app = FastAPI(title="TherapyVoice API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class RegisterRequest(BaseModel):
    username: str
    password: str
    display_name: str = ""


class LoginRequest(BaseModel):
    username: str
    password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class DisplayNameRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=80)


class IcalUrlRequest(BaseModel):
    ical_url: str = Field(default="", max_length=500)


class ProfileUpdateRequest(BaseModel):
    note_format: str = ""
    custom_format: str = ""
    tone: str = ""
    style: str = ""
    preferences: list = []
    good_note_examples: list = []
    feedback_history: list = []
    custom_instructions: str = ""


class ExampleRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


class PreferenceRequest(BaseModel):
    text: str = Field(min_length=1, max_length=150)


class FeedbackRequest(BaseModel):
    note_id: Optional[int] = None
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=200)


def _public_user(user: dict) -> dict:
    return {
        "id": user["id"],
        "username": user["username"],
        "display_name": user["display_name"],
        "ical_url": user.get("ical_url") or "",
    }


@app.get("/health")
def health():
    return {"status": "ok"}


# ── Auth ─────────────────────────────────────────────────────────────────────

@app.get("/auth/status")
def auth_status():
    return {
        "registered": count_users() > 0,
        # Deprecated PIN auth — reported only so old clients can prompt an upgrade
        "pin_configured": is_pin_configured(),
    }


@app.post("/auth/register")
def register(
    body: RegisterRequest,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(bearer),
):
    # First user self-registers (onboarding); after that only an authenticated
    # user can add accounts (admin-only for now).
    if count_users() > 0:
        session = validate_token(credentials)
        audit_log("USER_REGISTER_BY_ADMIN", user_id=session["user_id"], detail=body.username)
    user = register_user(body.username, body.password, body.display_name)
    audit_log("USER_REGISTERED", user_id=user["id"], detail=user["username"])
    return {"token": create_token(user["id"], user["username"]), "user": _public_user(user)}


@app.post("/auth/login")
def login(body: LoginRequest):
    user = authenticate_user(body.username, body.password)
    if not user:
        audit_log("LOGIN_FAILED", detail=body.username)
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    audit_log("LOGIN_SUCCESS", user_id=user["id"])
    return {"token": create_token(user["id"], user["username"]), "user": _public_user(user)}


@app.get("/auth/me")
def me(session=Depends(validate_token)):
    user = get_user_by_id(session["user_id"])
    if not user:
        raise HTTPException(status_code=401, detail="Account no longer exists")
    return _public_user(user)


@app.post("/auth/change-password")
def change_password_endpoint(body: ChangePasswordRequest, session=Depends(validate_token)):
    change_password(session["user_id"], body.current_password, body.new_password)
    audit_log("PASSWORD_CHANGED", user_id=session["user_id"])
    return {"token": create_token(session["user_id"], session["username"])}


@app.post("/auth/display-name")
def set_display_name(body: DisplayNameRequest, session=Depends(validate_token)):
    update_user_display_name(session["user_id"], body.display_name.strip())
    audit_log("DISPLAY_NAME_CHANGED", user_id=session["user_id"])
    return me(session)


@app.post("/auth/ical-url")
def set_ical_url(body: IcalUrlRequest, session=Depends(validate_token)):
    url = body.ical_url.strip()
    if url and not url.startswith(("https://", "http://", "webcal://")):
        raise HTTPException(status_code=400, detail="URL must start with https://, http:// or webcal://")
    update_user_ical_url(session["user_id"], url)
    audit_log("ICAL_URL_CHANGED", user_id=session["user_id"])
    return me(session)


@app.delete("/auth/me")
def delete_account(session=Depends(validate_token)):
    audit_log("ACCOUNT_DELETED", user_id=session["user_id"], detail=session["username"])
    delete_user(session["user_id"])
    return {"status": "deleted"}


# ── Appointments ─────────────────────────────────────────────────────────────

@app.get("/appointments")
def get_appointments(date_str: str = None, session=Depends(validate_token)):
    if date_str:
        try:
            for_date = date.fromisoformat(date_str)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")
    else:
        for_date = date.today()

    # Each user can have their own feed; ICAL_FEED_URL in .env is the fallback
    user = get_user_by_id(session["user_id"]) or {}
    appointments = fetch_appointments(for_date, ical_url=user.get("ical_url"))
    for appt in appointments:
        appt["has_note"] = get_note(appt["id"], session["user_id"]) is not None
    audit_log("APPOINTMENTS_VIEWED", user_id=session["user_id"], detail=for_date.isoformat())
    return {"date": for_date.isoformat(), "appointments": appointments}


# ── Notes (async job queue) ──────────────────────────────────────────────────

@app.post("/notes/{appointment_id}")
async def create_note(
    appointment_id: str,
    audio: UploadFile = File(...),
    note_format: str = Form(""),       # per-note override; empty = use profile
    instructions: str = Form(""),      # one-off guidance for this note only
    session=Depends(validate_token),
):
    suffix = os.path.splitext(audio.filename)[1] or ".webm"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await audio.read())
        tmp_path = tmp.name

    options = {
        "note_format": note_format.strip()[:20],
        "instructions": instructions.strip()[:300],
    }
    job_id = create_job(session["user_id"], appointment_id)
    job_queue.enqueue(job_id, session["user_id"], appointment_id, tmp_path, options)
    audit_log("NOTE_JOB_QUEUED", user_id=session["user_id"], appointment_id=appointment_id)

    return {"job_id": job_id, "status": "queued"}


@app.get("/jobs/{job_id}")
def job_status(job_id: str, session=Depends(validate_token)):
    job = get_job(job_id, session["user_id"])
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return {
        "job_id": job["id"],
        "appointment_id": job["appointment_id"],
        "status": job["status"],
        "error": job["error"],
        "note_id": job["result_note_id"],
    }


@app.get("/notes/{appointment_id}")
def get_existing_note(appointment_id: str, session=Depends(validate_token)):
    note = get_note(appointment_id, session["user_id"])
    if not note:
        raise HTTPException(status_code=404, detail="Note not found or expired")
    audit_log("NOTE_VIEWED", user_id=session["user_id"], appointment_id=appointment_id)
    return note


@app.delete("/notes/{appointment_id}")
def remove_note(appointment_id: str, session=Depends(validate_token)):
    delete_note(appointment_id, session["user_id"])
    audit_log("NOTE_DELETED", user_id=session["user_id"], appointment_id=appointment_id)
    return {"status": "deleted"}


# ── Therapist profile / personalisation ──────────────────────────────────────

@app.get("/profile/formats")
def list_note_formats(_=Depends(validate_token)):
    """Available note formats, so the frontend stays in sync with prompt_config."""
    formats = [
        {"key": key, "name": fmt["name"], "sections": [s[0] for s in fmt["sections"]]}
        for key, fmt in NOTE_FORMATS.items()
    ]
    formats.append({"key": CUSTOM_FORMAT_KEY, "name": "Custom format", "sections": []})
    return {"formats": formats}


@app.get("/profile")
def read_profile(session=Depends(validate_token)):
    return get_profile(session["user_id"])


@app.put("/profile")
def update_profile(body: ProfileUpdateRequest, session=Depends(validate_token)):
    profile = save_profile(session["user_id"], body.model_dump())
    audit_log("PROFILE_UPDATED", user_id=session["user_id"])
    return profile


@app.post("/profile/example")
def add_profile_example(body: ExampleRequest, session=Depends(validate_token)):
    profile = add_example(session["user_id"], body.text)
    audit_log("PROFILE_EXAMPLE_ADDED", user_id=session["user_id"])
    return profile


@app.post("/profile/preference")
def add_profile_preference(body: PreferenceRequest, session=Depends(validate_token)):
    profile = add_preference(session["user_id"], body.text)
    audit_log("PROFILE_PREFERENCE_ADDED", user_id=session["user_id"])
    return profile


@app.post("/profile/feedback")
def add_profile_feedback(body: FeedbackRequest, session=Depends(validate_token)):
    profile = add_feedback(session["user_id"], body.note_id, body.rating, body.comment)
    audit_log("NOTE_FEEDBACK", user_id=session["user_id"], detail=f"rating={body.rating}")
    return profile


@app.get("/audit-log")
def view_audit_log(session=Depends(validate_token)):
    return {"entries": get_log(limit=200, user_id=session["user_id"])}
