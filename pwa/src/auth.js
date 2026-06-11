import { API_BASE_URL } from './config'

const TOKEN_KEY = 'tv_session'
const USER_KEY = 'tv_user'

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  sessionStorage.setItem(TOKEN_KEY, token)
}

export function clearSession() {
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(USER_KEY)
}

export function isLoggedIn() {
  return !!getToken()
}

export function getStoredUser() {
  try {
    return JSON.parse(sessionStorage.getItem(USER_KEY)) || null
  } catch {
    return null
  }
}

function storeUser(user) {
  sessionStorage.setItem(USER_KEY, JSON.stringify(user))
}

async function jsonOrThrow(res, fallbackMessage) {
  if (!res.ok) {
    let detail = fallbackMessage
    try {
      const err = await res.json()
      if (err.detail) detail = typeof err.detail === 'string' ? err.detail : fallbackMessage
    } catch { /* non-JSON error body */ }
    throw new Error(detail)
  }
  return res.json()
}

export async function checkAuthStatus() {
  const res = await fetch(`${API_BASE_URL}/auth/status`)
  return res.json() // { registered, pin_configured }
}

export async function register(username, password, displayName) {
  const res = await fetch(`${API_BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, display_name: displayName }),
  })
  const data = await jsonOrThrow(res, 'Could not create account')
  setToken(data.token)
  storeUser(data.user)
  return data.user
}

export async function login(username, password) {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  const data = await jsonOrThrow(res, 'Incorrect username or password')
  setToken(data.token)
  storeUser(data.user)
  return data.user
}

export async function changePassword(currentPassword, newPassword) {
  const res = await authFetch(`${API_BASE_URL}/auth/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  })
  const data = await jsonOrThrow(res, 'Could not change password')
  setToken(data.token)
}

export async function updateDisplayName(displayName) {
  const res = await authFetch(`${API_BASE_URL}/auth/display-name`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ display_name: displayName }),
  })
  const user = await jsonOrThrow(res, 'Could not update display name')
  storeUser(user)
  return user
}

export async function updateIcalUrl(icalUrl) {
  const res = await authFetch(`${API_BASE_URL}/auth/ical-url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ical_url: icalUrl }),
  })
  const user = await jsonOrThrow(res, 'Could not save calendar link')
  storeUser(user)
  return user
}

export async function fetchMe() {
  const res = await authFetch(`${API_BASE_URL}/auth/me`)
  const user = await jsonOrThrow(res, 'Session expired')
  storeUser(user)
  return user
}

export async function deleteAccount() {
  const res = await authFetch(`${API_BASE_URL}/auth/me`, { method: 'DELETE' })
  await jsonOrThrow(res, 'Could not delete account')
  clearSession()
}

export function authFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      'Authorization': `Bearer ${getToken()}`,
    },
  })
}
