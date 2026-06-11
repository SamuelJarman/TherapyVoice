"""Async job queue for note generation.

POST /notes/{appointment_id} enqueues a job and returns immediately; plain
threads (not APScheduler) do the slow transcribe/generate work. Jobs from
different users run concurrently on a thread pool (max 4 workers), but each
user's jobs are processed one at a time via a per-user queue.Queue.
"""
import os
import queue
import threading
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

from audit import audit_log
from calendar_service import fetch_appointments
from database import get_user_by_id, save_note, update_job
from note_service import generate_note
from profile_service import get_profile
from transcription_service import transcribe

MAX_WORKERS = 4

_executor = ThreadPoolExecutor(max_workers=MAX_WORKERS, thread_name_prefix="notejob")
_user_queues: dict = {}      # user_id -> queue.Queue of Job
_active_users: set = set()   # users with a drain worker running
_lock = threading.Lock()


@dataclass
class Job:
    job_id: str
    user_id: int
    appointment_id: str
    audio_path: str
    options: dict


def enqueue(job_id: str, user_id: int, appointment_id: str, audio_path: str, options: dict = None):
    job = Job(job_id, user_id, appointment_id, audio_path, options or {})
    with _lock:
        if user_id not in _user_queues:
            _user_queues[user_id] = queue.Queue()
        _user_queues[user_id].put(job)
        if user_id not in _active_users:
            _active_users.add(user_id)
            _executor.submit(_drain_user_queue, user_id)


def _drain_user_queue(user_id: int):
    """Process this user's jobs one at a time until their queue is empty."""
    q = _user_queues[user_id]
    while True:
        try:
            job = q.get_nowait()
        except queue.Empty:
            with _lock:
                # Re-check under the lock: a job may have landed between
                # get_nowait() failing and us giving up the active slot.
                if q.empty():
                    _active_users.discard(user_id)
                    return
            continue
        _process_job(job)


def _process_job(job: Job):
    update_job(job.job_id, "processing")
    try:
        transcript = transcribe(job.audio_path)

        user = get_user_by_id(job.user_id) or {}
        client_name = "Client"
        for appt in fetch_appointments(ical_url=user.get("ical_url")):
            if appt["id"] == job.appointment_id:
                client_name = appt["client_name"]
                break

        profile = get_profile(job.user_id)
        # Per-note options chosen on the submission screen override the profile
        if job.options.get("note_format"):
            profile["note_format"] = job.options["note_format"]
        if job.options.get("instructions"):
            extra = f"For this note specifically: {job.options['instructions']}"
            profile["custom_instructions"] = (
                f"{profile['custom_instructions']}\n{extra}".strip()
            )
        note_text = generate_note(transcript, client_name, profile)
        note_id = save_note(job.appointment_id, job.user_id, transcript, note_text)

        update_job(job.job_id, "done", result_note_id=note_id)
        audit_log("NOTE_CREATED", user_id=job.user_id,
                  appointment_id=job.appointment_id, detail=client_name)
    except Exception as e:
        update_job(job.job_id, "failed", error=str(e)[:500])
        audit_log("NOTE_FAILED", user_id=job.user_id,
                  appointment_id=job.appointment_id, detail=str(e)[:200])
    finally:
        if os.path.exists(job.audio_path):
            os.unlink(job.audio_path)


def shutdown():
    _executor.shutdown(wait=False)
