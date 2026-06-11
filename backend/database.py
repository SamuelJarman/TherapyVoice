import sqlite3
import os
from datetime import datetime, timedelta
from dotenv import load_dotenv
from cryptography.fernet import Fernet

load_dotenv()

DB_PATH = os.path.join(os.path.dirname(__file__), "therapyvoice.db")
NOTE_TTL_HOURS = int(os.getenv("NOTE_TTL_HOURS", 24))


def _get_fernet() -> Fernet:
    key = os.getenv("DB_ENCRYPTION_KEY")
    if not key:
        raise RuntimeError("DB_ENCRYPTION_KEY not set in .env")
    return Fernet(key.encode())


def _encrypt(value: str) -> str:
    return _get_fernet().encrypt(value.encode()).decode()


def _decrypt(value: str) -> str:
    return _get_fernet().decrypt(value.encode()).decode()


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS appointments (
                id TEXT PRIMARY KEY,
                client_name TEXT NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL,
                date TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                appointment_id TEXT NOT NULL,
                transcript TEXT,
                note_text TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            )
        """)
        conn.commit()


def save_note(appointment_id: str, transcript: str, note_text: str):
    now = datetime.utcnow()
    expires_at = now + timedelta(hours=NOTE_TTL_HOURS)
    with get_connection() as conn:
        conn.execute("DELETE FROM notes WHERE appointment_id = ?", (appointment_id,))
        conn.execute(
            "INSERT INTO notes (appointment_id, transcript, note_text, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
            (
                appointment_id,
                _encrypt(transcript),
                _encrypt(note_text),
                now.isoformat(),
                expires_at.isoformat(),
            )
        )
        conn.commit()


def get_note(appointment_id: str):
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM notes WHERE appointment_id = ? AND expires_at > ?",
            (appointment_id, datetime.utcnow().isoformat())
        ).fetchone()
        if not row:
            return None
        note = dict(row)
        note["transcript"] = _decrypt(note["transcript"]) if note["transcript"] else ""
        note["note_text"] = _decrypt(note["note_text"])
        return note


def delete_note(appointment_id: str):
    with get_connection() as conn:
        conn.execute("DELETE FROM notes WHERE appointment_id = ?", (appointment_id,))
        conn.commit()


def delete_expired_notes():
    with get_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM notes WHERE expires_at <= ?",
            (datetime.utcnow().isoformat(),)
        )
        conn.commit()
        return cursor.rowcount


if __name__ == "__main__":
    init_db()
    print("DB initialised")

    save_note("test-appt-1", "She talked about her week.", "DAP note test content.")
    note = get_note("test-appt-1")
    print(f"Saved and retrieved note: {note['note_text']}")
    print(f"Transcript: {note['transcript']}")

    # Verify it's actually encrypted in the DB
    conn = sqlite3.connect(DB_PATH)
    raw = conn.execute("SELECT note_text FROM notes WHERE appointment_id = 'test-appt-1'").fetchone()
    conn.close()
    assert raw[0] != "DAP note test content.", "ERROR: note stored in plain text!"
    print("Encryption verified — raw DB value is encrypted")

    deleted = delete_expired_notes()
    print(f"Expired notes deleted: {deleted}")

    delete_note("test-appt-1")
    print("Test note cleaned up")
    print("All database tests passed")
