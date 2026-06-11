"""Throwaway smoke test for the multi-user upgrade. Run: venv/bin/python test_upgrade.py"""
import os
import tempfile
import time

os.environ.setdefault("NOTE_TTL_HOURS", "24")

import database
import audit

# Point both modules at a scratch DB so the real one is untouched
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False).name
database.DB_PATH = _tmp_db
audit.DB_PATH = _tmp_db

import job_queue

# Mock the slow ML bits — we're testing the queue machinery, not whisper/ollama.
# The mock surfaces the profile's format so per-note overrides can be asserted.
job_queue.transcribe = lambda path: "Client discussed work stress this session."
job_queue.generate_note = (
    lambda t, c, p=None: f"DATA:\nMocked note for {c} [format={(p or {}).get('note_format')}] "
                         f"[instr={(p or {}).get('custom_instructions')}].\n\nASSESSMENT:\nok\n\nPLAN:\nok"
)

from fastapi.testclient import TestClient
import main

database.init_db()
audit.init_audit_log()

client = TestClient(main.app)  # no context manager: skip lifespan (whisper load)

def check(cond, msg):
    assert cond, msg
    print(f"  ok: {msg}")

print("auth/status before any users")
r = client.get("/auth/status").json()
check(r["registered"] is False, "no users registered yet")

print("first-user registration is open")
r = client.post("/auth/register", json={"username": "Sam", "password": "hunter2letters", "display_name": "Sam J"})
check(r.status_code == 200, f"register ok ({r.status_code})")
tok1 = r.json()["token"]
check(r.json()["user"]["username"] == "sam", "username normalised to lowercase")

print("short password rejected")
r = client.post("/auth/register", json={"username": "x", "password": "short", "display_name": ""},
                headers={"Authorization": f"Bearer {tok1}"})
check(r.status_code == 400, "password under 8 chars rejected")

print("second registration requires a token")
r = client.post("/auth/register", json={"username": "jane", "password": "password123", "display_name": "Jane"})
check(r.status_code == 401, "anonymous second registration blocked")
r = client.post("/auth/register", json={"username": "jane", "password": "password123", "display_name": "Jane"},
                headers={"Authorization": f"Bearer {tok1}"})
check(r.status_code == 200, "admin-authorised registration works")
tok2 = r.json()["token"]

print("login + me")
r = client.post("/auth/login", json={"username": "sam", "password": "wrongwrong"})
check(r.status_code == 401, "wrong password rejected")
r = client.post("/auth/login", json={"username": "sam", "password": "hunter2letters"})
check(r.status_code == 200, "login ok")
r = client.get("/auth/me", headers={"Authorization": f"Bearer {tok1}"})
check(r.json()["display_name"] == "Sam J", "auth/me returns display name")

print("change password")
r = client.post("/auth/change-password", json={"current_password": "hunter2letters", "new_password": "newpassword9"},
                headers={"Authorization": f"Bearer {tok1}"})
check(r.status_code == 200, "change-password ok")
check(client.post("/auth/login", json={"username": "sam", "password": "newpassword9"}).status_code == 200,
      "new password works")

print("job queue end-to-end (mocked ML)")
files = {"audio": ("rec.webm", b"fake-bytes", "audio/webm")}
r = client.post("/notes/mock-1", files=files, headers={"Authorization": f"Bearer {tok1}"})
check(r.status_code == 200 and r.json()["status"] == "queued", "job queued, returns immediately")
job_id = r.json()["job_id"]
for _ in range(50):
    j = client.get(f"/jobs/{job_id}", headers={"Authorization": f"Bearer {tok1}"}).json()
    if j["status"] in ("done", "failed"):
        break
    time.sleep(0.1)
check(j["status"] == "done", f"job completed: {j}")
check(j["note_id"] is not None, "job carries result note id")

print("per-note generation options")
files = {"audio": ("rec.webm", b"fake-bytes", "audio/webm")}
r = client.post("/notes/mock-2", files=files,
                data={"note_format": "BIRP", "instructions": "Mention the EMDR work"},
                headers={"Authorization": f"Bearer {tok1}"})
check(r.status_code == 200, "submission with options accepted")
job_id2 = r.json()["job_id"]
for _ in range(50):
    j2 = client.get(f"/jobs/{job_id2}", headers={"Authorization": f"Bearer {tok1}"}).json()
    if j2["status"] in ("done", "failed"):
        break
    time.sleep(0.1)
check(j2["status"] == "done", f"options job completed: {j2}")
note2 = client.get("/notes/mock-2", headers={"Authorization": f"Bearer {tok1}"}).json()
check("format=BIRP" in note2["note_text"], "per-note format override reached generation")
check("Mention the EMDR work" in note2["note_text"], "one-off instructions reached generation")

print("per-user iCal URL")
r = client.post("/auth/ical-url", json={"ical_url": "ftp://bad"}, headers={"Authorization": f"Bearer {tok1}"})
check(r.status_code == 400, "invalid scheme rejected")
r = client.post("/auth/ical-url", json={"ical_url": "webcal://example.com/feed.ics"},
                headers={"Authorization": f"Bearer {tok1}"})
check(r.status_code == 200 and r.json()["ical_url"] == "webcal://example.com/feed.ics", "ical url saved")
r = client.get("/auth/me", headers={"Authorization": f"Bearer {tok1}"}).json()
check(r["ical_url"] == "webcal://example.com/feed.ics", "ical url returned by /auth/me")
r = client.post("/auth/ical-url", json={"ical_url": ""}, headers={"Authorization": f"Bearer {tok1}"})
check(r.status_code == 200 and r.json()["ical_url"] == "", "ical url can be cleared")

