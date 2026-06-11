import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { login, setupPin, checkPinConfigured } from '../auth'

export default function Login() {
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [isSetup, setIsSetup] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    checkPinConfigured().then(configured => {
      setIsSetup(!configured)
      setLoading(false)
    }).catch(() => {
      setError('Cannot reach server. Make sure Tailscale is connected.')
      setLoading(false)
    })
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    if (pin.length < 4) {
      setError('PIN must be at least 4 digits')
      return
    }

    if (isSetup && pin !== confirmPin) {
      setError('PINs do not match')
      return
    }

    setSubmitting(true)
    try {
      if (isSetup) {
        await setupPin(pin)
      } else {
        await login(pin)
      }
      navigate('/')
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="page" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="spinner" />
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1>TherapyVoice</h1>
        <p className="date">{isSetup ? 'Set up your PIN' : 'Enter your PIN'}</p>
      </header>

      <main style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 48 }}>
        <div style={{ fontSize: '3rem', marginBottom: 24 }}>🔒</div>

        <form onSubmit={handleSubmit} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>
              {isSetup ? 'Choose a PIN' : 'PIN'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              value={pin}
              onChange={e => setPin(e.target.value)}
              placeholder="Enter PIN"
              autoFocus
              style={{
                width: '100%', padding: '14px 16px', fontSize: '1.2rem',
                borderRadius: 12, border: '2px solid #ddd', outline: 'none',
                letterSpacing: 8, textAlign: 'center',
              }}
            />
          </div>

          {isSetup && (
            <div>
              <label style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>Confirm PIN</label>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                value={confirmPin}
                onChange={e => setConfirmPin(e.target.value)}
                placeholder="Confirm PIN"
                style={{
                  width: '100%', padding: '14px 16px', fontSize: '1.2rem',
                  borderRadius: 12, border: '2px solid #ddd', outline: 'none',
                  letterSpacing: 8, textAlign: 'center',
                }}
              />
            </div>
          )}

          {error && <p style={{ color: '#c0392b', textAlign: 'center' }}>{error}</p>}

          <button className="btn-primary" type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : isSetup ? 'Set PIN & Continue' : 'Unlock'}
          </button>
        </form>

        {isSetup && (
          <p style={{ marginTop: 24, color: '#666', fontSize: '0.85rem', textAlign: 'center' }}>
            Choose a PIN you'll remember. You can change it later in Settings.
          </p>
        )}
      </main>
    </div>
  )
}
