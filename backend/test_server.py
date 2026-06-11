"""Throwaway dev server for UI verification: temp DB, ML mocked, plain HTTP.
Run: venv/bin/python test_server.py  (listens on 127.0.0.1:8766)
"""
import tempfile

import database
import audit

_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False).name
database.DB_PATH = _tmp_db
audit.DB_PATH = _tmp_db

import job_queue
job_queue.transcribe = lambda path: "Client discussed work stress this session."
job_queue.generate_note = (
    lambda t, c, p=None: f"DATA:\nMocked note for {c}.\n\nASSESSMENT:\nDoing fine.\n\nPLAN:\nContinue."
)

import transcription_service
transcription_service.load_model = lambda: None  # skip whisper download/load

import main  # noqa: E402  (imports after patching)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(main.app, host="127.0.0.1", port=8766)