print("client names are privacy-safe initials")
from calendar_service import derive_client_name
check(derive_client_name("Kacey Wilson Appointment") == "K.W.", "full name becomes initials")
check(derive_client_name("B.J. & E.J. Appointment") == "B.J. & E.J.", "existing initials kept")

print("per-user isolation")
r = client.get(f"/jobs/{job_id}", headers={"Authorization": f"Bearer {tok2}"})
check(r.status_code == 404, "user 2 cannot see user 1's job")
r = client.get("/notes/mock-1", headers={"Authorization": f"Bearer {tok1}"})
check(r.status_code == 200 and "Mocked note" in r.json()["note_text"], "owner can read note (decrypted)")
r = client.get("/notes/mock-1", headers={"Authorization": f"Bearer {tok2}"})
check(r.status_code == 404, "user 2 cannot see user 1's note")
r = client.get("/appointments", headers={"Authorization": f"Bearer {tok1}"}).json()
appt1 = next(a for a in r["appointments"] if a["id"] == "mock-1")
check(appt1["has_note"] is True, "has_note true for owner")
r = client.get("/appointments", headers={"Authorization": f"Bearer {tok2}"}).json()
appt1 = next(a for a in r["appointments"] if a["id"] == "mock-1")
check(appt1["has_note"] is False, "has_note false for other user (shared calendar, per-user status)")

print("profile system")
r = client.get("/profile", headers={"Authorization": f"Bearer {tok1}"}).json()
check(r["tone"] == "professional and concise", "default profile returned")
big = {"tone": "warm and clinical", "style": "first person", "custom_instructions": "z" * 900,
       "good_note_examples": ["a", "b", "c", "d", "e"], "feedback_history": []}
r = client.put("/profile", json=big, headers={"Authorization": f"Bearer {tok1}"}).json()
check(len(r["custom_instructions"]) == 500, "custom_instructions capped at 500")
check(r["good_note_examples"] == ["c", "d", "e"], "examples capped at 3, oldest dropped")
r = client.post("/profile/example", json={"text": "f"}, headers={"Authorization": f"Bearer {tok1}"}).json()
check(r["good_note_examples"] == ["d", "e", "f"], "adding 4th example drops oldest")
for i in range(12):
    r = client.post("/profile/feedback", json={"note_id": i, "rating": 5, "comment": f"fb{i}"},
                    headers={"Authorization": f"Bearer {tok1}"}).json()
check(len(r["feedback_history"]) == 10 and r["feedback_history"][0]["comment"] == "fb2",
      "feedback history capped at 10 most recent")
r = client.get("/profile", headers={"Authorization": f"Bearer {tok2}"}).json()
check(r["tone"] == "professional and concise", "user 2 has own untouched profile")

print("note formats")
r = client.get("/profile/formats", headers={"Authorization": f"Bearer {tok1}"}).json()
keys = [f["key"] for f in r["formats"]]
check({"DAP", "SOAP", "BIRP", "GIRP", "PIRP", "PIE", "custom"} <= set(keys), f"all formats listed: {keys}")
r = client.get("/profile", headers={"Authorization": f"Bearer {tok1}"}).json()
check(r["note_format"] == "DAP", "default format is DAP")
r = client.put("/profile", json={**r, "note_format": "SOAP"}, headers={"Authorization": f"Bearer {tok1}"}).json()
check(r["note_format"] == "SOAP", "format switch to SOAP persists")
from prompt_config import build_system_prompt as bsp
check("SUBJECTIVE" in bsp(r) and "OBJECTIVE" in bsp(r), "SOAP sections appear in prompt")
r = client.put("/profile", json={**r, "note_format": "NONSENSE"}, headers={"Authorization": f"Bearer {tok1}"}).json()
check(r["note_format"] == "DAP", "unknown format falls back to DAP")
r = client.put("/profile", json={**r, "note_format": "custom", "custom_format": "Sections: STORY then TAKEAWAYS then NEXT STEPS"},
               headers={"Authorization": f"Bearer {tok1}"}).json()
check(r["note_format"] == "custom", "custom format persists")
check("TAKEAWAYS" in bsp(r), "custom format text drives the prompt")

print("preferences accumulate over time")
for i in range(14):
    r = client.post("/profile/preference", json={"text": f"pref{i}"}, headers={"Authorization": f"Bearer {tok1}"}).json()
check(len(r["preferences"]) == 12 and r["preferences"][0] == "pref2", "preferences capped at 12, oldest dropped")
check("pref13" in bsp(r), "preferences appear in prompt")

print("profile feeds the prompt")
from prompt_config import build_system_prompt
p = client.get("/profile", headers={"Authorization": f"Bearer {tok1}"}).json()
sp = build_system_prompt(p)
check("warm and clinical" in sp and "Example 1" in sp and "fb11" in sp, "prompt includes tone, examples, feedback")

print("account deletion")
r = client.delete("/auth/me", headers={"Authorization": f"Bearer {tok2}"})
check(r.status_code == 200, "delete account ok")
check(client.get("/auth/me", headers={"Authorization": f"Bearer {tok2}"}).status_code == 401,
      "deleted user can no longer authenticate")

print("\nALL SMOKE TESTS PASSED")
os.unlink(_tmp_db)
