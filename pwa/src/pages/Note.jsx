import { useState, useEffect } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { API_BASE_URL } from '../config'
import { authFetch } from '../auth'

export default function Note() {
  const { appointmentId } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const appointment = state?.appointment

  const [note, setNote] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showToast, setShowToast] = useState(false)

  useEffect(() => {
    async function loadNote() {
      try {
        const res = await authFetch(`${API_BASE_URL}/notes/${appointmentId}`)
        if (!res.ok) throw new Error('Note not found')
        const data = await res.json()
        setNote(data)
      } catch {
        setError('Could not load the note. It may have expired.')
      } finally {
        setIsLoading(false)
      }
    }
    loadNote()
  }, [appointmentId])

  function copyToClipboard() {
    navigator.clipboard.writeText(note.note_text).then(() => {
      setShowToast(true)
      setTimeout(() => setShowToast(false), 2500)
    })
  }

  function getExpiryText() {
    if (!note?.expires_at) return null
    const expires = new Date(note.expires_at + 'Z')
    const now = new Date()
    const hoursLeft = Math.round((expires - now) / (1000 * 60 * 60))
    if (hoursLeft <= 1) return 'Note expires in less than 1 hour'
    return `Note will be deleted in ${hoursLeft} hours`
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header-row">
          <button className="back-btn" onClick={() => navigate('/')}>←</button>
          <h1>Generated Note</h1>
        </div>
        {appointment && (
          <p className="date">{appointment.client_name} · {appointment.start_time} – {appointment.end_time}</p>
        )}
      </header>

      <main>
        {isLoading && (
          <>
            <div className="spinner" />
            <p className="status-text">Loading note…</p>
          </>
        )}

        {error && (
          <div className="error-box">
            <p>{error}</p>
            <button className="btn-secondary" onClick={() => navigate('/')}>Back to appointments</button>
          </div>
        )}

        {note && (
          <>
            <div className="note-box">{note.note_text}</div>
            <p className="note-expiry">{getExpiryText()}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button className="btn-primary" onClick={copyToClipboard}>
                Copy to Clipboard
              </button>
              <button className="btn-secondary" onClick={() => navigate(`/record/${appointmentId}`, { state: { appointment } })}>
                Re-record
              </button>
            </div>
          </>
        )}
      </main>

      {showToast && <div className="toast">Copied to clipboard</div>}
    </div>
  )
}
