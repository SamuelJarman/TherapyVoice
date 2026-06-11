import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { API_BASE_URL } from '../config'
import {
  changePassword,
  clearSession,
  deleteAccount,
  fetchMe,
  getStoredUser,
  updateDisplayName,
  updateIcalUrl,
} from '../auth'

const APP_VERSION = '2.2.0'

function PasswordField({ placeholder, value, onChange }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="input-wrap">
      <input
        className="input"
        type={visible ? 'text' : 'password'}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        style={{ paddingRight: 64 }}
      />
      <button type="button" className="input-toggle" onClick={() => setVisible(v => !v)}>
        {visible ? 'HIDE' : 'SHOW'}
      </button>
    </div>
  )
}

export default function Settings() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data: user } = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    initialData: getStoredUser,
    staleTime: 10 * 60 * 1000,
  })

  const [displayName, setDisplayName] = useState('')
  const [nameStatus, setNameStatus] = useState(null)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwError, setPwError] = useState(null)
  const [pwSuccess, setPwSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [icalUrl, setIcalUrl] = useState(null) // null = use server value
  const [icalStatus, setIcalStatus] = useState(null)
  const [savingIcal, setSavingIcal] = useState(false)

  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const currentIcalUrl = icalUrl ?? user?.ical_url ?? ''

  async function handleSaveIcalUrl(e) {
    e.preventDefault()
    setSavingIcal(true)
    setIcalStatus(null)
    try {
      await updateIcalUrl(currentIcalUrl.trim())
      queryClient.invalidateQueries({ queryKey: ['me'] })
      queryClient.invalidateQueries({ queryKey: ['appointments'] })
      setIcalUrl(null)
      setIcalStatus('Saved ✓ — your appointments now come from this calendar')
    } catch (err) {
      setIcalStatus(err.message)
    } finally {
      setSavingIcal(false)
    }
  }

  async function handleSaveDisplayName(e) {
    e.preventDefault()
    if (!displayName.trim()) return
    try {
      await updateDisplayName(displayName.trim())
      queryClient.invalidateQueries({ queryKey: ['me'] })
      setDisplayName('')
      setNameStatus('Saved ✓')
      setTimeout(() => setNameStatus(null), 2000)
    } catch (err) {
      setNameStatus(err.message)
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault()
    setPwError(null)
    setPwSuccess(false)

    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match')
      return
    }

    setSubmitting(true)
    try {
      await changePassword(currentPassword, newPassword)
      setPwSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setPwError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  function handleLogout() {
    clearSession()
    navigate('/login')
  }

  async function handleDeleteAccount() {
    setDeleting(true)
    try {
      await deleteAccount()
      navigate('/login')
    } catch {
      setDeleting(false)
      setShowDeleteModal(false)
    }
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1>Settings</h1>
        {user && <p className="subtitle">Signed in as {user.display_name}</p>}
      </header>

      <main>
        {/* Account */}
        <div className="card">
          <h2>Account</h2>

          <form onSubmit={handleSaveDisplayName}>
            <div className="field">
              <label className="input-label">Display name</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  type="text"
                  placeholder={user?.display_name || 'Your name'}
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  maxLength={80}
                />
                <button className="btn-secondary btn-small" type="submit" disabled={!displayName.trim()}>
                  Save
                </button>
              </div>
              {nameStatus && <p className="success-text" style={{ marginTop: 6, textAlign: 'left' }}>{nameStatus}</p>}
            </div>
          </form>

          <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label className="input-label" style={{ marginBottom: -4 }}>Change password</label>
            <PasswordField placeholder="Current password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
            <PasswordField placeholder="New password (8+ characters)" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
            <PasswordField placeholder="Confirm new password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />

            {pwError && <p className="error-text">{pwError}</p>}
            {pwSuccess && <p className="success-text">Password changed successfully</p>}

            <button className="btn-primary" type="submit" disabled={submitting}>
              {submitting ? 'Updating…' : 'Update password'}
            </button>
          </form>
        </div>

        {/* Calendar */}
        <div className="card">
          <h2>Calendar</h2>
          <p className="card-hint">
            Paste your personal calendar feed link (iCal). In SimplePractice:
            Settings → Calendar → Calendar feed link. Each therapist on this
            server has their own.
          </p>
          <form onSubmit={handleSaveIcalUrl}>
            <input
              className="input"
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="https://… or webcal://…"
              value={currentIcalUrl}
              onChange={e => setIcalUrl(e.target.value)}
              style={{ marginBottom: 10, fontSize: '0.85rem' }}
            />
            {icalStatus && (
              <p className={icalStatus.startsWith('Saved') ? 'success-text' : 'error-text'}
                 style={{ marginBottom: 10, textAlign: 'left' }}>
                {icalStatus}
              </p>
            )}
            <button className="btn-primary" type="submit" disabled={savingIcal || icalUrl === null}>
              {savingIcal ? 'Saving…' : 'Save calendar link'}
            </button>
          </form>
        </div>

        {/* App preferences */}
        <div className="card">
          <h2>App preferences</h2>
          <div className="settings-row">
            <span className="label">Note auto-delete</span>
            <span className="value">24 hours</span>
          </div>
          <div className="settings-row">
            <span className="label">Timezone</span>
            <span className="value">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
          </div>
          <p className="card-hint" style={{ marginTop: 10, marginBottom: 0 }}>
            More preferences coming soon.
          </p>
        </div>

        {/* About */}
        <div className="card">
          <h2>About</h2>
          <div className="settings-row">
            <span className="label">Version</span>
            <span className="value">{APP_VERSION}</span>
          </div>
          <div className="settings-row">
            <span className="label">Server</span>
            <span className="value">{new URL(API_BASE_URL).hostname}</span>
          </div>
          <div className="settings-row">
            <span className="label">Logged in as</span>
            <span className="value">{user ? `${user.display_name} (@${user.username})` : '—'}</span>
          </div>
        </div>

        {/* Danger zone */}
        <div className="card" style={{ border: '1px solid rgba(217, 70, 107, 0.25)' }}>
          <h2 style={{ color: 'var(--danger)' }}>Danger zone</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button className="btn-secondary" onClick={handleLogout}>
              Log out
            </button>
            <button className="btn-danger" onClick={() => setShowDeleteModal(true)}>
              Delete my account
            </button>
          </div>
        </div>
      </main>

      {showDeleteModal && (
        <div className="modal-backdrop" onClick={() => !deleting && setShowDeleteModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>Delete your account?</h3>
            <p>
              This permanently removes your account, your notes, and your AI
              profile from this server. This cannot be undone.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button className="btn-danger" onClick={handleDeleteAccount} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Yes, delete everything'}
              </button>
              <button className="btn-secondary" onClick={() => setShowDeleteModal(false)} disabled={deleting}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
