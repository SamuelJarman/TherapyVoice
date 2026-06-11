import { useState, useRef, useEffect } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { API_BASE_URL } from '../config'
import { authFetch } from '../auth'

function formatTime(seconds) {
  const m = String(Math.floor(seconds / 60)).padStart(2, '0')
  const s = String(seconds % 60).padStart(2, '0')
  return `${m}:${s}`
}

export default function Record() {
  const { appointmentId } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const appointment = state?.appointment

  const [phase, setPhase] = useState('idle') // idle | recording | paused | preview | uploading
  const [seconds, setSeconds] = useState(0)
  const [audioURL, setAudioURL] = useState(null)
  const [error, setError] = useState(null)

  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const blobRef = useRef(null)
  const timerRef = useRef(null)

  useEffect(() => {
    return () => clearInterval(timerRef.current)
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
    setPhase('idle')
  }

  async function submitRecording() {
    setPhase('uploading')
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

      // Invalidate appointments cache so tile shows "Note ready" on return
      queryClient.invalidateQueries({ queryKey: ['appointments'] })

      navigate(`/note/${appointmentId}`, { state: { appointment } })
    } catch {
      setError('Something went wrong. Please try again.')
      setPhase('preview')
    }
  }

  const isActive = phase === 'recording' || phase === 'paused'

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

        {phase === 'uploading' && (
          <>
            <div className="spinner" />
            <p className="status-text">Transcribing and generating note…<br />This may take up to 30 seconds.</p>
          </>
        )}

        {phase !== 'uploading' && (
          <>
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
                  {phase === 'paused' && <span style={{ fontSize: '0.9rem', marginLeft: 8, color: '#999' }}>paused</span>}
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
                <p style={{ color: '#666', marginBottom: 16 }}>{formatTime(seconds)} recorded</p>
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

            {error && <p style={{ color: '#c0392b', marginTop: 16, textAlign: 'center' }}>{error}</p>}
          </>
        )}
      </main>
    </div>
  )
}
