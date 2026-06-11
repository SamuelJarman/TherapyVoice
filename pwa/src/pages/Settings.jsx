import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { changePin, clearToken } from '../auth'

export default function Settings() {
  const navigate = useNavigate()
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleChangePin(e) {
    e.preventDefault()
    setError(null)
    setSuccess(false)

    if (newPin.length < 4) {
      setError('New PIN must be at least 4 digits')
      return
    }
    if (newPin !== confirmPin) {
      setError('New PINs do not match')
      return
    }

    setSubmitting(true)
    try {
      await changePin(currentPin, newPin)
      setSuccess(true)
      setCurrentPin('')
      setNewPin('')
      setConfirmPin('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  function handleLogout() {
    clearToken()
    navigate('/login')
  }

  const inputStyle = {
    width: '100%', padding: '14px 16px', fontSize: '1.1rem',
    borderRadius: 12, border: '2px solid #ddd', outline: 'none',
    letterSpacing: 8, textAlign: 'center',
  }

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header-row">
          <button className="back-btn" onClick={() => navigate('/')}>←</button>
          <h1>Settings</h1>
        </div>
      </header>

      <main>
        <h2 style={{ marginBottom: 16, fontSize: '1rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: 1 }}>Change PIN</h2>

        <form onSubmit={handleChangePin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input type="password" inputMode="numeric" pattern="[0-9]*" placeholder="Current PIN"
            value={currentPin} onChange={e => setCurrentPin(e.target.value)} style={inputStyle} />
          <input type="password" inputMode="numeric" pattern="[0-9]*" placeholder="New PIN"
            value={newPin} onChange={e => setNewPin(e.target.value)} style={inputStyle} />
          <input type="password" inputMode="numeric" pattern="[0-9]*" placeholder="Confirm New PIN"
            value={confirmPin} onChange={e => setConfirmPin(e.target.value)} style={inputStyle} />

          {error && <p style={{ color: '#c0392b', textAlign: 'center' }}>{error}</p>}
          {success && <p style={{ color: '#27ae60', textAlign: 'center', fontWeight: 600 }}>PIN changed successfully</p>}

          <button className="btn-primary" type="submit" disabled={submitting}>
            {submitting ? 'Updating…' : 'Update PIN'}
          </button>
        </form>

        <div style={{ marginTop: 40, borderTop: '1px solid #eee', paddingTop: 24 }}>
          <button className="btn-secondary" style={{ width: '100%' }} onClick={handleLogout}>
            Lock App
          </button>
        </div>
      </main>
    </div>
  )
}
