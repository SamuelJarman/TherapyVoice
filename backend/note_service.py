import os
import ollama
from dotenv import load_dotenv
from prompt_config import build_system_prompt, get_format_label

load_dotenv()

OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen3:8b")


def generate_note(transcript: str, client_name: str, profile: dict = None) -> str:
    format_label = get_format_label(profile)
    user_message = f"""Client identifier (use this in the note, e.g. initials): {client_name}

Therapist's session summary (spoken casually):
{transcript}

Please write a {format_label} therapy note based on this summary."""

    response = ollama.chat(
        model=OLLAMA_MODEL,
        messages=[
            {"role": "system", "content": build_system_prompt(profile)},
            {"role": "user", "content": user_message},
        ],
        options={"temperature": 0.3},
    )

    return response["message"]["content"].strip()


if __name__ == "__main__":
    sample_transcript = """
    So today with Sarah we kind of dug into her anxiety around work again. She came in
    pretty stressed, said she had a rough week, her boss criticised her in front of the team
    and she just shut down. We talked about how that connects to stuff from her childhood,
    like her dad being really critical. She got a bit tearful but was able to stay present.
    I introduced the idea of the inner critic and we did a short mindfulness exercise which
    she responded really well to. She said it helped her feel a bit more grounded.
    Plan is to keep working on the inner critic stuff next session and I want her to try
    journaling when the self critical thoughts come up during the week.
    """

    print("Generating DAP note...\n")
    note = generate_note(sample_transcript, "Sarah")
    print(note)
