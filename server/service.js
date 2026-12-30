import { randomBytes, scryptSync, timingSafeEqual } from 'crypto'
import { getDb, update } from './store.js'
import { geminiJSON } from './gemini.js'
import { extractUpload } from './extract.js'
import { fallbackHint, normalizeQuestion, parseQuizText, validateQuestionList } from '../supabase/functions/_shared/validate.js'
import {
  advance,
  cancelHint,
  createMatchState,
  defaultSettings,
  hintContext,
  setConnected,
  setHint,
  submitAnswer,
  submitWager,
  tick,
  usePowerup,
  viewMatch,
} from '../supabase/functions/_shared/game-core.js'

export class HttpError extends Error {
  constructor(status, message, code) {
    super(message)
    this.status = status
    this.code = code
  }
}

const timers = new Map()
const sockets = new Set()

function uid() {
  return crypto.randomUUID()
}

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = scryptSync(password, salt, 32).toString('hex')
  return `${salt}:${hash}`
}

function checkPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':')
  if (!salt || !hash) return false
  const actual = scryptSync(password, salt, 32)
  const expected = Buffer.from(hash, 'hex')
  return expected.length === actual.length && timingSafeEqual(actual, expected)
}

function publicProfile(profile) {
  if (!profile) return null
  return {
    id: profile.id,
    username: profile.username,
    avatar: profile.avatar,
    xp: profile.xp,
    streak: profile.streak,
    lastPlayedDate: profile.lastPlayedDate,
    wins: profile.wins,
    losses: profile.losses,
    draws: profile.draws,
    coins: profile.coins,
    matchesPlayed: profile.matchesPlayed,
  }
}

function issueSession(db, userId) {
  const token = randomBytes(24).toString('hex')
  db.sessions.push({ token, userId, createdAt: Date.now() })
  return token
}

export function authUser(header) {
  const token = String(header || '').replace(/^Bearer\s+/i, '')
  if (!token) throw new HttpError(401, 'Sign in first')
  const db = getDb()
  const session = db.sessions.find((s) => s.token === token)
  if (!session) throw new HttpError(401, 'Session expired. Sign in again.')
  const profile = db.profiles.find((p) => p.id === session.userId)
  if (!profile) throw new HttpError(401, 'Profile missing')
  return { token, profile }
}

function usernameTaken(db, username, exceptId) {
  return db.profiles.some((p) => p.id !== exceptId && p.username.toLowerCase() === username.toLowerCase())
}

function cleanUsername(value) {
  const username = String(value || '').trim()
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(username)) {
    throw new HttpError(400, 'Username must be 3–16 characters: letters, numbers, underscore.')
  }
  return username
}

export function registerSocket(ws, userId) {
  const socket = { ws, userId, matchId: null, roomId: null }
  sockets.add(socket)
  presence(userId, true)
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw))
      if (msg.op === 'watch') {
        socket.matchId = msg.matchId || null
        socket.roomId = msg.roomId || null
        push(socket)
      }
    } catch {
      /* ignore malformed client frames */
    }
  })
  ws.on('close', () => {
    sockets.delete(socket)
    const still = [...sockets].some((s) => s.userId === userId)
    if (!still) presence(userId, false)
  })
  return socket
}

function presence(userId, online) {
  const matchIds = []
  update((db) => {
    for (const row of db.roomPlayers) {
      if (row.userId === userId) row.connected = online
    }
    for (const match of db.matches) {
      if (match.state?.status !== 'live') continue
      const player = match.state.players.find((p) => p.userId === userId)
      if (!player) continue
      const next = setConnected(match.state, userId, online)
      match.state = next.state
      matchIds.push(match.id)
    }
  })
  for (const id of matchIds) broadcastMatch(id)
  broadcastRooms()
}

function push(socket) {
  const db = getDb()
  if (socket.matchId) {
    const match = db.matches.find((m) => m.id === socket.matchId)
    if (match && match.state.players.some((p) => p.userId === socket.userId)) {
      socket.ws.send(JSON.stringify({
      type: 'match',
      match: viewMatch(match.state, socket.userId, Date.now()),
      rematch: match.rematch || null,
    }))
    }
  }
  if (socket.roomId) {
    const room = db.rooms.find((r) => r.id === socket.roomId)
    if (room && db.roomPlayers.some((p) => p.roomId === room.id && p.userId === socket.userId)) {
      socket.ws.send(JSON.stringify({ type: 'room', room: roomView(db, room) }))
    }
  }
}

function broadcastMatch(matchId) {
  for (const socket of sockets) {
    if (socket.matchId === matchId && socket.ws.readyState === 1) push(socket)
  }
}

function broadcastRooms() {
  for (const socket of sockets) {
    if (socket.roomId && socket.ws.readyState === 1) push(socket)
  }
}

function schedule(matchId, endsAt) {
  clearTimeout(timers.get(matchId))
  const delay = Math.max(50, endsAt - Date.now() + 30)
  timers.set(matchId, setTimeout(() => tickMatch(matchId), delay))
}

function dayKey(ts) {
  return new Date(ts).toISOString().slice(0, 10)
}

function updateStreak(profile, now) {
  const today = dayKey(now)
  if (profile.lastPlayedDate === today) return
  const yesterday = dayKey(now - 24 * 60 * 60 * 1000)
  profile.streak = profile.lastPlayedDate === yesterday ? profile.streak + 1 : 1
  profile.lastPlayedDate = today
}

function applyRewards(db, state) {
  if (db.results.some((r) => r.matchId === state.id)) return
  const playerIds = state.players.map((p) => p.userId)
  for (const player of state.players) {
    const profile = db.profiles.find((p) => p.id === player.userId)
    if (!profile) continue
    profile.xp += player.xpEarned
    profile.coins = Math.max(0, profile.coins + (player.coins - player.coinsStart))
    profile.matchesPlayed += 1
    if (state.draw) profile.draws += 1
    else if (state.winnerId === player.userId) profile.wins += 1
    else profile.losses += 1
    updateStreak(profile, Date.now())
    db.xpEvents.push({ userId: player.userId, amount: player.xpEarned, ts: Date.now(), matchId: state.id })
    db.results.push({
      id: uid(),
      matchId: state.id,
      userId: player.userId,
      score: player.score,
      correct: player.correct,
      wrong: player.wrong,
      unanswered: player.unanswered,
      accuracy: player.accuracy,
      avgTimeMs: player.avgTimeMs,
      longestStreak: player.longestStreak,
      fastestMs: player.fastestMs,
      xp: player.xpEarned,
      place: player.place,
      topicStats: player.topicStats,
      mode: state.settings.mode,
      quizTitle: state.quizTitle,
      createdAt: Date.now(),
      playerIds,
      draw: state.draw,
      winnerId: state.winnerId,
    })
    for (const achievementId of player.achievementsNew || []) {
      if (!db.playerAchievements.some((a) => a.userId === player.userId && a.achievementId === achievementId)) {
        db.playerAchievements.push({ userId: player.userId, achievementId, unlockedAt: Date.now() })
      }
    }
  }
}

