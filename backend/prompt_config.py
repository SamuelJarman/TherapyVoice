# ─────────────────────────────────────────────────────────────────────────────
# THERAPY NOTE PROMPT CONFIGURATION
# Defaults below apply when a user has no personal profile. Per-user
# personalisation (format, tone, style, preferences, examples, feedback) is
# layered on top by build_system_prompt(profile).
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

# Format used when the user hasn't picked one.
DEFAULT_FORMAT = "DAP"

# ─────────────────────────────────────────────────────────────────────────────
# NOTE FORMATS — section heading + what belongs under it.
# Adding a format here automatically makes it available in the app.
# ─────────────────────────────────────────────────────────────────────────────

NOTE_FORMATS = {
    "DAP": {
        "name": "DAP (Data, Assessment, Plan)",
        "sections": [
            ("DATA", "Objective observations and what the client reported during the session. Include presenting concerns, mood, affect, and anything the client said or did."),
            ("ASSESSMENT", "Clinical interpretation of the session. Include themes, progress toward goals, any concerns, and the therapist's clinical impression."),
            ("PLAN", "What happens next. Include interventions used, homework assigned, next session focus, and any referrals or follow-up needed."),
        ],
    },
    "SOAP": {
        "name": "SOAP (Subjective, Objective, Assessment, Plan)",
        "sections": [
            ("SUBJECTIVE", "What the client reported in their own words — concerns, feelings, symptoms, and relevant history they shared."),
            ("OBJECTIVE", "Observable, factual information — appearance, affect, behaviour, engagement, and mental status observations."),
            ("ASSESSMENT", "Clinical interpretation of the session. Include themes, progress toward goals, and the therapist's clinical impression."),
            ("PLAN", "What happens next. Include interventions used, homework assigned, next session focus, and any referrals or follow-up needed."),
        ],
    },
    "BIRP": {
        "name": "BIRP (Behavior, Intervention, Response, Plan)",
        "sections": [
            ("BEHAVIOR", "The client's presentation, statements, and observable behaviour during the session, including mood and affect."),
            ("INTERVENTION", "The therapeutic methods and techniques the therapist used during the session."),
            ("RESPONSE", "How the client responded to the interventions — engagement, insight, and any change during the session."),
            ("PLAN", "What happens next. Include homework assigned, next session focus, and any referrals or follow-up needed."),
        ],
    },
    "GIRP": {
        "name": "GIRP (Goal, Intervention, Response, Plan)",
        "sections": [
            ("GOAL", "The treatment goal(s) this session addressed, stated in terms of the client's treatment plan."),
            ("INTERVENTION", "The therapeutic methods and techniques the therapist used during the session."),
            ("RESPONSE", "How the client responded to the interventions and progress made toward the stated goal."),
            ("PLAN", "What happens next. Include homework assigned, next session focus, and any referrals or follow-up needed."),
        ],
    },
    "PIRP": {
        "name": "PIRP (Problem, Intervention, Response, Plan)",
        "sections": [
            ("PROBLEM", "The presenting problem or symptom the session focused on, including how the client described it."),
            ("INTERVENTION", "The therapeutic methods and techniques the therapist used to address the problem."),
            ("RESPONSE", "How the client responded to the interventions — engagement, insight, and any change during the session."),
            ("PLAN", "What happens next. Include homework assigned, next session focus, and any referrals or follow-up needed."),
        ],
    },
    "PIE": {
        "name": "PIE (Problem, Intervention, Evaluation)",
        "sections": [
            ("PROBLEM", "The presenting problem or concern the session focused on, including how the client described it."),
            ("INTERVENTION", "The therapeutic methods and techniques the therapist used to address the problem."),
            ("EVALUATION", "Evaluation of the client's response to the interventions and progress toward treatment goals."),
        ],
    },
}

CUSTOM_FORMAT_KEY = "custom"

SYSTEM_PROMPT_TEMPLATE = """You are a clinical documentation assistant helping a licensed therapist write therapy progress notes.

Your job is to take a therapist's casual spoken summary of a session and transform it into a professional {format_label} therapy note suitable for a client's clinical record.

Tone: {tone}
Writing style: {style}
{extra}

Rules:
- Do NOT invent details that were not mentioned — only use what the therapist described
- Refer to the client only by the identifier provided (usually initials) — never write a full name, even if one is spoken in the summary
- Structure the output exactly as specified below

{output_format}"""


def get_format_label(profile: dict = None) -> str:
    """Human-readable name of the user's chosen format, for prompts and UI."""
    key = (profile or {}).get("note_format") or DEFAULT_FORMAT
    if key == CUSTOM_FORMAT_KEY:
        if (profile or {}).get("custom_format", "").strip():
            return "custom-format"
        key = DEFAULT_FORMAT
    return NOTE_FORMATS.get(key, NOTE_FORMATS[DEFAULT_FORMAT])["name"]


def _output_format_block(profile: dict = None) -> str:
    key = (profile or {}).get("note_format") or DEFAULT_FORMAT

    if key == CUSTOM_FORMAT_KEY:
        custom = (profile or {}).get("custom_format", "").strip()
        if custom:
            return (
                "Output format — the therapist has defined their own note structure. "
                "Follow it exactly as described:\n" + custom
            )
        key = DEFAULT_FORMAT  # custom selected but never filled in

    fmt = NOTE_FORMATS.get(key, NOTE_FORMATS[DEFAULT_FORMAT])
    sections = "\n\n".join(
        f"{heading}:\n[{description}]" for heading, description in fmt["sections"]
    )
    return f"Output format:\n{sections}"


def _profile_extras(profile: dict) -> str:
    """Render the personalisation sections of a user profile into prompt text."""
    parts = []

    preferences = profile.get("preferences") or []
    if preferences:
        parts.append(
            "This therapist has saved these standing preferences over time — always follow them:\n"
            + "\n".join(f"- {p}" for p in preferences)
        )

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

    return SYSTEM_PROMPT_TEMPLATE.format(
        format_label=get_format_label(profile),
        tone=tone,
        style=style,
        extra=extra,
        output_format=_output_format_block(profile),
    )
