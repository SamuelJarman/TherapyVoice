import sqlite3
import os
import uuid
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


def _column_exists(conn, table: str, column: str) -> bool:
    cols = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return any(c["name"] == column for c in cols)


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
                user_id INTEGER,
                transcript TEXT,
                note_text TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            )
        """)
        # Migration for databases created before multi-user support
        if not _column_exists(conn, "notes", "user_id"):
            conn.execute("ALTER TABLE notes ADD COLUMN user_id INTEGER")
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                display_name TEXT NOT NULL,
                ical_url TEXT,
                created_at TEXT NOT NULL
            )
        """)
        if not _column_exists(conn, "users", "ical_url"):
            conn.execute("ALTER TABLE users ADD COLUMN ical_url TEXT")
        conn.execute("""
            CREATE TABLE IF NOT EXISTS jobs (
                id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                appointment_id TEXT NOT NULL,
                status TEXT NOT NULL,
                error TEXT,
                result_note_id INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS user_profiles (
                user_id INTEGER PRIMARY KEY,
                profile_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        conn.commit()


# ── Users ────────────────────────────────────────────────────────────────────

def count_users() -> int:
    with get_connection() as conn:
        return conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]


def create_user(username: str, password_hash: str, display_name: str):
    with get_connection() as conn:
        cursor = conn.execute(
            "INSERT INTO users (username, password_hash, display_name, created_at) VALUES (?, ?, ?, ?)",
            (username, password_hash, display_name, datetime.utcnow().isoformat()),
        )
        conn.commit()
        return get_user_by_id(cursor.lastrowid)


def get_user_by_username(username: str):
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
        return dict(row) if row else None


def get_user_by_id(user_id: int):
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row) if row else None


def update_user_password(user_id: int, password_hash: str):
    with get_connection() as conn:
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, user_id))
        conn.commit()


def update_user_display_name(user_id: int, display_name: str):
    with get_connection() as conn:
        conn.execute("UPDATE users SET display_name = ? WHERE id = ?", (display_name, user_id))
        conn.commit()


def update_user_ical_url(user_id: int, ical_url: str):
    with get_connection() as conn:
        conn.execute("UPDATE users SET ical_url = ? WHERE id = ?", (ical_url or None, user_id))
        conn.commit()


def delete_user(user_id: int):
    with get_connection() as conn:
        conn.execute("DELETE FROM notes WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM jobs WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM user_profiles WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        conn.commit()


# ── Notes (always scoped to a user) ─────────────────────────────────────────

def save_note(appointment_id: str, user_id: int, transcript: str, note_text: str) -> int:
    now = datetime.utcnow()
    expires_at = now + timedelta(hours=NOTE_TTL_HOURS)
    with get_connection() as conn:
        conn.execute(
            "DELETE FROM notes WHERE appointment_id = ? AND user_id = ?",
            (appointment_id, user_id),
        )
        cursor = conn.execute(
            "INSERT INTO notes (appointment_id, user_id, transcript, note_text, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
            (
                appointment_id,
                user_id,
                _encrypt(transcript),
                _encrypt(note_text),
                now.isoformat(),
                expires_at.isoformat(),
            )
        )
        conn.commit()
        return cursor.lastrowid


def get_note(appointment_id: str, user_id: int):
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM notes WHERE appointment_id = ? AND user_id = ? AND expires_at > ?",
            (appointment_id, user_id, datetime.utcnow().isoformat())
        ).fetchone()
        if not row:
            return None
        note = dict(row)
        note["transcript"] = _decrypt(note["transcript"]) if note["transcript"] else ""
        note["note_text"] = _decrypt(note["note_text"])
        return note


def delete_note(appointment_id: str, user_id: int):
    with get_connection() as conn:
        conn.execute(
            "DELETE FROM notes WHERE appointment_id = ? AND user_id = ?",
            (appointment_id, user_id),
        )
        conn.commit()


def delete_expired_notes():
    # TTL cleanup runs across all users; user isolation is enforced on reads/writes.
    with get_connection() as conn:
        cursor = conn.execute(
            "DELETE FROM notes WHERE expires_at <= ?",
            (datetime.utcnow().isoformat(),)
        )
        conn.commit()
        return cursor.rowcount


# ── Jobs ─────────────────────────────────────────────────────────────────────

def create_job(user_id: int, appointment_id: str) -> str:
    job_id = str(uuid.uuid4())
    now = datetime.utcnow().isoformat()
    with get_connection() as conn:
        conn.execute(
            "INSERT INTO jobs (id, user_id, appointment_id, status, created_at, updated_at) VALUES (?, ?, ?, 'queued', ?, ?)",
            (job_id, user_id, appointment_id, now, now),
        )
        conn.commit()
    return job_id


def get_job(job_id: str, user_id: int):
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM jobs WHERE id = ? AND user_id = ?", (job_id, user_id)
        ).fetchone()
        return dict(row) if row else None


def update_job(job_id: str, status: str, error: str = None, result_note_id: int = None):
    with get_connection() as conn:
        conn.execute(
            "UPDATE jobs SET status = ?, error = ?, result_note_id = ?, updated_at = ? WHERE id = ?",
            (status, error, result_note_id, datetime.utcnow().isoformat(), job_id),
        )
        conn.commit()


def delete_old_jobs(days: int = 7):
    cutoff = (datetime.utcnow() - timedelta(days=days)).isoformat()
    with get_connection() as conn:
        conn.execute("DELETE FROM jobs WHERE created_at <= ?", (cutoff,))
        conn.commit()


# ── User profiles ────────────────────────────────────────────────────────────

def get_profile_json(user_id: int):
    with get_connection() as conn:
        row = conn.execute(
            "SELECT profile_json FROM user_profiles WHERE user_id = ?", (user_id,)
        ).fetchone()
        return row["profile_json"] if row else None


def save_profile_json(user_id: int, profile_json: str):
    with get_connection() as conn:
        conn.execute(
            """INSERT INTO user_profiles (user_id, profile_json, updated_at) VALUES (?, ?, ?)
               ON CONFLICT(user_id) DO UPDATE SET profile_json = excluded.profile_json, updated_at = excluded.updated_at""",
            (user_id, profile_json, datetime.utcnow().isoformat()),
        )
        conn.commit()


if __name__ == "__main__":
    init_db()
    print("DB initialised")

    save_note("test-appt-1", 999, "She talked about her week.", "DAP note test content.")
    note = get_note("test-appt-1", 999)
    print(f"Saved and retrieved note: {note['note_text']}")
    print(f"Transcript: {note['transcript']}")

    # User isolation: another user must not see this note
    assert get_note("test-appt-1", 998) is None, "ERROR: note visible to another user!"
    print("User isolation verified")

    # Verify it's actually encrypted in the DB
    conn = sqlite3.connect(DB_PATH)
    raw = conn.execute("SELECT note_text FROM notes WHERE appointment_id = 'test-appt-1'").fetchone()
    conn.close()
    assert raw[0] != "DAP note test content.", "ERROR: note stored in plain text!"
    print("Encryption verified — raw DB value is encrypted")

    deleted = delete_expired_notes()
    print(f"Expired notes deleted: {deleted}")

    delete_note("test-appt-1", 999)
    print("Test note cleaned up")
    print("All database tests passed")
