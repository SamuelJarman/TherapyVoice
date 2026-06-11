import { useState, useRef, useEffect } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { API_BASE_URL } from '../config'
import { authFetch } from '../auth'
import ProcessingOverlay from '../components/ProcessingOverlay'

function formatTime(seconds) {
  const m = String(Math.floor(seconds / 60)).padStart(2, '0')
  const s = String(seconds % 60).padStart(2, '0')
  return `${m}:${s}`
}

const POLL_INTERVAL_MS = 2000

export default function Record() {
  const { appointmentId } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const appointment = state?.appointment

  // idle | recording | paused | preview | processing | failed
  const [phase, setPhase] = useState('idle')
  const [jobStatus, setJobStatus] = useState(null) // queued | processing
  const [seconds, setSeconds] = useState(0)
  const [audioURL, setAudioURL] = useState(null)
  const [error, setError] = useState(null)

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
        setPhase('preview')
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

      const res = await authFetch(`${API_BASE_URL}/notes/${appointmentId}`, {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) throw new Error('Server error')
      const data = await res.json()
      pollJob(data.job_id)
    } catch {
      setError('Could not submit the recording. Please try again.')
      setPhase('preview')
    }
  }

  const isActive = phase === 'recording' || phase === 'paused'

  if (phase === 'processing') {
    return <ProcessingOverlay queued={jobStatus === 'queued'} />
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header-row">
          <button className="back-btn" onClick={() => navigate('/')}>←</button>
          <h1>Record Note</h1>
        </div>
      </header>

      <main style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 40 }}>
        {appointment && (
          <>
            <p className="record-client">{appointment.client_name}</p>
            <p className="record-time">{appointment.start_time} – {appointment.end_time}</p>
          </>
        )}

        {(phase === 'idle' || isActive) && (
          <>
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
                Done — Generate Note
              </button>
            )}
          </>
        )}

        {phase === 'preview' && (
          <>
            <p style={{ fontWeight: 600, fontSize: '1.1rem', marginBottom: 4 }}>Recording complete</p>
            <p style={{ color: 'var(--text-muted)', marginBottom: 16 }}>{formatTime(seconds)} recorded</p>
            <audio
              src={audioURL}
              controls
              style={{ width: '100%', marginBottom: 24, borderRadius: 8 }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
              <button className="btn-primary" onClick={submitRecording}>Submit & Generate Note</button>
              <button className="btn-secondary" onClick={reRecord}>Re-record</button>
            </div>
          </>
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
