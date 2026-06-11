import { useState, useRef, useEffect } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { API_BASE_URL } from '../config'
import { authFetch } from '../auth'
import AudioPlayer from '../components/AudioPlayer'
import ProcessingOverlay from '../components/ProcessingOverlay'

function formatTime(seconds) {
  const m = String(Math.floor(seconds / 60)).padStart(2, '0')
  const s = String(seconds % 60).padStart(2, '0')
  return `${m}:${s}`
}

const POLL_INTERVAL_MS = 2000
const MAX_NOTE_INSTRUCTIONS = 300

async function fetchProfile() {
  const res = await authFetch(`${API_BASE_URL}/profile`)
  if (!res.ok) throw new Error('Failed to load profile')
  return res.json()
}

async function fetchFormats() {
  const res = await authFetch(`${API_BASE_URL}/profile/formats`)
  if (!res.ok) throw new Error('Failed to load formats')
  return res.json()
}

export default function Record() {
  const { appointmentId } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const appointment = state?.appointment

  // idle | recording | paused | review | processing | failed
  const [phase, setPhase] = useState('idle')
  const [jobStatus, setJobStatus] = useState(null) // queued | processing
  const [seconds, setSeconds] = useState(0)
  const [audioURL, setAudioURL] = useState(null)
  const [error, setError] = useState(null)

  // Per-note generation options (profile stays the long-term default)
  const [noteFormat, setNoteFormat] = useState(null) // null = profile default
  const [instructions, setInstructions] = useState('')

  const { data: profile } = useQuery({ queryKey: ['profile'], queryFn: fetchProfile })
  const { data: formatsData } = useQuery({
    queryKey: ['note-formats'],
    queryFn: fetchFormats,
    staleTime: Infinity,
  })

  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const blobRef = useRef(null)
  const timerRef = useRef(null)
  const pollRef = useRef(null)

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current)
      clearInterval(pollRef.current)
    }
  }, [])

  async function startRecording() {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mimeType = ['audio/mp4', 'audio/aac', 'audio/webm', ''].find(
        t => t === '' || MediaRecorder.isTypeSupported(t)
      )
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {})
      mediaRecorderRef.current = recorder
      chunksRef.current = []

      recorder.ondataavailable = e => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        const type = recorder.mimeType || 'audio/mp4'
        const blob = new Blob(chunksRef.current, { type })
        blobRef.current = blob
        setAudioURL(URL.createObjectURL(blob))
        setPhase('review')
        stream.getTracks().forEach(t => t.stop())
      }

      recorder.start(100)
      setPhase('recording')
      setSeconds(0)
      timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000)
    } catch (err) {
      setError(`Mic error: ${err.name} — ${err.message}`)
    }
  }

  function pauseRecording() {
    mediaRecorderRef.current?.pause()
    clearInterval(timerRef.current)
    setPhase('paused')
  }

  function resumeRecording() {
    mediaRecorderRef.current?.resume()
    timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000)
    setPhase('recording')
  }

  function finishRecording() {
    clearInterval(timerRef.current)
    mediaRecorderRef.current?.stop()
  }

  function reRecord() {
    streamRef.current?.getTracks().forEach(t => t.stop())
    blobRef.current = null
    setAudioURL(null)
    setSeconds(0)
    setError(null)
    setPhase('idle')
  }

  function pollJob(jobId) {
    pollRef.current = setInterval(async () => {
      try {
        const res = await authFetch(`${API_BASE_URL}/jobs/${jobId}`)
        if (!res.ok) return // transient — keep polling
        const job = await res.json()

        if (job.status === 'done') {
          clearInterval(pollRef.current)
          queryClient.invalidateQueries({ queryKey: ['appointments'] })
          navigate(`/note/${appointmentId}`, { state: { appointment } })
        } else if (job.status === 'failed') {
          clearInterval(pollRef.current)
          setError(job.error || 'Note generation failed.')
          setPhase('failed')
        } else {
          setJobStatus(job.status) // queued | processing
        }
      } catch {
        // network blip — keep polling
      }
    }, POLL_INTERVAL_MS)
  }

  async function submitRecording() {
    setPhase('processing')
    setJobStatus('queued')
    setError(null)
    try {
      const formData = new FormData()
      const ext = blobRef.current.type.includes('mp4') ? 'mp4'
        : blobRef.current.type.includes('ogg') ? 'ogg' : 'webm'
      formData.append('audio', blobRef.current, `recording.${ext}`)
      if (noteFormat && noteFormat !== profile?.note_format) {
        formData.append('note_format', noteFormat)
      }
      if (instructions.trim()) {
        formData.append('instructions', instructions.trim().slice(0, MAX_NOTE_INSTRUCTIONS))
      }

      const res = await authFetch(`${API_BASE_URL}/notes/${appointmentId}`, {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) throw new Error('Server error')
      const data = await res.json()
      pollJob(data.job_id)
    } catch {
      setError('Could not submit the recording. Please try again.')
      setPhase('review')
    }
  }

  const isActive = phase === 'recording' || phase === 'paused'
  const formats = formatsData?.formats ?? []
  const selectedFormat = noteFormat ?? profile?.note_format ?? 'DAP'

  if (phase === 'processing') {
    return <ProcessingOverlay queued={jobStatus === 'queued'} />
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header-row">
          <button className="back-btn" onClick={() => navigate('/')}>←</button>
          <h1>{phase === 'review' ? 'Review & Generate' : 'Record Note'}</h1>
        </div>
        {appointment && (
          <p className="date">{appointment.client_name} · {appointment.start_time} – {appointment.end_time}</p>
        )}
      </header>

      <main style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: phase === 'review' ? 8 : 40 }}>
        {(phase === 'idle' || isActive) && (
          <>
            {appointment && (
              <>
                <p className="record-client">{appointment.client_name}</p>
                <p className="record-time">{appointment.start_time} – {appointment.end_time}</p>
              </>
            )}
            <button
              className={`record-btn ${phase === 'recording' ? 'recording' : ''}`}
              onClick={phase === 'idle' ? startRecording : phase === 'recording' ? pauseRecording : resumeRecording}
            >
              <span style={{ fontSize: '2rem' }}>
                {phase === 'idle' ? '🎙' : phase === 'recording' ? '⏸' : '▶'}
              </span>
              {phase === 'idle' ? 'Record' : phase === 'recording' ? 'Pause' : 'Resume'}
            </button>

            <div className="record-timer">
              {formatTime(seconds)}
              {phase === 'paused' && <span style={{ fontSize: '0.9rem', marginLeft: 8, color: 'var(--text-muted)' }}>paused</span>}
            </div>

            {isActive && (
              <button className="btn-primary" style={{ marginTop: 8 }} onClick={finishRecording}>
                Done — Review Recording
              </button>
            )}
          </>
        )}

        {phase === 'review' && (
          <div style={{ width: '100%' }}>
            <p style={{ fontWeight: 600, fontSize: '1.05rem', marginBottom: 2, textAlign: 'center' }}>
              Recording complete
            </p>
            <p style={{ color: 'var(--text-muted)', marginBottom: 14, textAlign: 'center', fontSize: '0.9rem' }}>
              Listen back, set the options for this note, then generate.
            </p>

            <AudioPlayer src={audioURL} fallbackDuration={seconds} />

            <div className="card">
              <h2>This note</h2>
              <p className="card-hint">Format for this note (your profile default is pre-selected)</p>
              <div className="pill-row">
                {formats.map(f => (
                  <button
                    key={f.key}
                    className={`pill ${selectedFormat === f.key ? 'selected' : ''}`}
                    onClick={() => setNoteFormat(f.key)}
                    title={f.name}
                  >
                    {f.key === 'custom' ? 'Custom' : f.key}
                  </button>
                ))}
              </div>

              <label className="input-label">Anything specific for this note?</label>
              <textarea
                className="input"
                placeholder="One-off guidance, e.g. “Focus on the safety plan we discussed” (optional)"
                value={instructions}
                onChange={e => setInstructions(e.target.value.slice(0, MAX_NOTE_INSTRUCTIONS))}
                maxLength={MAX_NOTE_INSTRUCTIONS}
                style={{ minHeight: 72 }}
              />
              <div className="char-count">{instructions.length}/{MAX_NOTE_INSTRUCTIONS}</div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button className="btn-primary" onClick={submitRecording}>Generate Note</button>
              <button className="btn-secondary" onClick={reRecord}>Re-record</button>
            </div>
          </div>
        )}

        {phase === 'failed' && (
          <div className="error-box" style={{ marginTop: 24 }}>
            <p className="error-text">{error}</p>
            <button className="btn-primary" onClick={submitRecording}>Try again</button>
            <button className="btn-secondary" onClick={reRecord}>Re-record instead</button>
          </div>
        )}

        {phase !== 'failed' && error && <p className="error-text" style={{ marginTop: 16 }}>{error}</p>}
      </main>
    </div>
  )
}
