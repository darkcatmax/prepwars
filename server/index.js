import http from 'node:http'
import fs from 'node:fs'
import { WebSocketServer } from 'ws'
import { HttpError, api, authUser, readJson, registerSocket, resumeTimers } from './service.js'

function loadEnv() {
  if (!fs.existsSync('.env')) return
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!match || line.trim().startsWith('#')) continue
    if (process.env[match[1]] != null) continue
    process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
  }
}

loadEnv()

const jsonHeaders = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
}

function send(res, status, body) {
  res.writeHead(status, jsonHeaders)
  res.end(JSON.stringify(body))
}

function authed(req) {
  return authUser(req.headers.authorization || '')
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (req.method === 'OPTIONS') {
    res.writeHead(204, jsonHeaders)
    res.end()
    return
  }
  try {
    const result = await route(req, url)
    send(res, 200, result ?? { ok: true })
  } catch (error) {
    const status = error instanceof HttpError ? error.status : error.status || 500
    if (status >= 500) console.error(error)
    send(res, status, { error: error.message || 'Server error', code: error.code || null })
  }
})

async function route(req, url) {
  const { method } = req
  const path = url.pathname.replace(/\/$/, '') || '/'
  const body = async () => (method === 'GET' || method === 'DELETE' ? {} : readJson(req))

  if (method === 'GET' && path === '/api/health') return api.health()

  if (method === 'POST' && path === '/api/auth/signup') return api.signup(await body())
  if (method === 'POST' && path === '/api/auth/login') return api.login(await body())
  if (method === 'POST' && path === '/api/auth/guest') return api.guest(await body())
  if (method === 'POST' && path === '/api/auth/google') return api.google(await body())

  const user = authed(req)

  if (method === 'GET' && path === '/api/me') return api.me(user)
  if (method === 'PATCH' && path === '/api/me') return api.updateProfile(user, await body())

  if (method === 'GET' && path === '/api/quizzes') return api.listQuizzes(user, url.searchParams)
  if (method === 'POST' && path === '/api/quizzes') return api.createQuiz(user, await body())

  let match = path.match(/^\/api\/quizzes\/([^/]+)$/)
  if (match && method === 'GET') return api.getQuiz(user, decodeURIComponent(match[1]))
  if (match && method === 'PUT') return api.saveQuiz(user, decodeURIComponent(match[1]), await body())
  if (match && method === 'DELETE') return api.deleteQuiz(user, decodeURIComponent(match[1]))

  match = path.match(/^\/api\/quizzes\/([^/]+)\/duplicate$/)
  if (match && method === 'POST') return api.duplicateQuiz(user, decodeURIComponent(match[1]))
  match = path.match(/^\/api\/quizzes\/([^/]+)\/export$/)
  if (match && method === 'GET') return api.exportQuiz(user, decodeURIComponent(match[1]))

  if (method === 'POST' && path === '/api/import') return api.importQuiz(user, await body())
  if (method === 'POST' && path === '/api/extract') return api.extract(user, await body())
  if (method === 'POST' && path === '/api/generate') return api.generate(user, await body())
  if (method === 'POST' && path === '/api/parse') return api.parse(user, await body())
  if (method === 'POST' && path === '/api/regenerate') return api.regenerate(user, await body())

  if (method === 'POST' && path === '/api/rooms') return api.createRoom(user, await body())
  if (method === 'POST' && path === '/api/rooms/join') return api.joinRoom(user, await body())
  match = path.match(/^\/api\/rooms\/([^/]+)$/)
  if (match && method === 'GET') return api.getRoom(user, decodeURIComponent(match[1]))
  if (match && method === 'PATCH') return api.updateRoom(user, decodeURIComponent(match[1]), await body())
  match = path.match(/^\/api\/rooms\/([^/]+)\/ready$/)
  if (match && method === 'POST') return api.setReady(user, decodeURIComponent(match[1]), (await body()).ready)
  match = path.match(/^\/api\/rooms\/([^/]+)\/start$/)
  if (match && method === 'POST') return api.startRoom(user, decodeURIComponent(match[1]))
  match = path.match(/^\/api\/rooms\/([^/]+)\/leave$/)
  if (match && method === 'POST') return api.leaveRoom(user, decodeURIComponent(match[1]))

  if (method === 'POST' && path === '/api/solo') return api.solo(user, await body())

  match = path.match(/^\/api\/matches\/([^/]+)$/)
  if (match && method === 'GET') return api.getMatch(user, decodeURIComponent(match[1]), url.searchParams.get('review') === '1')
  match = path.match(/^\/api\/matches\/([^/]+)\/answer$/)
  if (match && method === 'POST') return api.answer(user, decodeURIComponent(match[1]), await body())
  match = path.match(/^\/api\/matches\/([^/]+)\/wager$/)
  if (match && method === 'POST') return api.wager(user, decodeURIComponent(match[1]), await body())
  match = path.match(/^\/api\/matches\/([^/]+)\/powerup$/)
  if (match && method === 'POST') return api.powerup(user, decodeURIComponent(match[1]), await body())
  match = path.match(/^\/api\/matches\/([^/]+)\/advance$/)
  if (match && method === 'POST') return api.advance(user, decodeURIComponent(match[1]))
  match = path.match(/^\/api\/matches\/([^/]+)\/rematch$/)
  if (match && method === 'POST') return api.rematch(user, decodeURIComponent(match[1]))
  match = path.match(/^\/api\/matches\/([^/]+)\/mistakes$/)
  if (match && method === 'POST') return api.mistakesQuiz(user, decodeURIComponent(match[1]))
  match = path.match(/^\/api\/matches\/([^/]+)\/weak-topics$/)
  if (match && method === 'POST') return api.weakTopicsBattle(user, decodeURIComponent(match[1]))
  match = path.match(/^\/api\/matches\/([^/]+)\/analyze$/)
  if (match && method === 'POST') return api.analyze(user, decodeURIComponent(match[1]))

  if (method === 'GET' && path === '/api/bookmarks') return api.bookmarks(user)
  if (method === 'POST' && path === '/api/bookmarks') return api.bookmark(user, await body())
  if (method === 'POST' && path === '/api/bookmarks/reuse') return api.reuseBookmarks(user)

  if (method === 'GET' && path === '/api/leaderboard') return api.leaderboard(user, url.searchParams.get('period') || 'all')
  if (method === 'GET' && path === '/api/history') return api.history(user)
  if (method === 'GET' && path === '/api/analytics') return api.analytics(user)
  if (method === 'GET' && path === '/api/h2h') return api.h2h(user, url.searchParams.get('username') || '')
  if (method === 'GET' && path === '/api/friends') return api.friends(user)
  if (method === 'POST' && path === '/api/friends') return api.addFriend(user, await body())
  match = path.match(/^\/api\/friends\/([^/]+)\/accept$/)
  if (match && method === 'POST') return api.acceptFriend(user, decodeURIComponent(match[1]))

  throw new HttpError(404, 'Unknown API route')
}

const wss = new WebSocketServer({ noServer: true })

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://localhost')
  if (url.pathname !== '/ws') {
    socket.destroy()
    return
  }
  let user
  try {
    user = authUser(url.searchParams.get('token') || '')
  } catch {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
    socket.destroy()
    return
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    registerSocket(ws, user.profile.id)
  })
})

resumeTimers()

const port = Number(process.env.PORT) || 8787
server.listen(port, () => {
  console.log(`PrepWars server http://localhost:${port}`)
})
