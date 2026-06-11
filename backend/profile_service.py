"""Per-user AI personalisation profile.

Stored as structured JSON (kept small, a few KB at most) that shapes the
system prompt used for note generation. The profile is meant to be built up
gradually: pick a note format, refine the tone wording, and accumulate
standing preferences and rated examples over time. Limits are enforced on
every write:
  - good_note_examples:  max 3 (oldest dropped first)
  - feedback_history:    10 most recent entries
  - preferences:         max 12 short statements (oldest dropped first)
  - custom_instructions: 500 characters
  - custom_format:       600 characters
"""
import json
from datetime import datetime

from database import get_profile_json, save_profile_json
from prompt_config import CUSTOM_FORMAT_KEY, DEFAULT_FORMAT, NOTE_FORMATS

MAX_EXAMPLES = 3
MAX_FEEDBACK = 10
MAX_PREFERENCES = 12
MAX_PREFERENCE_CHARS = 150
MAX_CUSTOM_INSTRUCTIONS = 500
MAX_CUSTOM_FORMAT = 600
MAX_EXAMPLE_CHARS = 1500
MAX_FEEDBACK_COMMENT = 200

DEFAULT_PROFILE = {
    "note_format": DEFAULT_FORMAT,
    "custom_format": "",
    "tone": "professional and concise",
    "style": "third person, active voice, plain clinical language",
    "preferences": [],
    "good_note_examples": [],
    "feedback_history": [],
    "custom_instructions": "",
}


def get_profile(user_id: int) -> dict:
    raw = get_profile_json(user_id)
    if not raw:
        return dict(DEFAULT_PROFILE)
    try:
        stored = json.loads(raw)
    except (ValueError, TypeError):
        return dict(DEFAULT_PROFILE)
    profile = dict(DEFAULT_PROFILE)
    profile.update({k: v for k, v in stored.items() if k in DEFAULT_PROFILE})
    return profile


def _clean_str_list(values, max_items, max_chars):
    if not isinstance(values, list):
        return []
    cleaned = [str(v).strip()[:max_chars] for v in values if str(v).strip()]
    return cleaned[-max_items:]


def sanitize_profile(profile: dict) -> dict:
    clean = dict(DEFAULT_PROFILE)

    note_format = str(profile.get("note_format") or DEFAULT_FORMAT)
    if note_format not in NOTE_FORMATS and note_format != CUSTOM_FORMAT_KEY:
        note_format = DEFAULT_FORMAT
    clean["note_format"] = note_format
    clean["custom_format"] = str(profile.get("custom_format") or "").strip()[:MAX_CUSTOM_FORMAT]

    tone = str(profile.get("tone") or DEFAULT_PROFILE["tone"])
    style = str(profile.get("style") or DEFAULT_PROFILE["style"])
    clean["tone"] = tone.strip()[:120]
    clean["style"] = style.strip()[:300]

    instructions = str(profile.get("custom_instructions") or "")
    clean["custom_instructions"] = instructions.strip()[:MAX_CUSTOM_INSTRUCTIONS]

    clean["preferences"] = _clean_str_list(
        profile.get("preferences"), MAX_PREFERENCES, MAX_PREFERENCE_CHARS
    )
    clean["good_note_examples"] = _clean_str_list(
        profile.get("good_note_examples"), MAX_EXAMPLES, MAX_EXAMPLE_CHARS
    )

    feedback = profile.get("feedback_history") or []
    if isinstance(feedback, list):
        clean_feedback = []
        for entry in feedback:
            if not isinstance(entry, dict):
                continue
            try:
                rating = max(1, min(5, int(entry.get("rating", 3))))
            except (ValueError, TypeError):
                rating = 3
            clean_feedback.append({
                "note_id": entry.get("note_id"),
                "rating": rating,
                "comment": str(entry.get("comment") or "").strip()[:MAX_FEEDBACK_COMMENT],
                "created_at": entry.get("created_at") or datetime.utcnow().isoformat(),
            })
        clean["feedback_history"] = clean_feedback[-MAX_FEEDBACK:]

    return clean


def save_profile(user_id: int, profile: dict) -> dict:
    clean = sanitize_profile(profile)
    save_profile_json(user_id, json.dumps(clean))
    return clean


def add_example(user_id: int, example_text: str) -> dict:
    profile = get_profile(user_id)
    profile["good_note_examples"].append(example_text)
    return save_profile(user_id, profile)


def add_preference(user_id: int, preference: str) -> dict:
    profile = get_profile(user_id)
    profile["preferences"].append(preference)
    return save_profile(user_id, profile)


def add_feedback(user_id: int, note_id, rating: int, comment: str = "") -> dict:
    profile = get_profile(user_id)
    profile["feedback_history"].append({
        "note_id": note_id,
        "rating": rating,
        "comment": comment,
        "created_at": datetime.utcnow().isoformat(),
    })
    return save_profile(user_id, profile)
