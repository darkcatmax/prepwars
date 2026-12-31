export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

function root() {
  const configured = import.meta.env.VITE_API_URL?.trim()

  if (configured) {
    return configured.replace(/\/$/, '')
  }

  return import.meta.env.DEV
    ? window.location.origin
    : 'https://prepwars.onrender.com'
}

export function socketUrl() {
  const configured = import.meta.env.VITE_WS_URL?.trim()

  if (configured) {
    return configured.replace(/\/$/, '')
  }

  const url = new URL(root())

  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = '/ws'

  return url.toString()
}

export function socketUrl() {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL.replace(/\/$/, '')
  const base = root()
  const url = new URL(base)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = '/ws'
  url.search = ''
  return url.toString().replace(/\/$/, '')
}

export function getToken() {
  return localStorage.getItem('pw_token') || ''
}

export function setToken(token) {
  if (token) localStorage.setItem('pw_token', token)
  else localStorage.removeItem('pw_token')
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body != null) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${root()}${path}`, {
    method,
    headers,
    body: body != null ? JSON.stringify(body) : undefined,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(data.error || 'Request failed', response.status)
  return data
}

export const api = {
  health: () => request('/api/health'),
  signup: (body) => request('/api/auth/signup', { method: 'POST', body }),
  login: (body) => request('/api/auth/login', { method: 'POST', body }),
  guest: (body) => request('/api/auth/guest', { method: 'POST', body }),
  google: (body) => request('/api/auth/google', { method: 'POST', body }),
  me: () => request('/api/me'),
  updateProfile: (body) => request('/api/me', { method: 'PATCH', body }),
  quizzes: (params = '') => request(`/api/quizzes${params}`),
  quiz: (id) => request(`/api/quizzes/${id}`),
  createQuiz: (body) => request('/api/quizzes', { method: 'POST', body }),
  saveQuiz: (id, body) => request(`/api/quizzes/${id}`, { method: 'PUT', body }),
  deleteQuiz: (id) => request(`/api/quizzes/${id}`, { method: 'DELETE' }),
  duplicateQuiz: (id) => request(`/api/quizzes/${id}/duplicate`, { method: 'POST' }),
  exportQuiz: (id) => request(`/api/quizzes/${id}/export`),
  extract: (body) => request('/api/extract', { method: 'POST', body }),
  generate: (body) => request('/api/generate', { method: 'POST', body }),
  parse: (body) => request('/api/parse', { method: 'POST', body }),
  regenerate: (body) => request('/api/regenerate', { method: 'POST', body }),
  createRoom: (body) => request('/api/rooms', { method: 'POST', body }),
  joinRoom: (body) => request('/api/rooms/join', { method: 'POST', body }),
  room: (code) => request(`/api/rooms/${code}`),
  updateRoom: (id, body) => request(`/api/rooms/${id}`, { method: 'PATCH', body }),
  ready: (id, ready) => request(`/api/rooms/${id}/ready`, { method: 'POST', body: { ready } }),
  startRoom: (id) => request(`/api/rooms/${id}/start`, { method: 'POST', body: {} }),
  leaveRoom: (id) => request(`/api/rooms/${id}/leave`, { method: 'POST', body: {} }),
  solo: (body) => request('/api/solo', { method: 'POST', body }),
  match: (id) => request(`/api/matches/${id}`),
  answer: (id, selected) => request(`/api/matches/${id}/answer`, { method: 'POST', body: { selected } }),
  wager: (id, amount) => request(`/api/matches/${id}/wager`, { method: 'POST', body: { amount } }),
  powerup: (id, kind) => request(`/api/matches/${id}/powerup`, { method: 'POST', body: { kind } }),
  advance: (id) => request(`/api/matches/${id}/advance`, { method: 'POST', body: {} }),
  rematch: (id) => request(`/api/matches/${id}/rematch`, { method: 'POST', body: {} }),
  mistakes: (id) => request(`/api/matches/${id}/mistakes`, { method: 'POST', body: {} }),
  weakTopics: (id) => request(`/api/matches/${id}/weak-topics`, { method: 'POST', body: {} }),
  importQuiz: (body) => request('/api/import', { method: 'POST', body }),
  analyze: (id) => request(`/api/matches/${id}/analyze`, { method: 'POST', body: {} }),
  bookmarks: () => request('/api/bookmarks'),
  bookmark: (body) => request('/api/bookmarks', { method: 'POST', body }),
  reuseBookmarks: () => request('/api/bookmarks/reuse', { method: 'POST', body: {} }),
  leaderboard: (period) => request(`/api/leaderboard?period=${period}`),
  history: () => request('/api/history'),
  analytics: () => request('/api/analytics'),
  h2h: (username) => request(`/api/h2h?username=${encodeURIComponent(username)}`),
  friends: () => request('/api/friends'),
  addFriend: (username) => request('/api/friends', { method: 'POST', body: { username } }),
  acceptFriend: (id) => request(`/api/friends/${id}/accept`, { method: 'POST', body: {} }),
}

export async function filePayload(file) {
  const data = await file.arrayBuffer()
  const bytes = new Uint8Array(data)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return { filename: file.name, mime: file.type || 'application/octet-stream', base64: btoa(binary) }
}