function commitMatch(db, match, nextState) {
  const wasRewarded = match.rewardsApplied
  match.state = nextState
  if (!wasRewarded && nextState.xpApplied) {
    applyRewards(db, nextState)
    match.rewardsApplied = true
    const room = db.rooms.find((r) => r.id === match.roomId)
    if (room) room.status = 'finished'
  }
}

export function tickMatch(matchId) {
  let changed = false
  let endsAt = 0
  let live = false
  update((db) => {
    const match = db.matches.find((m) => m.id === matchId)
    if (!match || match.state.status === 'finished') return
    const result = tick(match.state, Date.now())
    if (!result.changed) return
    changed = true
    commitMatch(db, match, result.state)
    endsAt = result.state.phaseEndsAt
    live = result.state.status === 'live'
  })
  if (!changed) return
  broadcastMatch(matchId)
  broadcastRooms()
  if (live) schedule(matchId, endsAt)
}

export function resumeTimers() {
  for (const match of getDb().matches) {
    if (match.state?.status === 'live') schedule(match.id, match.state.phaseEndsAt)
  }
}

function quizQuestions(db, quizId) {
  return db.questions.filter((q) => q.quizId === quizId).sort((a, b) => a.order - b.order)
}

function canSeeKeys(quiz, userId) {
  return Boolean(quiz && quiz.ownerId === userId && !quiz.blind && !quiz.isSample)
}

function presentQuiz(db, quiz, userId) {
  const show = canSeeKeys(quiz, userId)
  const questions = quizQuestions(db, quiz.id).map((q) => {
    const key = db.answerKeys.find((k) => k.questionId === q.id)
    return {
      ...q,
      correct: show ? key?.correct ?? null : undefined,
      explanation: show ? key?.explanation ?? '' : undefined,
      hasKey: Boolean(key && key.correct != null && (!Array.isArray(key.correct) || key.correct.length)),
    }
  })
  return { ...quiz, questions }
}

function playable(db, quizId) {
  return quizQuestions(db, quizId)
    .map((q) => {
      const key = db.answerKeys.find((k) => k.questionId === q.id)
      if (!key || key.correct == null || (Array.isArray(key.correct) && key.correct.length === 0)) return null
      return { ...q, correct: key.correct, explanation: key.explanation || '' }
    })
    .filter(Boolean)
}

function writeQuestions(db, quiz, incoming) {
  const previous = new Map(
    quizQuestions(db, quiz.id).map((q) => {
      const key = db.answerKeys.find((k) => k.questionId === q.id)
      return [q.id, key]
    }),
  )
  const oldIds = new Set(previous.keys())
  db.questions = db.questions.filter((q) => q.quizId !== quiz.id)
  db.answerKeys = db.answerKeys.filter((k) => !oldIds.has(k.questionId))
  const list = (incoming || []).slice(0, 100)
  list.forEach((raw, index) => {
    const { question } = normalizeQuestion(raw, index)
    const id = raw.id && previous.has(raw.id) ? raw.id : uid()
    const kept = previous.get(raw.id)
    let correct = question.correct
    let explanation = question.explanation
    const missing =
      correct == null ||
      (Array.isArray(correct) && correct.length === 0) ||
      question.flagReasons.some((r) => r.startsWith('Missing'))
    if (missing && kept?.correct != null) {
      correct = kept.correct
      if (!explanation) explanation = kept.explanation || ''
      question.flagReasons = question.flagReasons.filter((r) => !r.startsWith('Missing'))
      question.flagged = question.flagReasons.length > 0
    }
    db.questions.push({
      id,
      quizId: quiz.id,
      order: index,
      type: question.type,
      prompt: question.prompt,
      code: question.code,
      image: question.image,
      options: question.options,
      difficulty: question.difficulty,
      topic: question.topic,
      timeLimit: question.timeLimit,
      flagged: question.flagged,
      flagReasons: question.flagReasons,
    })
    if (correct != null && (!Array.isArray(correct) || correct.length)) {
      db.answerKeys.push({ questionId: id, correct, explanation })
    }
  })
  quiz.updatedAt = Date.now()
}

