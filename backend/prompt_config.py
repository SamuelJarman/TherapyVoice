# ─────────────────────────────────────────────────────────────────────────────
# THERAPY NOTE PROMPT CONFIGURATION
# Defaults below apply when a user has no personal profile. Per-user
# personalisation (tone, style, examples, feedback) is layered on top by
# build_system_prompt(profile).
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


def _profile_extras(profile: dict) -> str:
    """Render the personalisation sections of a user profile into prompt text."""
    parts = []

    custom = (profile.get("custom_instructions") or "").strip()
    if custom:
        parts.append(f"Additional instructions from this therapist: {custom}")

    examples = profile.get("good_note_examples") or []
    if examples:
        rendered = "\n\n".join(
            f"--- Example {i + 1} ---\n{example}" for i, example in enumerate(examples)
        )
        parts.append(
            "The therapist has marked these past notes as examples of their preferred "
            f"output. Match their structure, length and voice:\n{rendered}"
        )

    feedback = profile.get("feedback_history") or []
    comments = [
        f'- (rated {entry["rating"]}/5) {entry["comment"]}'
        for entry in feedback[-5:]
        if entry.get("comment")
    ]
    if comments:
        parts.append(
            "Recent feedback from this therapist on generated notes — take it into account:\n"
            + "\n".join(comments)
        )

    return "\n\n".join(parts)


def build_system_prompt(profile: dict = None) -> str:
    tone = NOTE_TONE
    style = NOTE_STYLE
    extra = f"Additional instructions: {EXTRA_INSTRUCTIONS}" if EXTRA_INSTRUCTIONS else ""

    if profile:
        tone = (profile.get("tone") or tone).strip() or tone
        style = (profile.get("style") or style).strip() or style
        profile_extra = _profile_extras(profile)
        if profile_extra:
            extra = f"{extra}\n{profile_extra}" if extra else profile_extra

    return SYSTEM_PROMPT_TEMPLATE.format(tone=tone, style=style, extra=extra)
