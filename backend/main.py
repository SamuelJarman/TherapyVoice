import os
import tempfile
from contextlib import asynccontextmanager
from datetime import date

from apscheduler.schedulers.background import BackgroundScheduler
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from auth import create_token, is_pin_configured, set_pin, validate_token, verify_pin
from audit import init_audit_log, audit_log, get_log
from calendar_service import fetch_appointments
from database import delete_expired_notes, delete_note, get_note, init_db, save_note
from note_service import generate_note
from transcription_service import load_model, transcribe

load_dotenv()

scheduler = BackgroundScheduler()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    init_audit_log()
    load_model()
    scheduler.add_job(delete_expired_notes, "interval", hours=1)
    scheduler.start()
    yield
    scheduler.shutdown()


app = FastAPI(title="TherapyVoice API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class PinRequest(BaseModel):
    pin: str


class ChangePinRequest(BaseModel):
    current_pin: str
    new_pin: str


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/auth/status")
def auth_status():
    return {"pin_configured": is_pin_configured()}


@app.post("/auth/setup")
def setup_pin(body: PinRequest):
    if is_pin_configured():
        raise HTTPException(status_code=400, detail="PIN already configured")
    if len(body.pin) < 4:
        raise HTTPException(status_code=400, detail="PIN must be at least 4 digits")
    set_pin(body.pin)
    return {"token": create_token()}


@app.post("/auth/login")
def login(body: PinRequest):
    if not is_pin_configured():
        raise HTTPException(status_code=400, detail="PIN not configured")
    if not verify_pin(body.pin):
        audit_log("LOGIN_FAILED")
        raise HTTPException(status_code=401, detail="Incorrect PIN")
    audit_log("LOGIN_SUCCESS")
    return {"token": create_token()}


@app.post("/auth/change-pin")
def change_pin(body: ChangePinRequest, _=Depends(validate_token)):
    if not verify_pin(body.current_pin):
        audit_log("PIN_CHANGE_FAILED")
        raise HTTPException(status_code=401, detail="Current PIN is incorrect")
    if len(body.new_pin) < 4:
        raise HTTPException(status_code=400, detail="New PIN must be at least 4 digits")
    set_pin(body.new_pin)
    audit_log("PIN_CHANGED")
    return {"token": create_token()}


@app.get("/appointments")
def get_appointments(date_str: str = None, _=Depends(validate_token)):
    if date_str:
        try:
            for_date = date.fromisoformat(date_str)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")
    else:
        for_date = date.today()

    appointments = fetch_appointments(for_date)
    for appt in appointments:
        appt["has_note"] = get_note(appt["id"]) is not None
    audit_log("APPOINTMENTS_VIEWED", detail=for_date.isoformat())
    return {"date": for_date.isoformat(), "appointments": appointments}


@app.post("/notes/{appointment_id}")
async def create_note(appointment_id: str, audio: UploadFile = File(...), _=Depends(validate_token)):
    suffix = os.path.splitext(audio.filename)[1] or ".webm"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await audio.read())
        tmp_path = tmp.name

    try:
        transcript = transcribe(tmp_path)
    except Exception as e:
        os.unlink(tmp_path)
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)}")
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)

    appointments = fetch_appointments()
    client_name = "Client"
    for appt in appointments:
        if appt["id"] == appointment_id:
            client_name = appt["client_name"]
            break

    note_text = generate_note(transcript, client_name)
    save_note(appointment_id, transcript, note_text)
    audit_log("NOTE_CREATED", appointment_id=appointment_id, detail=client_name)

    return {
        "appointment_id": appointment_id,
        "client_name": client_name,
        "transcript": transcript,
        "note": note_text,
    }


@app.get("/notes/{appointment_id}")
def get_existing_note(appointment_id: str, _=Depends(validate_token)):
    note = get_note(appointment_id)
    if not note:
        raise HTTPException(status_code=404, detail="Note not found or expired")
    audit_log("NOTE_VIEWED", appointment_id=appointment_id)
    return note


@app.delete("/notes/{appointment_id}")
def remove_note(appointment_id: str, _=Depends(validate_token)):
    delete_note(appointment_id)
    audit_log("NOTE_DELETED", appointment_id=appointment_id)
    return {"status": "deleted"}


@app.get("/audit-log")
def view_audit_log(_=Depends(validate_token)):
    return {"entries": get_log(limit=200)}