function storeGenerated(db, userId, body, questions, blind) {
  const quiz = {
    id: uid(),
    ownerId: userId,
    title: String(body.title || 'Untitled quiz').slice(0, 80),
    subject: String(body.subject || 'General').slice(0, 40),
    topic: String(body.topic || body.subject || 'General').slice(0, 40),
    subtopic: String(body.subtopic || '').slice(0, 40),
    folder: String(body.folder || 'My quizzes').slice(0, 40),
    isSample: false,
    isPublic: false,
    blind: Boolean(blind),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
  db.quizzes.push(quiz)
  writeQuestions(db, quiz, questions)
  return quiz
}

function assertRate(db, userId) {
  const hour = Date.now() - 60 * 60 * 1000
  db.aiUsage = db.aiUsage.filter((row) => row.ts > Date.now() - 24 * 60 * 60 * 1000)
  const recent = db.aiUsage.filter((row) => row.userId === userId && row.ts > hour)
  if (recent.length >= 12) throw new HttpError(429, 'AI rate limit reached: 12 requests per hour.', 'RATE')
  db.aiUsage.push({ userId, ts: Date.now() })
}

function generationPrompt(body, sourceText) {
  return `Create original technical-interview questions and return JSON {"questions":[...]}.
Each item must include question, type, options, correctAnswer, explanation, topic, difficulty (easy|medium|hard), timeLimitSeconds, confidence from 0 to 1, and code when the question depends on a snippet.
Allowed types: mcq, multi, tf, fill, code_output, debug, sql, scenario, aptitude.
For multi, correctAnswer is an array of option letters or texts. For fill, options is [] and correctAnswer is an array of acceptable strings.
Count: ${Math.max(1, Math.min(100, Number(body.count) || 5))}
Difficulty: ${body.difficulty || 'mixed'}
Subject: ${body.subject || 'General'}
Topic: ${body.topic || 'General'}
Subtopic: ${body.subtopic || 'any'}
Preferred type: ${body.questionType || 'mixed'}
Programming language: ${body.language || 'unspecified'}
Target seconds: ${body.timePerQuestion || 20}
Custom instructions: ${body.prompt || 'None'}
${body.strictSource ? 'STRICT SOURCE MODE: use only the source below. If it does not support a question, skip it and lower confidence instead of inventing facts.' : 'You may use standard interview knowledge.'}
${sourceText ? `SOURCE:\n${sourceText.slice(0, 28000)}` : ''}`
}

function roomView(db, room) {
  const players = db.roomPlayers
    .filter((p) => p.roomId === room.id)
    .map((p) => {
      const profile = db.profiles.find((profile) => profile.id === p.userId)
      return {
        userId: p.userId,
        username: profile?.username || 'Player',
        avatar: profile?.avatar || 'violet',
        ready: p.ready,
        connected: p.connected !== false,
        host: room.hostId === p.userId,
      }
    })
  const quiz = db.quizzes.find((q) => q.id === room.quizId)
  return {
    id: room.id,
    code: room.code,
    status: room.status,
    hostId: room.hostId,
    quizId: room.quizId,
    quizTitle: quiz?.title || 'Quiz',
    settings: room.settings,
    matchId: room.matchId || null,
    players,
  }
}

function requireMember(db, room, userId) {
  const member = db.roomPlayers.find((p) => p.roomId === room.id && p.userId === userId)
  if (!member) throw new HttpError(403, 'Join this room first')
  return member
}

function mutateMatch(matchId, userId, fn) {
  let error = null
  let changed = false
  let endsAt = 0
  let live = false
  update((db) => {
    const match = db.matches.find((m) => m.id === matchId)
    if (!match) throw new HttpError(404, 'Match not found')
    if (!match.state.players.some((p) => p.userId === userId)) throw new HttpError(403, 'You are not in this match')
    const result = fn(match.state)
    if (result.error) {
      error = result.error
      return
    }
    if (!result.changed) return
    changed = true
    commitMatch(db, match, result.state)
    endsAt = result.state.phaseEndsAt
    live = result.state.status === 'live'
  })
  if (error) throw new HttpError(400, error)
  if (changed) {
    broadcastMatch(matchId)
    if (live) schedule(matchId, endsAt)
  }
}

export const api = {
  health() {
    return { ok: true, ai: Boolean(process.env.GEMINI_API_KEY), mode: 'local' }
  },

  signup({ email, password, username }) {
    const cleanEmail = String(email || '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new HttpError(400, 'Enter a valid email')
    if (String(password || '').length < 6) throw new HttpError(400, 'Password must be at least 6 characters')
    const name = cleanUsername(username)
    return update((db) => {
      if (db.users.some((u) => u.email === cleanEmail)) throw new HttpError(400, 'That email is already registered')
      if (usernameTaken(db, name)) throw new HttpError(400, 'That username is taken')
      const id = uid()
      db.users.push({ id, email: cleanEmail, passwordHash: hashPassword(password), createdAt: Date.now() })
      db.profiles.push({
        id,
        username: name,
        avatar: 'violet',
        xp: 0,
        streak: 0,
        lastPlayedDate: null,
        wins: 0,
        losses: 0,
        draws: 0,
        coins: 300,
        matchesPlayed: 0,
      })
      return { token: issueSession(db, id), profile: publicProfile(db.profiles.at(-1)) }
    })
  },

  login({ email, password }) {
    const cleanEmail = String(email || '').trim().toLowerCase()
    const db = getDb()
    const user = db.users.find((u) => u.email === cleanEmail)
    if (!user || !checkPassword(password || '', user.passwordHash)) throw new HttpError(400, 'Email or password is incorrect')
    const token = update((live) => issueSession(live, user.id))
    const profile = db.profiles.find((p) => p.id === user.id)
    return { token, profile: publicProfile(profile) }
  },

  google({ email, username, providerId }) {
    const cleanEmail = String(email || '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new HttpError(400, 'Google account has no usable email')
    return update((db) => {
      let account = db.users.find((u) => u.email === cleanEmail)
      if (!account) {
        let name = String(username || cleanEmail.split('@')[0] || 'player').replace(/[^a-zA-Z0-9_]/g, '')
        if (name.length < 3) name = `player${Math.floor(100 + Math.random() * 900)}`
        name = name.slice(0, 16)
        while (usernameTaken(db, name)) name = `${name.slice(0, 12)}${Math.floor(10 + Math.random() * 89)}`.slice(0, 16)
        const id = uid()
        account = { id, email: cleanEmail, passwordHash: null, provider: 'google', providerId: providerId || null, createdAt: Date.now() }
        db.users.push(account)
        db.profiles.push({
          id,
          username: name,
          avatar: 'blue',
          xp: 0,
          streak: 0,
          lastPlayedDate: null,
          wins: 0,
          losses: 0,
          draws: 0,
          coins: 300,
          matchesPlayed: 0,
        })
      }
      const profile = db.profiles.find((p) => p.id === account.id)
      return { token: issueSession(db, account.id), profile: publicProfile(profile) }
    })
  },

  guest({ username }) {
    const name = cleanUsername(username || `guest_${Math.floor(1000 + Math.random() * 9000)}`)
    return update((db) => {
      if (usernameTaken(db, name)) throw new HttpError(400, 'That username is taken')
      const id = uid()
      db.users.push({ id, email: null, passwordHash: null, guest: true, createdAt: Date.now() })
      const profile = {
        id,
        username: name,
        avatar: ['violet', 'blue', 'green', 'amber', 'rose', 'cyan'][Math.floor(Math.random() * 6)],
        xp: 0,
        streak: 0,
        lastPlayedDate: null,
        wins: 0,
        losses: 0,
        draws: 0,
        coins: 300,
        matchesPlayed: 0,
      }
      db.profiles.push(profile)
      return { token: issueSession(db, id), profile: publicProfile(profile) }
    })
  },

  me(user) {
    const db = getDb()
    const unlocked = db.playerAchievements.filter((a) => a.userId === user.profile.id)
    return {
      profile: publicProfile(user.profile),
      achievements: db.achievements.map((a) => ({
        ...a,
        unlockedAt: unlocked.find((u) => u.achievementId === a.id)?.unlockedAt || null,
      })),
    }
  },

  updateProfile(user, body) {
    return update((db) => {
      const profile = db.profiles.find((p) => p.id === user.profile.id)
      if (body.username) {
        const name = cleanUsername(body.username)
        if (usernameTaken(db, name, profile.id)) throw new HttpError(400, 'That username is taken')
        profile.username = name
      }
      if (body.avatar) profile.avatar = String(body.avatar).slice(0, 20)
      return { profile: publicProfile(profile) }
    })
  },

  listQuizzes(user, query) {
    const db = getDb()
    const q = String(query.get('q') || '').toLowerCase()
    const folder = String(query.get('folder') || '')
    return {
      quizzes: db.quizzes
        .filter((quiz) => quiz.ownerId === user.profile.id || quiz.isSample || quiz.isPublic)
        .filter((quiz) => !q || `${quiz.title} ${quiz.topic} ${quiz.subject}`.toLowerCase().includes(q))
        .filter((quiz) => !folder || quiz.folder === folder)
        .map((quiz) => ({
          ...quiz,
          count: quizQuestions(db, quiz.id).length,
          mine: quiz.ownerId === user.profile.id,
        })),
      folders: [...new Set(db.quizzes.filter((quiz) => quiz.ownerId === user.profile.id).map((quiz) => quiz.folder || 'My quizzes'))],
    }
  },

  getQuiz(user, quizId) {
    const db = getDb()
    const quiz = db.quizzes.find((q) => q.id === quizId)
    if (!quiz) throw new HttpError(404, 'Quiz not found')
    if (quiz.ownerId !== user.profile.id && !quiz.isSample && !quiz.isPublic) throw new HttpError(403, 'You cannot open this quiz')
    return { quiz: presentQuiz(db, quiz, user.profile.id) }
  },

  createQuiz(user, body) {
    return update((db) => {
      const quiz = {
        id: uid(),
        ownerId: user.profile.id,
        title: String(body.title || 'Untitled quiz').slice(0, 80),
        subject: String(body.subject || 'General').slice(0, 40),
        topic: String(body.topic || 'General').slice(0, 40),
        subtopic: String(body.subtopic || '').slice(0, 40),
        folder: String(body.folder || 'My quizzes').slice(0, 40),
        isSample: false,
        isPublic: Boolean(body.isPublic),
        blind: Boolean(body.blind),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      db.quizzes.push(quiz)
      writeQuestions(db, quiz, body.questions || [])
      return { quiz: presentQuiz(db, quiz, user.profile.id) }
    })
  },

  saveQuiz(user, quizId, body) {
    return update((db) => {
      const quiz = db.quizzes.find((q) => q.id === quizId)
      if (!quiz || quiz.ownerId !== user.profile.id || quiz.isSample) throw new HttpError(403, 'You can only edit your own quizzes')
      if (body.title != null) quiz.title = String(body.title).slice(0, 80)
      if (body.subject != null) quiz.subject = String(body.subject).slice(0, 40)
      if (body.topic != null) quiz.topic = String(body.topic).slice(0, 40)
      if (body.subtopic != null) quiz.subtopic = String(body.subtopic).slice(0, 40)
      if (body.folder != null) quiz.folder = String(body.folder).slice(0, 40)
      if (body.isPublic != null) quiz.isPublic = Boolean(body.isPublic)
      if (body.blind != null) quiz.blind = Boolean(body.blind)
      if (Array.isArray(body.questions)) writeQuestions(db, quiz, body.questions)
      return { quiz: presentQuiz(db, quiz, user.profile.id) }
    })
  },

  deleteQuiz(user, quizId) {
    update((db) => {
      const quiz = db.quizzes.find((q) => q.id === quizId)
      if (!quiz || quiz.ownerId !== user.profile.id || quiz.isSample) throw new HttpError(403, 'You cannot delete this quiz')
      const ids = new Set(quizQuestions(db, quizId).map((q) => q.id))
      db.quizzes = db.quizzes.filter((q) => q.id !== quizId)
      db.questions = db.questions.filter((q) => q.quizId !== quizId)
      db.answerKeys = db.answerKeys.filter((k) => !ids.has(k.questionId))
    })
    return { ok: true }
  },

  duplicateQuiz(user, quizId) {
    return update((db) => {
      const quiz = db.quizzes.find((q) => q.id === quizId)
      if (!quiz) throw new HttpError(404, 'Quiz not found')
      const copy = {
        ...quiz,
        id: uid(),
        ownerId: user.profile.id,
        title: `${quiz.title} copy`.slice(0, 80),
        isSample: false,
        isPublic: false,
        blind: Boolean(quiz.blind),
        folder: quiz.folder || 'My quizzes',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      db.quizzes.push(copy)
      for (const question of quizQuestions(db, quiz.id)) {
        const id = uid()
        const key = db.answerKeys.find((k) => k.questionId === question.id)
        db.questions.push({ ...question, id, quizId: copy.id })
        if (key) db.answerKeys.push({ questionId: id, correct: key.correct, explanation: key.explanation })
      }
      return { quiz: presentQuiz(db, copy, user.profile.id) }
    })
  },

  importQuiz(user, body) {
    const parsed = parseQuizText(body.text || '')
    if (!parsed.questions.length) throw new HttpError(400, parsed.warnings?.[0] || 'No questions found')
    return update((db) => {
      const quiz = storeGenerated(db, user.profile.id, { ...body, title: body.title || 'Imported quiz' }, parsed.questions, false)
      return { quiz: presentQuiz(db, quiz, user.profile.id), warnings: parsed.warnings }
    })
  },

  exportQuiz(user, quizId) {
    const db = getDb()
    const quiz = db.quizzes.find((q) => q.id === quizId)
    if (!quiz || (quiz.ownerId !== user.profile.id && !quiz.isSample)) throw new HttpError(403, 'Export your own quiz or a sample')
    if (quiz.isSample || quiz.blind) {
      return {
        quiz: {
          title: quiz.title,
          subject: quiz.subject,
          topic: quiz.topic,
          questions: quizQuestions(db, quiz.id).map(({ prompt, type, options, difficulty, topic, timeLimit, code }) => ({
            prompt,
            type,
            options,
            difficulty,
            topic,
            timeLimit,
            code,
          })),
          note: quiz.blind ? 'Answers stay hidden for blind quizzes.' : 'Sample export omits answer keys.',
        },
      }
    }
    const full = presentQuiz(db, quiz, user.profile.id)
    return { quiz: full }
  },

  async extract(user, body) {
    const extracted = await extractUpload(body)
    const id = uid()
    update((db) => {
      db.extracts.push({ id, userId: user.profile.id, ...extracted, createdAt: Date.now() })
      db.extracts = db.extracts.filter((row) => row.createdAt > Date.now() - 2 * 60 * 60 * 1000).slice(-40)
    })
    return { extractId: id, text: extracted.text, imageCount: extracted.images.length }
  },

  async generate(user, body) {
    const db = getDb()
    let source = String(body.sourceText || '')
    let images = []
    if (body.extractId) {
      const found = db.extracts.find((row) => row.id === body.extractId && row.userId === user.profile.id)
      if (!found) throw new HttpError(404, 'Upload expired. Extract the file again.')
      source = `${source}\n${found.text || ''}`.trim()
      images = found.images || []
    }
    if (body.strictSource && !source && !images.length) throw new HttpError(400, 'Strict source mode needs uploaded notes or a file.')
    update((live) => assertRate(live, user.profile.id))
    let data
    try {
      data = await geminiJSON(generationPrompt(body, source), images)
    } catch (error) {
      throw new HttpError(error.status || 502, error.message, error.code)
    }
    const list = Array.isArray(data) ? data : data.questions || []
    const forced = body.difficulty && body.difficulty !== 'mixed' ? body.difficulty : null
    const validated = validateQuestionList(list, { forcedDifficulty: forced })
    if (!validated.questions.length) throw new HttpError(422, 'The model did not return any usable questions. Try a more specific prompt.')
    return update((live) => {
      const quiz = storeGenerated(live, user.profile.id, body, validated.questions, body.blind)
      return { quiz: presentQuiz(live, quiz, user.profile.id), warnings: validated.warnings }
    })
  },

  async parse(user, body) {
    let text = body.text || ''
    if (body.base64) {
      const extracted = await extractUpload(body)
      text = extracted.text || text
    }
    let parsed = parseQuizText(text)
    if (parsed.questions.length >= 1 || !process.env.GEMINI_API_KEY) {
      if (!parsed.questions.length) throw new HttpError(400, parsed.warnings?.[0] || 'No questions found')
      return update((db) => {
        const quiz = storeGenerated(db, user.profile.id, { title: body.title || 'Imported quiz', subject: body.subject, topic: body.topic, folder: body.folder }, parsed.questions, false)
        return { quiz: presentQuiz(db, quiz, user.profile.id), warnings: [...parsed.warnings, process.env.GEMINI_API_KEY ? '' : 'Parsed without Gemini. Add GEMINI_API_KEY for messy notes.'].filter(Boolean) }
      })
    }
    update((live) => assertRate(live, user.profile.id))
    const data = await geminiJSON(`Extract quiz questions from the user content into JSON {"questions":[...]} with question, type, options, correctAnswer, explanation, topic, difficulty, timeLimitSeconds.\nCONTENT:\n${text.slice(0, 28000)}`)
    parsed = validateQuestionList(Array.isArray(data) ? data : data.questions || [])
    if (!parsed.questions.length) throw new HttpError(422, 'Could not identify questions in that text')
    return update((db) => {
      const quiz = storeGenerated(db, user.profile.id, { title: body.title || 'Imported quiz' }, parsed.questions, false)
      return { quiz: presentQuiz(db, quiz, user.profile.id), warnings: parsed.warnings }
    })
  },

  async regenerate(user, body) {
    const db = getDb()
    const quiz = db.quizzes.find((q) => q.id === body.quizId && q.ownerId === user.profile.id && !q.isSample)
    if (!quiz) throw new HttpError(404, 'Quiz not found')
    const question = db.questions.find((q) => q.id === body.questionId && q.quizId === quiz.id)
    if (!question) throw new HttpError(404, 'Question not found')
    update((live) => assertRate(live, user.profile.id))
    const data = await geminiJSON(`Write ONE replacement interview question as JSON {"questions":[one object]}.
Do not repeat this prompt: ${question.prompt}
Subject ${quiz.subject}. Topic ${question.topic}. Type ${body.questionType || question.type}. Difficulty ${body.difficulty || question.difficulty}.
${body.instructions || ''}`)
    const validated = validateQuestionList(Array.isArray(data) ? data : data.questions || [])
    if (!validated.questions[0]) throw new HttpError(422, 'Regeneration failed')
    return update((live) => {
      const fresh = live.questions.find((q) => q.id === question.id)
      const next = validated.questions[0]
      fresh.type = next.type
      fresh.prompt = next.prompt
      fresh.code = next.code
      fresh.options = next.options
      fresh.difficulty = next.difficulty
      fresh.topic = next.topic
      fresh.timeLimit = next.timeLimit
      fresh.flagged = next.flagged
      fresh.flagReasons = next.flagReasons
      const key = live.answerKeys.find((k) => k.questionId === fresh.id) || { questionId: fresh.id }
      key.correct = next.correct
      key.explanation = next.explanation
      if (!live.answerKeys.includes(key)) live.answerKeys.push(key)
      const current = live.quizzes.find((q) => q.id === quiz.id)
      return { quiz: presentQuiz(live, current, user.profile.id), warnings: validated.warnings }
    })
  },

  createRoom(user, body) {
    return update((db) => {
      const quiz = db.quizzes.find((q) => q.id === body.quizId)
      if (!quiz) throw new HttpError(404, 'Pick a quiz first')
      if (!playable(db, quiz.id).length) throw new HttpError(400, 'This quiz has no questions with answer keys')
      const settings = { ...defaultSettings(body.mode || body.settings?.mode || 'classic'), ...(body.settings || {}), solo: false }
      settings.mode = body.mode || settings.mode
      const room = {
        id: uid(),
        code: roomCode(db),
        hostId: user.profile.id,
        quizId: quiz.id,
        status: 'lobby',
        settings,
        createdAt: Date.now(),
      }
      db.rooms.push(room)
      db.roomPlayers.push({ roomId: room.id, userId: user.profile.id, ready: false, connected: true, joinedAt: Date.now() })
      return { room: roomView(db, room) }
    })
  },

  joinRoom(user, body) {
    const code = String(body.code || '').trim()
    const result = update((db) => {
      const room = db.rooms.find((r) => r.code === code && r.status !== 'finished')
      if (!room) throw new HttpError(404, 'No open room uses that code')
      const existing = db.roomPlayers.find((p) => p.roomId === room.id && p.userId === user.profile.id)
      if (existing) {
        existing.connected = true
        return { room: roomView(db, room) }
      }
      if (room.status !== 'lobby') throw new HttpError(400, 'This match already started')
      const count = db.roomPlayers.filter((p) => p.roomId === room.id).length
      if (count >= 10) throw new HttpError(400, 'This room is full (10 players)')
      db.roomPlayers.push({ roomId: room.id, userId: user.profile.id, ready: false, connected: true, joinedAt: Date.now() })
      return { room: roomView(db, room) }
    })
    broadcastRooms()
    return result
  },

  getRoom(user, code) {
    const db = getDb()
    const room = db.rooms.find((r) => r.code === code || r.id === code)
    if (!room) throw new HttpError(404, 'Room not found')
    requireMember(db, room, user.profile.id)
    return { room: roomView(db, room) }
  },

  setReady(user, roomId, ready) {
    const result = update((db) => {
      const room = db.rooms.find((r) => r.id === roomId)
      if (!room || room.status !== 'lobby') throw new HttpError(400, 'The lobby is closed')
      const member = requireMember(db, room, user.profile.id)
      member.ready = Boolean(ready)
      return { room: roomView(db, room) }
    })
    broadcastRooms()
    return result
  },

  updateRoom(user, roomId, settings) {
    const result = update((db) => {
      const room = db.rooms.find((r) => r.id === roomId)
      if (!room || room.status !== 'lobby') throw new HttpError(400, 'Settings lock when the match starts')
      if (room.hostId !== user.profile.id) throw new HttpError(403, 'Only the host can change settings')
      room.settings = { ...room.settings, ...settings, scoring: { ...room.settings.scoring, ...(settings.scoring || {}) } }
      return { room: roomView(db, room) }
    })
    broadcastRooms()
    return result
  },

  startRoom(user, roomId) {
    let endsAt = 0
    let matchId = null
    const result = update((db) => {
      const room = db.rooms.find((r) => r.id === roomId)
      if (!room) throw new HttpError(404, 'Room not found')
      if (room.hostId !== user.profile.id) throw new HttpError(403, 'Only the host can start')
      if (room.status !== 'lobby') throw new HttpError(400, 'Already started')
      const members = db.roomPlayers.filter((p) => p.roomId === room.id)
      if (members.length < 2) throw new HttpError(400, 'Need at least 2 players')
      if (members.some((p) => !p.ready)) throw new HttpError(400, 'Every player must be ready')
      const questions = playable(db, room.quizId)
      const players = members.map((member) => {
        const profile = db.profiles.find((p) => p.id === member.userId)
        return {
          userId: profile.id,
          username: profile.username,
          avatar: profile.avatar,
          coins: profile.coins,
          xp: profile.xp,
          matchesPlayed: profile.matchesPlayed,
          wins: profile.wins,
        }
      })
      const quiz = db.quizzes.find((q) => q.id === room.quizId)
      const state = createMatchState({
        id: uid(),
        roomId: room.id,
        quizTitle: quiz?.title,
        players,
        questions,
        settings: room.settings,
        now: Date.now(),
      })
      db.matches.push({ id: state.id, roomId: room.id, state, rewardsApplied: false, createdAt: Date.now() })
      room.status = 'live'
      room.matchId = state.id
      matchId = state.id
      endsAt = state.phaseEndsAt
      return { matchId: state.id, match: viewMatch(state, user.profile.id, Date.now()) }
    })
    schedule(matchId, endsAt)
    broadcastMatch(matchId)
    broadcastRooms()
    return result
  },

  leaveRoom(user, roomId) {
    const result = update((db) => {
      const room = db.rooms.find((r) => r.id === roomId)
      if (!room) return { ok: true }
      db.roomPlayers = db.roomPlayers.filter((p) => !(p.roomId === room.id && p.userId === user.profile.id))
      if (room.status === 'lobby' && room.hostId === user.profile.id) {
        const next = db.roomPlayers.find((p) => p.roomId === room.id)
        if (next) room.hostId = next.userId
        else room.status = 'finished'
      }
      return { ok: true, room: room.status === 'finished' ? null : roomView(db, room) }
    })
    broadcastRooms()
    return result
  },

  solo(user, body) {
    let matchId = null
    let endsAt = 0
    const result = update((db) => {
      const quiz = db.quizzes.find((q) => q.id === body.quizId)
      if (!quiz) throw new HttpError(404, 'Quiz not found')
      const questions = playable(db, quiz.id)
      if (!questions.length) throw new HttpError(400, 'This quiz has no playable questions')
      const profile = db.profiles.find((p) => p.id === user.profile.id)
      const settings = { ...defaultSettings('solo'), ...(body.settings || {}), solo: true, mode: 'solo' }
      const room = {
        id: uid(),
        code: roomCode(db),
        hostId: profile.id,
        quizId: quiz.id,
        status: 'live',
        settings,
        createdAt: Date.now(),
      }
      db.rooms.push(room)
      db.roomPlayers.push({ roomId: room.id, userId: profile.id, ready: true, connected: true, joinedAt: Date.now() })
      const state = createMatchState({
        id: uid(),
        roomId: room.id,
        quizTitle: quiz.title,
        players: [{ userId: profile.id, username: profile.username, avatar: profile.avatar, coins: profile.coins, xp: profile.xp, matchesPlayed: profile.matchesPlayed, wins: profile.wins }],
        questions,
        settings,
        now: Date.now(),
      })
      db.matches.push({ id: state.id, roomId: room.id, state, rewardsApplied: false, createdAt: Date.now() })
      room.matchId = state.id
      matchId = state.id
      endsAt = state.phaseEndsAt
      return { matchId, match: viewMatch(state, profile.id, Date.now()) }
    })
    schedule(matchId, endsAt)
    return result
  },

  getMatch(user, matchId, review) {
    const db = getDb()
    const match = db.matches.find((m) => m.id === matchId)
    if (!match) throw new HttpError(404, 'Match not found')
    if (!match.state.players.some((p) => p.userId === user.profile.id)) throw new HttpError(403, 'You are not in this match')
    return { match: viewMatch(match.state, user.profile.id, Date.now(), { review }), rematch: match.rematch || null }
  },

  answer(user, matchId, body) {
    mutateMatch(matchId, user.profile.id, (state) => submitAnswer(state, user.profile.id, body.selected, Date.now()))
    return api.getMatch(user, matchId)
  },

  wager(user, matchId, body) {
    mutateMatch(matchId, user.profile.id, (state) => submitWager(state, user.profile.id, body.amount, Date.now()))
    return api.getMatch(user, matchId)
  },

  async powerup(user, matchId, body) {
    let needsHint = false
    mutateMatch(matchId, user.profile.id, (state) => {
      const result = usePowerup(state, user.profile.id, body.kind, Date.now())
      needsHint = Boolean(result.needsHint)
      return result
    })
    if (needsHint) {
      const db = getDb()
      const match = db.matches.find((m) => m.id === matchId)
      const context = hintContext(match.state, user.profile.id)
      let text = fallbackHint(context || {})
      if (process.env.GEMINI_API_KEY && context) {
        try {
          update((live) => assertRate(live, user.profile.id))
          const data = await geminiJSON(`Give a short hint for this question. Do not reveal the answer, the correct option text, or the final result.\nQuestion: ${context.prompt}\n${context.code || ''}\nOptions: ${(context.options || []).map((o) => o.text).join(' | ')}\nReturn JSON {"hint":"..."}`)
          text = data.hint || data.questions?.[0]?.hint || text
        } catch {
          text = fallbackHint(context || {})
        }
      }
      try {
        mutateMatch(matchId, user.profile.id, (state) => setHint(state, user.profile.id, text))
      } catch (error) {
        mutateMatch(matchId, user.profile.id, (state) => cancelHint(state, user.profile.id))
        throw error
      }
    }
    return api.getMatch(user, matchId)
  },

  tick(user, matchId) {
    tickMatch(matchId)
    return api.getMatch(user, matchId)
  },

  advance(user, matchId) {
    const db = getDb()
    const room = db.rooms.find((r) => r.matchId === matchId)
    if (room && room.hostId !== user.profile.id) throw new HttpError(403, 'Only the host can skip ahead')
    mutateMatch(matchId, user.profile.id, (state) => advance(state, Date.now()))
    return api.getMatch(user, matchId)
  },

  rematch(user, matchId) {
    const result = update((db) => {
      const match = db.matches.find((m) => m.id === matchId)
      if (!match || match.state.status !== 'finished') throw new HttpError(400, 'Finish the match before a rematch')
      if (!match.state.players.some((p) => p.userId === user.profile.id)) throw new HttpError(403, 'You are not in this match')
      const previous = db.rooms.find((r) => r.id === match.roomId)
      const room = {
        id: uid(),
        code: roomCode(db),
        hostId: previous?.hostId || user.profile.id,
        quizId: previous?.quizId,
        status: 'lobby',
        settings: previous?.settings || defaultSettings('classic'),
        createdAt: Date.now(),
      }
      if (!db.profiles.some((p) => p.id === room.hostId)) room.hostId = user.profile.id
      db.rooms.push(room)
      for (const player of match.state.players) {
        db.roomPlayers.push({
          roomId: room.id,
          userId: player.userId,
          ready: false,
          connected: [...sockets].some((s) => s.userId === player.userId),
          joinedAt: Date.now(),
        })
      }
      match.rematch = { code: room.code, roomId: room.id }
      return { room: roomView(db, room) }
    })
    broadcastRooms()
    broadcastMatch(matchId)
    return result
  },

  mistakesQuiz(user, matchId) {
    return update((db) => {
      const match = db.matches.find((m) => m.id === matchId)
      if (!match) throw new HttpError(404, 'Match not found')
      const me = match.state.players.find((p) => p.userId === user.profile.id)
      if (!me) throw new HttpError(403, 'You are not in this match')
      const missed = new Set()
      for (const round of match.state.rounds) {
        const missedBySomeone = round.accepted?.some((answer) => !answer.unanswered && !answer.correct)
        if (missedBySomeone) missed.add(round.questionId)
      }
      const source = db.questions.filter((q) => missed.has(q.id))
      if (!source.length) throw new HttpError(400, 'No missed questions to practice')
      const quiz = {
        id: uid(),
        ownerId: user.profile.id,
        title: `Redo: ${match.state.quizTitle}`.slice(0, 80),
        subject: 'Review',
        topic: 'Weak spots',
        subtopic: '',
        folder: 'Review',
        isSample: false,
        isPublic: false,
        blind: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      db.quizzes.push(quiz)
      source.forEach((question, order) => {
        const id = uid()
        const key = db.answerKeys.find((k) => k.questionId === question.id)
        db.questions.push({ ...question, id, quizId: quiz.id, order })
        if (key) db.answerKeys.push({ questionId: id, correct: key.correct, explanation: key.explanation })
      })
      return { quiz: presentQuiz(db, quiz, user.profile.id) }
    })
  },

  async weakTopicsBattle(user, matchId) {
    const db = getDb()
    const match = db.matches.find((m) => m.id === matchId)
    if (!match || match.state.status !== 'finished') throw new HttpError(400, 'Finish the match first')
    if (!match.state.players.some((p) => p.userId === user.profile.id)) throw new HttpError(403, 'You are not in this match')

    const weakTopics = new Set()
    const missedIds = new Set()
    const missedPrompts = []
    for (const player of match.state.players) {
      for (const [topic, stat] of Object.entries(player.topicStats || {})) {
        if (stat.total > 0 && stat.correct / stat.total < 0.7) weakTopics.add(topic)
      }
    }
    for (const round of match.state.rounds) {
      if (round.phase === 'wager') continue
      if (round.accepted?.some((a) => !a.correct)) {
        missedIds.add(round.questionId)
        missedPrompts.push(round.prompt.slice(0, 100))
      }
    }
    const topicList = [...weakTopics]
    let aiGenerated = false
    let generatedQuestions = null
    if (process.env.GEMINI_API_KEY && (topicList.length || missedPrompts.length)) {
      try {
        update((live) => assertRate(live, user.profile.id))
        const data = await geminiJSON(
          generationPrompt(
            {
              count: Math.min(10, Math.max(5, missedPrompts.length + 3)),
              difficulty: 'mixed',
              subject: topicList[0] || match.state.quizTitle || 'Technical Interviews',
              topic: topicList.join(', ') || 'Weak topics',
              prompt: `Target these weak topics and mistakes made in a previous match: ${missedPrompts.slice(0, 6).join(' | ')}. Write fresh, distinct questions that test the underlying concepts.`,
            },
            '',
          ),
        )
        const validated = validateQuestionList(Array.isArray(data) ? data : data.questions || [])
        if (validated.questions.length >= 3) {
          generatedQuestions = validated.questions
          aiGenerated = true
        }
      } catch {
        generatedQuestions = null
      }
    }

    const result = update((live) => {
      let quiz
      if (generatedQuestions) {
        quiz = storeGenerated(
          live,
          user.profile.id,
          {
            title: `Weak Topics: ${topicList[0] || match.state.quizTitle}`.slice(0, 80),
            subject: topicList[0] || 'Review',
            topic: topicList.join(', ').slice(0, 40) || 'Weak spots',
            folder: 'Review',
          },
          generatedQuestions,
          true,
        )
      } else {
        const source = live.questions.filter((q) => missedIds.has(q.id))
        if (!source.length) {
          throw new HttpError(400, 'Nobody missed any questions in this match!')
        }
        quiz = {
          id: uid(),
          ownerId: user.profile.id,
          title: `Weak Topics: ${match.state.quizTitle}`.slice(0, 80),
          subject: topicList[0] || 'Review',
          topic: 'Weak spots',
          subtopic: '',
          folder: 'Review',
          isSample: false,
          isPublic: false,
          blind: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }
        live.quizzes.push(quiz)
        source.forEach((question, order) => {
          const id = uid()
          const key = live.answerKeys.find((k) => k.questionId === question.id)
          live.questions.push({ ...question, id, quizId: quiz.id, order })
          if (key) live.answerKeys.push({ questionId: id, correct: key.correct, explanation: key.explanation })
        })
      }

      const previous = live.rooms.find((r) => r.id === match.roomId)
      const room = {
        id: uid(),
        code: roomCode(live),
        hostId: user.profile.id,
        quizId: quiz.id,
        status: 'lobby',
        settings: { ...(previous?.settings || defaultSettings('classic')), solo: false },
        createdAt: Date.now(),
      }
      live.rooms.push(room)
      for (const player of match.state.players) {
        if (!live.profiles.some((p) => p.id === player.userId)) continue
        live.roomPlayers.push({
          roomId: room.id,
          userId: player.userId,
          ready: false,
          connected: [...sockets].some((s) => s.userId === player.userId),
          joinedAt: Date.now(),
        })
      }
      const liveMatch = live.matches.find((m) => m.id === matchId)
      if (liveMatch) liveMatch.rematch = { code: room.code, roomId: room.id, weakTopics: true }
      return { room: roomView(live, room), quizId: quiz.id, aiGenerated }
    })
    broadcastRooms()
    broadcastMatch(matchId)
    return result
  },

  bookmark(user, body) {
    return update((db) => {
      const exists = db.bookmarks.find((b) => b.userId === user.profile.id && b.questionId === body.questionId)
      if (body.remove) db.bookmarks = db.bookmarks.filter((b) => !(b.userId === user.profile.id && b.questionId === body.questionId))
      else if (!exists) db.bookmarks.push({ userId: user.profile.id, questionId: body.questionId, createdAt: Date.now() })
      return { ok: true }
    })
  },

  bookmarks(user) {
    const db = getDb()
    const rows = db.bookmarks.filter((b) => b.userId === user.profile.id)
    return {
      questions: rows
        .map((b) => db.questions.find((q) => q.id === b.questionId))
        .filter(Boolean)
        .map((q) => ({ id: q.id, prompt: q.prompt, topic: q.topic, difficulty: q.difficulty })),
    }
  },

  reuseBookmarks(user) {
    return update((db) => {
      const ids = db.bookmarks.filter((b) => b.userId === user.profile.id).map((b) => b.questionId)
      const source = db.questions.filter((q) => ids.includes(q.id))
      if (!source.length) throw new HttpError(400, 'Bookmark a question from review first')
      const quiz = {
        id: uid(),
        ownerId: user.profile.id,
        title: 'Bookmarked questions',
        subject: 'Review',
        topic: 'Bookmarks',
        subtopic: '',
        folder: 'Review',
        isSample: false,
        isPublic: false,
        blind: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      db.quizzes.push(quiz)
      source.forEach((question, order) => {
        const id = uid()
        const key = db.answerKeys.find((k) => k.questionId === question.id)
        db.questions.push({ ...question, id, quizId: quiz.id, order })
        if (key) db.answerKeys.push({ questionId: id, correct: key.correct, explanation: key.explanation })
      })
      return { quiz: presentQuiz(db, quiz, user.profile.id) }
    })
  },

  leaderboard(user, period) {
    const db = getDb()
    const start = periodStart(period)
    const scores = new Map()
    if (period === 'friends' || period === 'all' || !period) {
      for (const profile of db.profiles) {
        if (profile.id === 'system') continue
        scores.set(profile.id, profile.xp)
      }
    } else {
      for (const event of db.xpEvents) {
        if (event.ts < start) continue
        scores.set(event.userId, (scores.get(event.userId) || 0) + event.amount)
      }
    }
    let ids = [...scores.keys()]
    if (period === 'friends') {
      const friends = new Set([user.profile.id])
      for (const row of db.friendships) {
        if (row.status !== 'accepted') continue
        if (row.userId === user.profile.id) friends.add(row.friendId)
        if (row.friendId === user.profile.id) friends.add(row.userId)
      }
      ids = ids.filter((id) => friends.has(id))
    }
    const rows = ids
      .map((id) => {
        const profile = db.profiles.find((p) => p.id === id)
        if (!profile) return null
        return { ...publicProfile(profile), boardXp: scores.get(id) || 0 }
      })
      .filter(Boolean)
      .sort((a, b) => b.boardXp - a.boardXp)
      .slice(0, 50)
      .map((row, index) => ({ ...row, rank: index + 1 }))
    return { rows }
  },

  history(user) {
    const db = getDb()
    return {
      matches: db.results
        .filter((r) => r.userId === user.profile.id)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 50),
    }
  },

  analytics(user) {
    const db = getDb()
    const mine = db.results.filter((r) => r.userId === user.profile.id).sort((a, b) => a.createdAt - b.createdAt)
    const topics = {}
    for (const row of mine) {
      for (const [topic, stat] of Object.entries(row.topicStats || {})) {
        if (!topics[topic]) topics[topic] = { topic, correct: 0, total: 0 }
        topics[topic].correct += stat.correct
        topics[topic].total += stat.total
      }
    }
    return {
      series: mine.map((row) => ({
        t: row.createdAt,
        score: row.score,
        accuracy: Math.round((row.accuracy || 0) * 100),
        title: row.quizTitle,
      })),
      topics: Object.values(topics).map((topic) => ({
        ...topic,
        accuracy: topic.total ? Math.round((topic.correct / topic.total) * 100) : 0,
      })),
    }
  },

  async analyze(user, matchId) {
    const db = getDb()
    const match = db.matches.find((m) => m.id === matchId)
    if (!match || match.state.status !== 'finished') throw new HttpError(400, 'Finish the match before analysis')
    const me = match.state.players.find((p) => p.userId === user.profile.id)
    if (!me) throw new HttpError(403, 'You are not in this match')
    const topics = Object.entries(me.topicStats || {}).map(([topic, stat]) => ({
      topic,
      correct: stat.correct,
      total: stat.total,
      accuracy: stat.total ? Math.round((stat.correct / stat.total) * 100) : 0,
    }))
    const strong = topics.filter((t) => t.accuracy >= 70).map((t) => t.topic)
    const weak = topics.filter((t) => t.accuracy < 60).map((t) => t.topic)
    const mistakes = [
      ...new Set(
        match.state.rounds
          .filter((round) => round.closed && round.phase !== 'wager')
          .filter((round) => {
            const answer = round.accepted?.find((row) => row.userId === user.profile.id)
            return answer && !answer.correct && !answer.unanswered
          })
          .map((round) => round.prompt.slice(0, 90)),
      ),
    ].slice(0, 6)
    let feedback = weak.length
      ? `Revise ${weak.join(', ')}. You were steadier on ${strong.join(', ') || 'the questions you slowed down for'}.`
      : 'No weak topic stood out in this match. Raise the difficulty or switch subjects.'
    let nextQuiz = weak[0] ? `${weak[0]} repair set` : 'Mixed interview drill'
    if (process.env.GEMINI_API_KEY) {
      try {
        update((live) => assertRate(live, user.profile.id))
        const data = await geminiJSON(
          `You are a concise interview coach. Return JSON {"feedback":"...","nextQuiz":"..."}.
Use only these facts. Accuracy ${Math.round((me.accuracy || 0) * 100)}%. Strong topics: ${strong.join(', ') || 'none'}. Weak topics: ${weak.join(', ') || 'none'}. Missed prompts: ${mistakes.join(' | ') || 'none'}.`,
        )
        if (data.feedback) feedback = String(data.feedback).slice(0, 600)
        if (data.nextQuiz) nextQuiz = String(data.nextQuiz).slice(0, 80)
      } catch {
        /* Keep the rule-based note when Gemini is rate limited or down. */
      }
    }
    return { strong, weak, mistakes, feedback, nextQuiz, topics }
  },

  h2h(user, username) {
    const db = getDb()
    const other = db.profiles.find((p) => p.username.toLowerCase() === String(username || '').toLowerCase())
    if (!other) throw new HttpError(404, 'Player not found')
    const rows = db.results.filter((r) => r.userId === user.profile.id && r.playerIds?.includes(other.id))
    const wins = rows.filter((r) => !r.draw && r.winnerId === user.profile.id).length
    const losses = rows.filter((r) => !r.draw && r.winnerId === other.id).length
    const draws = rows.filter((r) => r.draw).length
    return { opponent: publicProfile(other), wins, losses, draws, matches: rows.length }
  },

  friends(user) {
    const db = getDb()
    const rows = db.friendships.filter((f) => f.userId === user.profile.id || f.friendId === user.profile.id)
    return {
      friends: rows.map((row) => {
        const otherId = row.userId === user.profile.id ? row.friendId : row.userId
        const profile = db.profiles.find((p) => p.id === otherId)
        return { ...row, profile: publicProfile(profile), incoming: row.friendId === user.profile.id && row.status === 'pending' }
      }),
    }
  },

  addFriend(user, body) {
    return update((db) => {
      const other = db.profiles.find((p) => p.username.toLowerCase() === String(body.username || '').toLowerCase())
      if (!other || other.id === user.profile.id) throw new HttpError(404, 'Player not found')
      const existing = db.friendships.find(
        (f) =>
          (f.userId === user.profile.id && f.friendId === other.id) ||
          (f.userId === other.id && f.friendId === user.profile.id),
      )
      if (existing) return { ok: true }
      db.friendships.push({ id: uid(), userId: user.profile.id, friendId: other.id, status: 'pending', createdAt: Date.now() })
      return { ok: true }
    })
  },

  acceptFriend(user, id) {
    return update((db) => {
      const row = db.friendships.find((f) => f.id === id && f.friendId === user.profile.id)
      if (!row) throw new HttpError(404, 'Request not found')
      row.status = 'accepted'
      return { ok: true }
    })
  },
}

function roomCode(db) {
  for (let i = 0; i < 40; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000))
    if (!db.rooms.some((r) => r.code === code && r.status !== 'finished')) return code
  }
  throw new HttpError(500, 'Could not allocate a room code')
}

function periodStart(period) {
  const now = new Date()
  if (period === 'daily') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (period === 'weekly') {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const day = date.getDay() || 7
    date.setDate(date.getDate() - day + 1)
    return date.getTime()
  }
  if (period === 'monthly') return new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  return 0
}

export function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => {
      chunks.push(chunk)
      if (chunks.reduce((sum, part) => sum + part.length, 0) > 12 * 1024 * 1024) {
        reject(new HttpError(413, 'Upload is too large'))
        req.destroy()
      }
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new HttpError(400, 'Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}
