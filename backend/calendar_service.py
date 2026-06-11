import os
import requests
from datetime import datetime, date
from icalendar import Calendar
from dotenv import load_dotenv

load_dotenv()

ICAL_FEED_URL = os.getenv("ICAL_FEED_URL", "")

_cache: dict = {"date": None, "appointments": [], "fetched_at": None}
CACHE_TTL_SECONDS = 3600


def _cache_is_valid(for_date: date) -> bool:
    if _cache["fetched_at"] is None or _cache["date"] != for_date:
        return False
    age = (datetime.utcnow() - _cache["fetched_at"]).total_seconds()
    return age < CACHE_TTL_SECONDS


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

        client_name = summary.split(" - ")[0].split(",")[0].strip()
        first_name = client_name.split(" ")[0]

        appointments.append({
            "id": uid,
            "client_name": first_name,
            "full_summary": summary,
            "start_time": start.strftime("%H:%M") if hasattr(start, "strftime") else str(start),
            "end_time": end.strftime("%H:%M") if hasattr(end, "strftime") else str(end),
        })

    appointments.sort(key=lambda x: x["start_time"])
    return appointments


def fetch_appointments(for_date: date = None) -> list:
    if for_date is None:
        for_date = date.today()

    if _cache_is_valid(for_date):
        return _cache["appointments"]

    if not ICAL_FEED_URL or "PLACEHOLDER" in ICAL_FEED_URL:
        print("WARNING: iCal URL not configured — returning mock appointments")
        return _mock_appointments(for_date)

    response = requests.get(ICAL_FEED_URL, timeout=10)
    response.raise_for_status()

    appointments = _parse_appointments(response.text, for_date)

    _cache["date"] = for_date
    _cache["appointments"] = appointments
    _cache["fetched_at"] = datetime.utcnow()

    return appointments


def _mock_appointments(for_date: date) -> list:
    return [
        {
            "id": "mock-1",
            "client_name": "Sarah",
            "full_summary": "Sarah - Individual Therapy",
            "start_time": "09:00",
            "end_time": "10:00",
        },
        {
            "id": "mock-2",
            "client_name": "James",
            "full_summary": "James - Individual Therapy",
            "start_time": "11:00",
            "end_time": "12:00",
        },
        {
            "id": "mock-3",
            "client_name": "Maria",
            "full_summary": "Maria - Couples Therapy",
            "start_time": "14:00",
            "end_time": "15:00",
        },
    ]


if __name__ == "__main__":
    appointments = fetch_appointments()
    print(f"Appointments for {date.today()}:")
    for a in appointments:
        print(f"  {a['start_time']} - {a['end_time']}  {a['client_name']}  (id: {a['id']})")
