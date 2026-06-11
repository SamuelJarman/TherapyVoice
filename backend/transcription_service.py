import os
import sys
from faster_whisper import WhisperModel
from dotenv import load_dotenv

load_dotenv()

WHISPER_MODEL = os.getenv("WHISPER_MODEL", "medium")

_model = None


def load_model():
    global _model
    if _model is None:
        print(f"Loading Whisper {WHISPER_MODEL} model...")
        _model = WhisperModel(WHISPER_MODEL, device="auto", compute_type="auto")
        print("Whisper model loaded")
    return _model


def transcribe(audio_path: str) -> str:
    model = load_model()
    segments, info = model.transcribe(audio_path, beam_size=5, language="en")
    print(f"Detected language: {info.language} (confidence: {info.language_probability:.2f})")
    transcript = " ".join(segment.text.strip() for segment in segments)
    return transcript.strip()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python transcription_service.py <audio_file>")
        print("Loading model to verify it downloads correctly...")
        load_model()
        print("Model ready. Pass an audio file path to test transcription.")
    else:
        audio_path = sys.argv[1]
        print(f"Transcribing: {audio_path}")
        result = transcribe(audio_path)
        print(f"\nTranscript:\n{result}")
