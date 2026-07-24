# TherapyVoice — Setup Guide

A voice-to-therapy-note PWA with a Python/FastAPI backend and a React frontend.

---

## Requirements

| Tool | Version | Notes |
|------|---------|-------|
| Python | 3.11+ | 3.9 minimum; 3.11+ recommended |
| Node.js | 20+ | LTS release |
| npm | 10+ | Bundled with Node 20 |
| [Ollama](https://ollama.ai) | latest | Local LLM runner |

> **GPU note:** The backend uses `faster-whisper` for transcription. It runs on CPU but is significantly faster with a CUDA or Metal GPU.

---

## 1 — Clone the repository

```bash
git clone https://github.com/samjarman/TherapyVoice.git
cd TherapyVoice
```

---

## 2 — Backend setup

### 2a — Python virtual environment

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 2b — Environment variables

Create `backend/.env`:

```dotenv
# Anthropic API key (used for note generation)
ANTHROPIC_API_KEY=sk-ant-...

# Secret key for JWT signing — generate with:
#   python3 -c "import secrets; print(secrets.token_hex(32))"
JWT_SECRET=<your-random-hex-string>

# Whisper model size: tiny | base | small | medium | large-v3
# large-v3 is most accurate; tiny is fastest
WHISPER_MODEL=base

# Optional: path to a custom Ollama model for note generation
# OLLAMA_MODEL=llama3.2
```

### 2c — Ollama model

Pull the default model (or whichever you set in `OLLAMA_MODEL`):

```bash
ollama pull llama3.2
```

### 2d — TLS certificates (required for PWA mic access)

Browsers require HTTPS for microphone access. Generate a self-signed cert for local dev:

```bash
mkdir -p ../certs
openssl req -x509 -newkey rsa:4096 -keyout ../certs/server.key \
  -out ../certs/server.crt -days 365 -nodes \
  -subj "/CN=localhost"
```

For a production deployment, use a real certificate (e.g. via Let's Encrypt / Caddy).

### 2e — Start the backend

```bash
# from backend/ with venv active
uvicorn main:app --host 0.0.0.0 --port 8000 \
  --ssl-keyfile ../certs/server.key \
  --ssl-certfile ../certs/server.crt \
  --reload
```

The API will be available at `https://localhost:8000`.

---

## 3 — Frontend setup

```bash
cd pwa
npm install
```

### 3a — Configure the API base URL

If the backend is running on a different host or port, update the `VITE_API_BASE` variable. Create `pwa/.env.local`:

```dotenv
VITE_API_BASE=https://localhost:8000
```

### 3b — Development server (HTTPS)

The PWA needs HTTPS to use the microphone. Generate a local cert for Vite:

```bash
# from pwa/
openssl req -x509 -newkey rsa:4096 -keyout cert.key \
  -out cert.pem -days 365 -nodes -subj "/CN=localhost"
```

Then start:

```bash
npm run dev
```

The app will be at `https://localhost:5173` (accept the self-signed cert warning).

### 3c — Production build

```bash
npm run build        # outputs to pwa/dist/
```

Serve `pwa/dist/` with any static file server or via the FastAPI backend (add a `StaticFiles` mount).

---

## 4 — First-run

1. Open `https://localhost:5173` (or the production URL).
2. On first launch you'll be prompted to create an admin PIN — this is the password for the first user account.
3. Log in with the PIN you just set.
4. Go to **Profile** to set your display name and (optionally) an iCal URL so appointments appear on the home screen.

---

## 5 — Architecture overview

```
TherapyVoice/
├── backend/          # FastAPI app
│   ├── main.py       # entry point, routes
│   ├── auth.py       # PIN/JWT auth
│   ├── database.py   # SQLite via sqlite3
│   ├── transcription_service.py  # faster-whisper
│   ├── note_service.py           # Ollama note generation
│   ├── profile_service.py        # per-user AI preferences
│   ├── calendar_service.py       # iCal fetching
│   └── requirements.txt
├── pwa/              # React + Vite PWA
│   ├── src/
│   │   ├── pages/    # Home, Record, Note, Login, Profile, Settings
│   │   └── components/
│   └── package.json
└── certs/            # TLS certs (git-ignored)
```

---

## 6 — Troubleshooting

| Problem | Fix |
|---------|-----|
| Mic not working | Must be served over HTTPS — check certs |
| `faster-whisper` model not found | First run downloads the model; ensure internet access |
| Ollama connection refused | Run `ollama serve` in a separate terminal |
| CORS errors in browser | Ensure `VITE_API_BASE` matches the backend URL exactly |
| SQLite locked | Only one backend process should run at a time |
