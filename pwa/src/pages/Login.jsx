import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { login, register, checkAuthStatus } from '../auth'

function PasswordInput({ label, value, onChange, placeholder, autoComplete }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="field">
      <label className="input-label">{label}</label>
      <div className="input-wrap">
        <input
          className="input"
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          style={{ paddingRight: 64 }}
        />
        <button
          type="button"
          className="input-toggle"
          onClick={() => setVisible(v => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? 'HIDE' : 'SHOW'}
        </button>
      </div>
    </div>
  )
}

export default function Login() {
  const navigate = useNavigate()
  const [isOnboarding, setIsOnboarding] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  useEffect(() => {
    checkAuthStatus().then(status => {
      setIsOnboarding(!status.registered)
      setLoading(false)
    }).catch(() => {
      setError('Cannot reach server. Make sure Tailscale is connected.')
      setLoading(false)
    })
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)

    if (!username.trim()) {
      setError('Please enter a username')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }
    if (isOnboarding && password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setSubmitting(true)
    try {
      if (isOnboarding) {
        await register(username.trim(), password, displayName.trim() || username.trim())
      } else {
        await login(username.trim(), password)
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
        {error && <p className="error-text">{error}</p>}
      </div>
    )
  }

  return (
    <div className="page" style={{ paddingBottom: 24 }}>
      <header className="page-header">
        <p className="eyebrow">{isOnboarding ? 'Welcome' : 'Welcome back'}</p>
        <h1>GottNotes</h1>
        <p className="subtitle">
          {isOnboarding ? 'Create your account to get started' : 'Sign in to your practice'}
        </p>
      </header>

      <main>
        <div className="card">
          <h2>{isOnboarding ? 'Create your account' : 'Sign in'}</h2>

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label className="input-label">Username</label>
              <input
                className="input"
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="e.g. sam"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                autoFocus
              />
            </div>

            {isOnboarding && (
              <div className="field">
                <label className="input-label">Display name</label>
                <input
                  className="input"
                  type="text"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  placeholder="How should we greet you?"
                  autoComplete="name"
                />
              </div>
            )}

            <PasswordInput
              label="Password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={isOnboarding ? 'At least 8 characters' : 'Your password'}
              autoComplete={isOnboarding ? 'new-password' : 'current-password'}
            />

            {isOnboarding && (
              <PasswordInput
                label="Confirm password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Repeat your password"
                autoComplete="new-password"
              />
            )}

            {error && <p className="error-text" style={{ marginBottom: 12 }}>{error}</p>}

            <button className="btn-primary" type="submit" disabled={submitting}>
              {submitting ? 'Please wait…' : isOnboarding ? 'Create account' : 'Sign in'}
            </button>
          </form>
        </div>

        {isOnboarding && (
          <p className="status-text" style={{ marginTop: 16 }}>
            You're the first user on this server, so your account is created
            instantly. Additional therapists can be added later from a
            logged-in session.
          </p>
        )}
      </main>
    </div>
  )
}
