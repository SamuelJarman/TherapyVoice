import sqlite3
import os
from datetime import datetime
from dotenv import load_dotenv

load_dotenv()

DB_PATH = os.path.join(os.path.dirname(__file__), "therapyvoice.db")


def init_audit_log():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                action TEXT NOT NULL,
                user_id INTEGER,
                appointment_id TEXT,
                detail TEXT
            )
        """)
        # Migration for databases created before multi-user support
        cols = [c[1] for c in conn.execute("PRAGMA table_info(audit_log)").fetchall()]
        if "user_id" not in cols:
            conn.execute("ALTER TABLE audit_log ADD COLUMN user_id INTEGER")
        conn.commit()


def audit_log(action: str, user_id: int = None, appointment_id: str = None, detail: str = None):
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO audit_log (timestamp, action, user_id, appointment_id, detail) VALUES (?, ?, ?, ?, ?)",
            (datetime.utcnow().isoformat(), action, user_id, appointment_id, detail)
        )
        conn.commit()


def get_log(limit: int = 100, user_id: int = None):
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        if user_id is not None:
            rows = conn.execute(
                "SELECT * FROM audit_log WHERE user_id = ? ORDER BY timestamp DESC LIMIT ?",
                (user_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT ?", (limit,)
            ).fetchall()
        return [dict(r) for r in rows]
