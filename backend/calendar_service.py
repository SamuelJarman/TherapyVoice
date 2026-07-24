import os
import re
import requests
from datetime import datetime, date
from icalendar import Calendar
from dotenv import load_dotenv

load_dotenv()

# Server-wide fallback feed; users normally set their own URL in Settings.
ICAL_FEED_URL = os.getenv("ICAL_FEED_URL", "")

# url -> {"text": str, "fetched_at": datetime} — raw feed cached per URL so
# the UI can flip between days without re-downloading the calendar each time
_cache: dict = {}
CACHE_TTL_SECONDS = 3600

# Trailing words SimplePractice and similar tools append to client events
_SUMMARY_SUFFIX = re.compile(r"\s*(appointment|appt\.?|session)\s*$", re.IGNORECASE)
# A capitalised name word like "Kacey", "O'Brien" or "Smith-Jones"
_NAME_WORD = re.compile(r"^[A-Z][a-z]*(?:[-'][A-Z]?[a-z]+)*$")


def _initials_for_person(person: str) -> str:
    """Reduce one person's name to initials; leave non-names untouched.

    "Kacey Wilson"  -> "K.W."
    "A.B." / "CW"   -> unchanged (already initials)
    "Coaching"      -> unchanged (single word, can't tell name from event title)
    """
    words = person.split()
    if 2 <= len(words) <= 3 and all(_NAME_WORD.match(w) for w in words):
        return "".join(f"{w[0]}." for w in words)
    return person


def derive_client_name(summary: str) -> str:
    """Privacy-safe display label for an event: initials, never full names."""
    text = summary.split(" - ")[0].split(",")[0].strip()
    text = _SUMMARY_SUFFIX.sub("", text).strip()
    if not text:
        return "Client"
    parts = [p.strip() for p in re.split(r"\s*&\s*", text) if p.strip()]
    return " & ".join(_initials_for_person(p) for p in parts)[:40]


def _parse_appointments(ical_text: str, for_date: date) -> list:
    cal = Calendar.from_ical(ical_text)
    appointments = []

    for component in cal.walk():
        if component.name != "VEVENT":
            continue

        dtstart = component.get("DTSTART")
        dtend = component.get("DTEND")
        if not dtstart or not dtend:
            continue

        start = dtstart.dt
        end = dtend.dt

        if hasattr(start, "date"):
            event_date = start.date()
        else:
            event_date = start

        if event_date != for_date:
            continue

        summary = str(component.get("SUMMARY", "Unknown"))
        uid = str(component.get("UID", f"{summary}-{start}"))

        appointments.append({
            "id": uid,
            "client_name": derive_client_name(summary),
            "full_summary": derive_client_name(summary),  # never expose raw names to the UI
            "start_time": start.strftime("%H:%M") if hasattr(start, "strftime") else str(start),
            "end_time": end.strftime("%H:%M") if hasattr(end, "strftime") else str(end),
        })

    appointments.sort(key=lambda x: x["start_time"])
    return appointments


def fetch_appointments(for_date: date = None, ical_url: str = None) -> list:
    if for_date is None:
        for_date = date.today()

    url = (ical_url or "").strip() or ICAL_FEED_URL
    if url.startswith("webcal://"):
        url = "https://" + url[len("webcal://"):]

    if not url or "PLACEHOLDER" in url:
        print("WARNING: iCal URL not configured — returning mock appointments")
        return _mock_appointments(for_date)

    cached = _cache.get(url)
    if cached:
        age = (datetime.utcnow() - cached["fetched_at"]).total_seconds()
        if age < CACHE_TTL_SECONDS:
            return _parse_appointments(cached["text"], for_date)

    response = requests.get(url, timeout=10)
    response.raise_for_status()

    _cache[url] = {
        "text": response.text,
        "fetched_at": datetime.utcnow(),
    }

    return _parse_appointments(response.text, for_date)


def _mock_appointments(for_date: date) -> list:
    return [
        {
            "id": "mock-1",
            "client_name": "S.B.",
            "full_summary": "S.B.",
            "start_time": "09:00",
            "end_time": "10:00",
        },
        {
            "id": "mock-2",
            "client_name": "J.K.",
            "full_summary": "J.K.",
            "start_time": "11:00",
            "end_time": "12:00",
        },
        {
            "id": "mock-3",
            "client_name": "M.R. & T.R.",
            "full_summary": "M.R. & T.R.",
            "start_time": "14:00",
            "end_time": "15:00",
        },
    ]


if __name__ == "__main__":
    import sys
    # Pass an .ics file path to test parsing against a real feed export
    if len(sys.argv) > 1:
        with open(sys.argv[1]) as f:
            text = f.read()
        target = date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else date.today()
        for a in _parse_appointments(text, target):
            print(f"  {a['start_time']} - {a['end_time']}  {a['client_name']}")
    else:
        appointments = fetch_appointments()
        print(f"Appointments for {date.today()}:")
        for a in appointments:
            print(f"  {a['start_time']} - {a['end_time']}  {a['client_name']}  (id: {a['id']})")
