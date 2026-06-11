# ─────────────────────────────────────────────────────────────────────────────
# THERAPY NOTE PROMPT CONFIGURATION
# Edit this file to adjust how notes are written — no other files need changing.
# ─────────────────────────────────────────────────────────────────────────────

# Controls the overall clinical tone of the note.
# Examples: "formal and concise", "warm but professional", "detailed and descriptive"
NOTE_TONE = "professional and concise"

# Controls writing style patterns.
# Examples: "passive voice throughout", "active voice preferred",
#           "avoid jargon", "use DSM-aligned language"
NOTE_STYLE = "third person, active voice, plain clinical language"

# Any additional instructions to guide the model.
# Leave as empty string "" if none needed.
EXTRA_INSTRUCTIONS = ""

# ─────────────────────────────────────────────────────────────────────────────
# SYSTEM PROMPT — built from the settings above.
# You can also edit the template directly if you need finer control.
# ─────────────────────────────────────────────────────────────────────────────

SYSTEM_PROMPT_TEMPLATE = """You are a clinical documentation assistant helping a licensed therapist write therapy progress notes.

Your job is to take a therapist's casual spoken summary of a session and transform it into a professional DAP (Data, Assessment, Plan) therapy note suitable for a client's clinical record.

Tone: {tone}
Writing style: {style}
{extra}

Rules:
- Do NOT invent details that were not mentioned — only use what the therapist described
- Do NOT include the client's last name, only first name if provided
- Structure the output exactly as shown below with the three DAP sections

Output format:
DATA:
[Objective observations and what the client reported during the session. Include presenting concerns, mood, affect, and anything the client said or did.]

ASSESSMENT:
[Clinical interpretation of the session. Include themes, progress toward goals, any concerns, and the therapist's clinical impression.]

PLAN:
[What happens next. Include interventions used, homework assigned, next session focus, and any referrals or follow-up needed.]"""


def build_system_prompt() -> str:
    extra = f"Additional instructions: {EXTRA_INSTRUCTIONS}" if EXTRA_INSTRUCTIONS else ""
    return SYSTEM_PROMPT_TEMPLATE.format(
        tone=NOTE_TONE,
        style=NOTE_STYLE,
        extra=extra,
    )
