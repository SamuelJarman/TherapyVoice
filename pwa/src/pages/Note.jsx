import { useState, useEffect } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { API_BASE_URL } from '../config'
import { authFetch } from '../auth'
import { timeRange } from '../time'

export default function Note() {
  const { appointmentId } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const appointment = state?.appointment

  const [note, setNote] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [toast, setToast] = useState(null)

  const [showRating, setShowRating] = useState(false)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [submittingFeedback, setSubmittingFeedback] = useState(false)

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

  function showToast(message) {
    setToast(message)
    setTimeout(() => setToast(null), 2500)
  }

  function copyToClipboard() {
    navigator.clipboard.writeText(note.note_text).then(() => {
      showToast('Copied to clipboard')
    })
  }

  async function addAsExample() {
    try {
      const res = await authFetch(`${API_BASE_URL}/profile/example`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: note.note_text.slice(0, 1500) }),
      })
      if (!res.ok) throw new Error()
      showToast('Saved as a good example ✓')
    } catch {
      showToast('Could not save example')
    }
  }

  async function submitFeedback() {
    if (rating === 0) return
    setSubmittingFeedback(true)
    try {
      const res = await authFetch(`${API_BASE_URL}/profile/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note_id: note.id, rating, comment: comment.slice(0, 200) }),
      })
      if (!res.ok) throw new Error()
      setShowRating(false)
      setRating(0)
      setComment('')
      showToast('Thanks — feedback saved ✓')
    } catch {
      showToast('Could not save feedback')
    } finally {
      setSubmittingFeedback(false)
    }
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
          <p className="date">{appointment.client_name} · {timeRange(appointment.start_time, appointment.end_time)}</p>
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

              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setShowRating(s => !s)}>
                  ★ Rate this note
                </button>
                <button className="btn-secondary" style={{ flex: 1 }} onClick={addAsExample}>
                  Save as example
                </button>
              </div>

              {showRating && (
                <div className="card" style={{ marginBottom: 0 }}>
                  <h2>How good was this note?</h2>
                  <div className="star-row">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button
                        key={n}
                        className={`star ${rating >= n ? 'lit' : ''}`}
                        onClick={() => setRating(n)}
                        aria-label={`${n} star${n > 1 ? 's' : ''}`}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  <textarea
                    className="input"
                    placeholder="Optional: what would make it better? (e.g. too long, wrong tone)"
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                    maxLength={200}
                  />
                  <div className="char-count">{comment.length}/200</div>
                  <button
                    className="btn-primary"
                    style={{ marginTop: 10 }}
                    onClick={submitFeedback}
                    disabled={rating === 0 || submittingFeedback}
                  >
                    {submittingFeedback ? 'Saving…' : 'Submit feedback'}
                  </button>
                </div>
              )}

              <button className="btn-secondary" onClick={() => navigate(`/record/${appointmentId}`, { state: { appointment } })}>
                Re-record
              </button>
            </div>
          </>
        )}
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
