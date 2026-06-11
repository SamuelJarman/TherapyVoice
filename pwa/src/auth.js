import { API_BASE_URL } from './config'

const TOKEN_KEY = 'tv_session'

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  sessionStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY)
}

export function isLoggedIn() {
  return !!getToken()
}

export async function checkPinConfigured() {
  const res = await fetch(`${API_BASE_URL}/auth/status`)
  const data = await res.json()
  return data.pin_configured
}

export async function setupPin(pin) {
  const res = await fetch(`${API_BASE_URL}/auth/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.detail)
  }
  const data = await res.json()
  setToken(data.token)
}

export async function login(pin) {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  })
  if (!res.ok) throw new Error('Incorrect PIN')
  const data = await res.json()
  setToken(data.token)
}

export async function changePin(currentPin, newPin) {
  const res = await fetch(`${API_BASE_URL}/auth/change-pin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${getToken()}`,
    },
    body: JSON.stringify({ current_pin: currentPin, new_pin: newPin }),
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.detail)
  }
  const data = await res.json()
  setToken(data.token)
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
