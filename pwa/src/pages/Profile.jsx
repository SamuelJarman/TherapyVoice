import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { API_BASE_URL } from '../config'
import { authFetch } from '../auth'
import Section from '../components/Section'
import Dropdown from '../components/Dropdown'

// Quick starting points — they just fill the tone box; the user owns the text.
const TONE_SUGGESTIONS = [
  { label: 'Professional', value: 'professional and concise' },
  { label: 'Warm & clinical', value: 'warm but clinically professional' },
  { label: 'Concise', value: 'brief and to the point' },
  { label: 'Detailed', value: 'detailed and descriptive' },
]

const TIP_KEY = 'tv_profile_tip_seen'
const MAX_STYLE_CHARS = 300
const MAX_CUSTOM_FORMAT_CHARS = 600
const MAX_PREFERENCE_CHARS = 150
const MAX_EXAMPLE_CHARS = 1500
const MAX_EXAMPLES = 3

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

const Icons = {
  format: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="3.5" width="16" height="17" rx="3" />
      <path d="M8 8.5h8M8 12h8M8 15.5h5" />
    </svg>
  ),
  style: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.5 4.5l5 5L8 21H3v-5z" />
      <path d="M12.5 6.5l5 5" />
    </svg>
  ),
  prefs: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2.5" />
      <circle cx="8" cy="17" r="2.5" />
    </svg>
  ),
  examples: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3.5l2.5 5.2 5.5.8-4 4 1 5.6-5-2.7-5 2.7 1-5.6-4-4 5.5-.8z" />
    </svg>
  ),
  feedback: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z" />
      <path d="M9 11.5h6" />
    </svg>
  ),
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
  const { data: formatsData } = useQuery({
    queryKey: ['note-formats'],
    queryFn: fetchFormats,
    staleTime: Infinity,
  })

  const [showTip, setShowTip] = useState(() => !localStorage.getItem(TIP_KEY))
  const [openSection, setOpenSection] = useState('format')
  const [tone, setTone] = useState(null)            // null = use server value
  const [styleNotes, setStyleNotes] = useState(null)
  const [customFormat, setCustomFormat] = useState(null)
  const [newPreference, setNewPreference] = useState('')
  const [newExample, setNewExample] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveStatus, setSaveStatus] = useState(null)
  const [toast, setToast] = useState(null)

  const currentTone = tone ?? profile?.tone ?? ''
  const currentStyle = styleNotes ?? profile?.custom_instructions ?? ''
  const currentCustomFormat = customFormat ?? profile?.custom_format ?? ''
  const styleDirty = tone !== null || styleNotes !== null
  const customFormatDirty = customFormat !== null

  function toggleSection(id) {
    setOpenSection(open => (open === id ? null : id))
  }

  function dismissTip() {
    localStorage.setItem(TIP_KEY, '1')
    setShowTip(false)
  }

  function showToast(message) {
    setToast(message)
    setTimeout(() => setToast(null), 2200)
  }

  async function saveProfile(overrides = {}, { quiet = false } = {}) {
    setSaving(true)
    if (!quiet) setSaveStatus(null)
    try {
      const body = {
        ...profile,
        tone: currentTone,
        custom_instructions: currentStyle.slice(0, MAX_STYLE_CHARS),
        custom_format: currentCustomFormat.slice(0, MAX_CUSTOM_FORMAT_CHARS),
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
      setCustomFormat(null)
      if (quiet) {
        showToast('Saved ✓')
      } else {
        setSaveStatus('Saved ✓')
        setTimeout(() => setSaveStatus(null), 2000)
      }
      return true
    } catch {
      if (quiet) showToast('Could not save — try again')
      else setSaveStatus('Could not save — try again')
      return false
    } finally {
      setSaving(false)
    }
  }

  function selectFormat(key) {
    if (key === profile.note_format) return
    saveProfile({ note_format: key }, { quiet: true })
  }

  async function addPreference() {
    const text = newPreference.trim().slice(0, MAX_PREFERENCE_CHARS)
    if (!text) return
    try {
      const res = await authFetch(`${API_BASE_URL}/profile/preference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      if (!res.ok) throw new Error()
      const updated = await res.json()
      queryClient.setQueryData(['profile'], updated)
      setNewPreference('')
      showToast('Preference saved ✓')
    } catch {
      showToast('Could not save preference')
    }
  }

  async function addExample() {
    const text = newExample.trim().slice(0, MAX_EXAMPLE_CHARS)
    if (!text) return
    try {
      const res = await authFetch(`${API_BASE_URL}/profile/example`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      if (!res.ok) throw new Error()
      const updated = await res.json()
      queryClient.setQueryData(['profile'], updated)
      setNewExample('')
      showToast('Example saved ✓')
    } catch {
      showToast('Could not save example')
    }
  }

  function deletePreference(index) {
    const preferences = profile.preferences.filter((_, i) => i !== index)
    saveProfile({ preferences }, { quiet: true })
  }

  function deleteExample(index) {
    const examples = profile.good_note_examples.filter((_, i) => i !== index)
    saveProfile({ good_note_examples: examples }, { quiet: true })
  }

  if (isLoading) {
    return (
      <div className="page">
        <header className="page-header">
          <p className="eyebrow">Personalization</p>
          <h1>Your AI profile</h1>
        </header>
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
        <header className="page-header">
          <p className="eyebrow">Personalization</p>
          <h1>Your AI profile</h1>
        </header>
        <main>
          <div className="error-box">
            <p>Could not load your profile.</p>
            <button className="btn-secondary" onClick={refetch}>Retry</button>
          </div>
        </main>
      </div>
    )
  }

  const formats = formatsData?.formats ?? []
  const selectedFormat = formats.find(f => f.key === profile.note_format)
  const prefCount = profile.preferences.length
  const exampleCount = profile.good_note_examples.length
  const feedbackCount = profile.feedback_history.length

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">Personalization</p>
        <h1>Your AI profile</h1>
        <p className="subtitle">Teach the AI your style, one note at a time</p>
      </header>

      <main>
        {showTip && (
          <div className="onboarding-tip">
            <button className="dismiss" onClick={dismissTip} aria-label="Dismiss">✕</button>
            <strong>New here?</strong> This page is how the AI learns to write
            like you. Pick your note format, describe your tone in your own
            words, and add preferences whenever a note isn't quite right.
            Every note gets a little closer to how you'd write it yourself.
          </div>
        )}

        <Section
          id="format"
          icon={Icons.format}
          title="Note format"
          meta={selectedFormat ? selectedFormat.name : 'Choose a structure'}
          open={openSection === 'format'}
          onToggle={toggleSection}
        >
          <p className="card-hint">The structure every generated note follows</p>
          <Dropdown
            value={profile.note_format}
            onChange={selectFormat}
            ariaLabel="Note format"
            options={formats.map(f => ({
              value: f.key,
              label: f.name,
              hint: f.sections.length ? f.sections.join(' · ') : 'Describe your own structure',
            }))}
          />

          {profile.note_format === 'custom' && (
            <>
              <label className="input-label" style={{ marginTop: 12 }}>Describe your format</label>
              <textarea
                className="input"
                placeholder={'List your sections and what goes in each, e.g.\nPRESENTATION: how the client arrived\nWORK DONE: what we did\nNEXT: plan for next session'}
                value={currentCustomFormat}
                onChange={e => setCustomFormat(e.target.value.slice(0, MAX_CUSTOM_FORMAT_CHARS))}
                maxLength={MAX_CUSTOM_FORMAT_CHARS}
                style={{ minHeight: 110 }}
              />
              <div className="char-count">{currentCustomFormat.length}/{MAX_CUSTOM_FORMAT_CHARS}</div>
              <button
                className="btn-primary"
                style={{ marginTop: 8 }}
                onClick={() => saveProfile({}, { quiet: true })}
                disabled={saving || !customFormatDirty}
              >
                {saving ? 'Saving…' : 'Save custom format'}
              </button>
            </>
          )}
        </Section>

        <Section
          id="style"
          icon={Icons.style}
          title="Writing style"
          meta={profile.tone ? profile.tone : 'Describe your tone'}
          open={openSection === 'style'}
          onToggle={toggleSection}
        >
          <label className="input-label">Tone — in your own words</label>
          <input
            className="input"
            type="text"
            value={currentTone}
            onChange={e => setTone(e.target.value.slice(0, 120))}
            placeholder="e.g. warm but professional, never clinical-sounding"
          />
          <label className="input-label" style={{ marginTop: 12 }}>Or start from a preset</label>
          <Dropdown
            value={TONE_SUGGESTIONS.find(t => t.value === currentTone)?.value ?? null}
            onChange={setTone}
            ariaLabel="Tone preset"
            placeholder="Pick a preset to fill the box…"
            options={TONE_SUGGESTIONS.map(t => ({ value: t.value, label: t.label, hint: t.value }))}
          />
          <p className="card-hint" style={{ marginTop: 8 }}>Presets just fill the tone box — edit the text freely.</p>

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
            disabled={saving || !styleDirty}
          >
            {saving ? 'Saving…' : 'Save writing style'}
          </button>
        </Section>

        <Section
          id="prefs"
          icon={Icons.prefs}
          title="My preferences"
          meta={prefCount === 0 ? 'None yet — add one anytime' : `${prefCount} active`}
          open={openSection === 'prefs'}
          onToggle={toggleSection}
        >
          <p className="card-hint">
            Noticed something you'd change? Add it here and the AI follows it
            in every future note. Keeps your latest 12.
          </p>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              className="input"
              type="text"
              value={newPreference}
              onChange={e => setNewPreference(e.target.value.slice(0, MAX_PREFERENCE_CHARS))}
              placeholder="e.g. Keep the PLAN section to two sentences"
              onKeyDown={e => { if (e.key === 'Enter') addPreference() }}
            />
            <button className="btn-secondary btn-small" onClick={addPreference} disabled={!newPreference.trim()}>
              Add
            </button>
          </div>
          {profile.preferences.map((pref, i) => (
            <div className="example-item" key={i}>
              <div className="example-text">{pref}</div>
              <div className="example-actions">
                <button className="link-btn danger" onClick={() => deletePreference(i)}>Delete</button>
              </div>
            </div>
          ))}
        </Section>

        <Section
          id="examples"
          icon={Icons.examples}
          title="Good note examples"
          meta={exampleCount === 0 ? 'Paste a note you like' : `${exampleCount} of ${MAX_EXAMPLES} saved`}
          open={openSection === 'examples'}
          onToggle={toggleSection}
        >
          <p className="card-hint">
            Up to {MAX_EXAMPLES} notes the AI should imitate. Paste one of your own
            below, or save a generated note from its page with “Save as example”.
            {exampleCount >= MAX_EXAMPLES && ' Adding another replaces the oldest.'}
          </p>
          <textarea
            className="input"
            value={newExample}
            onChange={e => setNewExample(e.target.value.slice(0, MAX_EXAMPLE_CHARS))}
            placeholder="Paste a note you've written that sounds exactly like you…"
            maxLength={MAX_EXAMPLE_CHARS}
            style={{ minHeight: 110 }}
          />
          <div className="char-count">{newExample.length}/{MAX_EXAMPLE_CHARS}</div>
          <button
            className="btn-secondary btn-small"
            style={{ marginBottom: 14 }}
            onClick={addExample}
            disabled={!newExample.trim()}
          >
            Add example
          </button>
          {profile.good_note_examples.map((text, i) => (
            <ExampleItem key={i} text={text} onDelete={() => deleteExample(i)} />
          ))}
        </Section>

        <Section
          id="feedback"
          icon={Icons.feedback}
          title="Feedback history"
          meta={feedbackCount === 0 ? 'Rate a note to start' : `${feedbackCount} recent ratings`}
          open={openSection === 'feedback'}
          onToggle={toggleSection}
        >
          <p className="card-hint">Your 10 most recent ratings — the AI reads the comments.</p>
          {feedbackCount === 0 && (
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
        </Section>
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
