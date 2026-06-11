import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { API_BASE_URL } from '../config'
import { authFetch } from '../auth'

const TONES = [
  { label: 'Professional', value: 'professional and concise' },
  { label: 'Warm & clinical', value: 'warm but clinically professional' },
  { label: 'Concise', value: 'brief and to the point' },
  { label: 'Detailed', value: 'detailed and descriptive' },
]

const TIP_KEY = 'tv_profile_tip_seen'
const MAX_STYLE_CHARS = 300

async function fetchProfile() {
  const res = await authFetch(`${API_BASE_URL}/profile`)
  if (!res.ok) throw new Error('Failed to load profile')
  return res.json()
}

function ExampleItem({ text, onDelete }) {
  const [expanded, setExpanded] = useState(false)
  const truncated = text.length > 100 && !expanded
  return (
    <div className="example-item">
      <div className="example-text">{truncated ? `${text.slice(0, 100)}…` : text}</div>
      <div className="example-actions">
        {text.length > 100 && (
          <button className="link-btn" onClick={() => setExpanded(e => !e)}>
            {expanded ? 'Show less' : 'Expand'}
          </button>
        )}
        <button className="link-btn danger" onClick={onDelete}>Delete</button>
      </div>
    </div>
  )
}

export default function Profile() {
  const queryClient = useQueryClient()
  const { data: profile, isLoading, isError, refetch } = useQuery({
    queryKey: ['profile'],
    queryFn: fetchProfile,
  })

  const [showTip, setShowTip] = useState(() => !localStorage.getItem(TIP_KEY))
  const [tone, setTone] = useState(null)         // null = use server value
  const [styleNotes, setStyleNotes] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saveStatus, setSaveStatus] = useState(null)

  const currentTone = tone ?? profile?.tone ?? ''
  const currentStyle = styleNotes ?? profile?.custom_instructions ?? ''
  const dirty = tone !== null || styleNotes !== null

  function dismissTip() {
    localStorage.setItem(TIP_KEY, '1')
    setShowTip(false)
  }

  async function saveProfile(overrides = {}) {
    setSaving(true)
    setSaveStatus(null)
    try {
      const body = {
        ...profile,
        tone: currentTone,
        custom_instructions: currentStyle.slice(0, MAX_STYLE_CHARS),
        ...overrides,
      }
      const res = await authFetch(`${API_BASE_URL}/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error()
      const updated = await res.json()
      queryClient.setQueryData(['profile'], updated)
      setTone(null)
      setStyleNotes(null)
      setSaveStatus('Saved ✓')
      setTimeout(() => setSaveStatus(null), 2000)
    } catch {
      setSaveStatus('Could not save — try again')
    } finally {
      setSaving(false)
    }
  }

  function deleteExample(index) {
    const examples = profile.good_note_examples.filter((_, i) => i !== index)
    saveProfile({ good_note_examples: examples })
  }

  if (isLoading) {
    return (
      <div className="page">
        <header className="page-header"><h1>Your AI profile</h1></header>
        <main>
          <div className="skeleton-tile" style={{ marginBottom: 12 }} />
          <div className="skeleton-tile" />
        </main>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="page">
        <header className="page-header"><h1>Your AI profile</h1></header>
        <main>
          <div className="error-box">
            <p>Could not load your profile.</p>
            <button className="btn-secondary" onClick={refetch}>Retry</button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1>Your AI profile</h1>
        <p className="subtitle">Shape how your notes are written</p>
      </header>

      <main>
        {showTip && (
          <div className="onboarding-tip">
            <button className="dismiss" onClick={dismissTip} aria-label="Dismiss">✕</button>
            <strong>New here?</strong> Everything on this page quietly teaches the
            AI your style. Pick a tone, save a couple of notes you liked as
            examples, and rate notes as you go — each generated note will sound
            a little more like you. No prompt-writing needed.
          </div>
        )}

        {/* Writing style */}
        <div className="card">
          <h2>Writing style</h2>
          <p className="card-hint">Tone of your generated notes</p>
          <div className="pill-row">
            {TONES.map(t => (
              <button
                key={t.value}
                className={`pill ${currentTone === t.value ? 'selected' : ''}`}
                onClick={() => setTone(t.value)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <label className="input-label">Style notes</label>
          <textarea
            className="input"
            placeholder="Anything else? e.g. “Always mention homework given” or “Avoid the word ‘client’, use first name”"
            value={currentStyle}
            onChange={e => setStyleNotes(e.target.value.slice(0, MAX_STYLE_CHARS))}
            maxLength={MAX_STYLE_CHARS}
          />
          <div className="char-count">{currentStyle.length}/{MAX_STYLE_CHARS}</div>

          {saveStatus && <p className="success-text" style={{ margin: '8px 0' }}>{saveStatus}</p>}
          <button
            className="btn-primary"
            style={{ marginTop: 8 }}
            onClick={() => saveProfile()}
            disabled={saving || !dirty}
          >
            {saving ? 'Saving…' : 'Save writing style'}
          </button>
        </div>

        {/* Good note examples */}
        <div className="card">
          <h2>Good note examples</h2>
          <p className="card-hint">
            Up to 3 notes the AI should imitate. Add them from any note page
            with “Save as example”.
          </p>
          {profile.good_note_examples.length === 0 && (
            <p className="status-text" style={{ marginTop: 8, marginBottom: 8 }}>
              No examples yet.
            </p>
          )}
          {profile.good_note_examples.map((text, i) => (
            <ExampleItem key={i} text={text} onDelete={() => deleteExample(i)} />
          ))}
        </div>

        {/* Feedback history */}
        <div className="card">
          <h2>Feedback history</h2>
          <p className="card-hint">Your 10 most recent ratings — the AI reads the comments.</p>
          {profile.feedback_history.length === 0 && (
            <p className="status-text" style={{ marginTop: 8, marginBottom: 8 }}>
              No feedback yet. Rate a note from its page to start.
            </p>
          )}
          {[...profile.feedback_history].reverse().map((fb, i) => (
            <div className="feedback-item" key={i}>
              <span className="star-static">
                {'★'.repeat(fb.rating)}{'☆'.repeat(5 - fb.rating)}
              </span>
              {fb.comment && <div>{fb.comment}</div>}
              <div className="feedback-meta">
                {fb.created_at ? new Date(fb.created_at + 'Z').toLocaleDateString() : ''}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
