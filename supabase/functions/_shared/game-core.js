import { scoreAnswer } from './scoring.js'
import { fallbackHint } from './validate.js'

const POWERUP_IDS = ['double', 'shield', 'fifty', 'time', 'hint']

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function shuffle(list) {
  const arr = [...list]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function fail(state, error) {
  return { state, error, changed: false }
}

function ok(state, extra = {}) {
  return { state, error: null, changed: true, ...extra }
}

export function defaultSettings(mode = 'classic') {
  const base = {
    mode,
    solo: mode === 'solo',
    timePerQuestion: 20,
    questionCount: 0,
    shuffleQuestions: true,
    shuffleOptions: true,
    showExplanations: true,
    revealDelay: 5,
    negativeMarking: true,
    speedBonus: true,
    streakBonus: true,
    fastestBonus: true,
    powerUps: false,
    lives: 3,
    tieBreak: 'sudden',
    autoAdvance: true,
    respectQuestionTimers: true,
    scoring: { correct: 100, perSecond: 5, incorrect: -25, streakEvery: 3, streakBonus: 50, fastest: 20 },
  }
  if (mode === 'rapid') {
    base.timePerQuestion = 12
    base.respectQuestionTimers = false
  }
  if (mode === 'survival') {
    base.negativeMarking = false
    base.lives = 3
  }
  if (mode === 'code' || mode === 'bug') base.timePerQuestion = 25
  if (mode === 'auction') base.powerUps = false
  if (mode === 'solo') {
    base.solo = true
    base.timePerQuestion = 25
    base.showExplanations = true
  }
  return base
}

function mergeSettings(input, mode) {
  const base = defaultSettings(mode || input?.mode || 'classic')
  const scoring = { ...base.scoring, ...(input?.scoring || {}) }
  return {
    ...base,
    ...(input || {}),
    mode: mode || input?.mode || base.mode,
    scoring,
  }
}

function limitFor(question, settings) {
  if (settings.mode === 'rapid') {
    return Math.max(10, Math.min(15, Number(settings.timePerQuestion) || 12))
  }
  if (settings.respectQuestionTimers && question.timeLimit) return question.timeLimit
  return Number(settings.timePerQuestion) || 20
}

function materialize(question, settings) {
  let options = (question.options || []).map((o) => ({ id: String(o.id), text: String(o.text) }))
  if (settings.shuffleOptions && options.length > 1) options = shuffle(options)
  return {
    questionId: question.id,
    type: question.type,
    prompt: question.prompt,
    code: question.code || null,
    image: question.image || null,
    topic: question.topic || 'General',
    difficulty: question.difficulty || 'medium',
    options,
    correct: question.correct,
    acceptable: question.type === 'fill' && Array.isArray(question.correct) ? question.correct : [],
    explanation: question.explanation || '',
    timeLimitSec: limitFor(question, settings),
  }
}

function isCorrect(round, selected) {
  if (round.type === 'fill') {
    const value = String(selected ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
    return (round.acceptable || []).some((a) => String(a).trim().toLowerCase().replace(/\s+/g, ' ') === value)
  }
  if (round.type === 'multi') {
    const got = [...(Array.isArray(selected) ? selected : [])].map(String).sort().join('|')
    const want = [...(Array.isArray(round.correct) ? round.correct : [])].map(String).sort().join('|')
    return got.length > 0 && got === want
  }
  return selected != null && String(selected) === String(round.correct)
}

function current(state) {
  return state.rounds[state.rounds.length - 1] || null
}

function alivePlayers(state) {
  if (state.settings.mode !== 'survival') return state.players
  return state.players.filter((p) => p.lives > 0)
}

function openRound(state, bankItem, now, phase) {
  for (const player of state.players) {
    player.fiftyEliminated = []
    player.hint = null
    player.hintPending = false
  }
  const timeLimitMs = phase === 'wager' ? 10000 : bankItem.timeLimitSec * 1000
  const round = {
    ...bankItem,
    phase,
    startedAt: now,
    endsAt: now + timeLimitMs,
    timeLimitMs,
    accepted: [],
    wagers: {},
    closed: false,
  }
  state.rounds.push(round)
  state.phase = phase
  state.phaseEndsAt = round.endsAt
  return round
}

function startCurrent(state, now) {
  const item = state.questionBank[state.index]
  if (state.settings.mode === 'auction') {
    openRound(state, item, now, 'wager')
  } else {
    openRound(state, item, now, 'question')
  }
}

export function createMatchState({ id, roomId, quizTitle, players, questions, settings, now }) {
  const cfg = mergeSettings(settings, settings?.mode)
  let pool = questions.map((q) => materialize(q, cfg))
  let warning = null
  if (cfg.mode === 'code') {
    const filtered = pool.filter((q) => q.type === 'code_output')
    if (filtered.length) pool = filtered
    else warning = 'This quiz has no output-prediction questions, so the full quiz was used.'
  }
  if (cfg.mode === 'bug') {
    const filtered = pool.filter((q) => q.type === 'debug')
    if (filtered.length) pool = filtered
    else warning = 'This quiz has no debugging questions, so the full quiz was used.'
  }
  if (cfg.shuffleQuestions) pool = shuffle(pool)
  const spare = cfg.tieBreak === 'sudden' && pool.length > 1 ? pool.pop() : null
  const count = Number(cfg.questionCount) || 0
  if (count > 0 && pool.length > count) pool = pool.slice(0, count)
  if (!pool.length) {
    throw Object.assign(new Error('This quiz has no playable questions.'), { status: 400 })
  }

  const state = {
    id,
    roomId,
    quizTitle: quizTitle || 'Quiz',
    status: 'live',
    phase: 'question',
    phaseEndsAt: now,
    index: 0,
    settings: cfg,
    warning,
    questionBank: pool,
    spare,
    suddenUsed: false,
    rounds: [],
    players: players.map((p) => ({
      userId: p.userId,
      username: p.username,
      avatar: p.avatar || 'violet',
      score: 0,
      streak: 0,
      longestStreak: 0,
      lives: cfg.mode === 'survival' ? Number(cfg.lives) || 3 : null,
      correct: 0,
      wrong: 0,
      unanswered: 0,
      timeSum: 0,
      timeCount: 0,
      fastestMs: null,
      coins: p.coins ?? 0,
      coinsStart: p.coins ?? 0,
      xp: p.xp ?? 0,
      matchesPlayed: p.matchesPlayed ?? 0,
      wins: p.wins ?? 0,
      powerupsUsed: [],
      armDouble: false,
      armShield: false,
      fiftyEliminated: [],
      hint: null,
      connected: true,
      xpEarned: 0,
      place: null,
      topicStats: {},
      achievementsNew: [],
    })),
    draw: false,
    winnerId: null,
    xpApplied: false,
    finishedAt: null,
    createdAt: now,
  }
  startCurrent(state, now)
  return state
}

function normalizeSelected(round, selected) {
  if (round.type === 'fill') return String(selected ?? '').trim()
  if (round.type === 'multi') {
    const list = Array.isArray(selected) ? selected : selected == null ? [] : [selected]
    return list.map((item) => {
      const text = String(item)
      const byId = round.options.find((o) => o.id === text)
      if (byId) return byId.id
      const byText = round.options.find((o) => o.text === text)
      return byText ? byText.id : text
    })
  }
  const text = selected == null ? null : String(selected)
  if (text == null) return null
  const byId = round.options.find((o) => o.id === text)
  if (byId) return byId.id
  const byText = round.options.find((o) => o.text === text)
  return byText ? byText.id : text
}

export function submitAnswer(input, userId, selected, now) {
  const state = clone(input)
  if (state.phase === 'finished') return fail(state, 'Match is over')
  if (state.phase !== 'question') return fail(state, 'Not accepting answers right now')
  const player = state.players.find((p) => p.userId === userId)
  if (!player) return fail(state, 'You are not in this match')
  if (player.lives != null && player.lives <= 0) return fail(state, 'You are out of lives')
  const round = current(state)
  if (!round || round.closed) return fail(state, 'This question is closed')
  if (now > round.endsAt + 750) return fail(state, 'Time is up')
  if (round.accepted.some((a) => a.userId === userId)) return fail(state, 'You already answered')
  round.accepted.push({
    userId,
    selected: normalizeSelected(round, selected),
    submittedAt: now,
  })
  const needed = alivePlayers(state)
  const allIn = needed.every((p) => round.accepted.some((a) => a.userId === p.userId))
  if (allIn) closeQuestion(state, now)
  return ok(state)
}

export function submitWager(input, userId, amount, now) {
  const state = clone(input)
  if (state.settings.mode !== 'auction' || state.phase !== 'wager') return fail(state, 'Wagers are closed')
  const player = state.players.find((p) => p.userId === userId)
  if (!player) return fail(state, 'You are not in this match')
  const round = current(state)
  if (now > round.endsAt + 750) return fail(state, 'Wager window closed')
  const wager = [0, 25, 50, 100].includes(Number(amount)) ? Number(amount) : NaN
  if (!Number.isFinite(wager)) return fail(state, 'Wager must be 0, 25, 50, or 100')
  if (wager > player.coins) return fail(state, 'Not enough coins')
  round.wagers[userId] = wager
  const allIn = alivePlayers(state).every((p) => round.wagers[p.userId] != null)
  if (allIn) openQuestionAfterWager(state, now)
  return ok(state)
}

function openQuestionAfterWager(state, now) {
  const round = current(state)
  for (const player of alivePlayers(state)) {
    if (round.wagers[player.userId] == null) {
      round.wagers[player.userId] = Math.min(25, player.coins)
    }
  }
  round.closed = true
  const item = state.questionBank[state.index]
  openRound(state, item, now, 'question')
  const questionRound = current(state)
  questionRound.wagers = round.wagers
}

export function usePowerup(input, userId, kind, now) {
  const state = clone(input)
  if (!state.settings.powerUps) return fail(state, 'Power-ups are disabled for this match')
  if (!POWERUP_IDS.includes(kind)) return fail(state, 'Unknown power-up')
  if (state.phase !== 'question') return fail(state, 'Power-ups can only be used during a question')
  const player = state.players.find((p) => p.userId === userId)
  if (!player) return fail(state, 'You are not in this match')
  if (player.powerupsUsed.includes(kind)) return fail(state, 'You already used that power-up')
  const round = current(state)
  if (!round || now > round.endsAt + 750) return fail(state, 'Time is up')
  if (round.accepted.some((a) => a.userId === userId)) return fail(state, 'You already answered')

  if (kind === 'hint') {
    if (player.hintPending) return fail(state, 'Hint is already on the way')
    player.hintPending = true
    return { state, error: null, changed: true, needsHint: true }
  }
  if (kind === 'double') player.armDouble = true
  if (kind === 'shield') player.armShield = true
  if (kind === 'time') {
    round.endsAt += 10000
    state.phaseEndsAt = round.endsAt
  }
  if (kind === 'fifty') {
    const correctIds = new Set(
      Array.isArray(round.correct) ? round.correct.map(String) : [String(round.correct)],
    )
    const wrong = shuffle(round.options.filter((o) => !correctIds.has(String(o.id))))
    const eliminateCount = Math.max(0, wrong.length - 1)
    if (eliminateCount < 1) return fail(state, '50/50 needs more wrong options')
    player.fiftyEliminated = wrong.slice(0, eliminateCount).map((o) => o.id)
  }
  player.powerupsUsed.push(kind)
  return ok(state)
}

export function setHint(input, userId, text) {
  const state = clone(input)
  const player = state.players.find((p) => p.userId === userId)
  if (!player) return fail(state, 'You are not in this match')
  if (player.powerupsUsed.includes('hint')) return fail(state, 'You already used that power-up')
  player.hint = text || fallbackHint(current(state) || {})
  player.hintPending = false
  player.powerupsUsed.push('hint')
  return ok(state)
}

export function cancelHint(input, userId) {
  const state = clone(input)
  const player = state.players.find((p) => p.userId === userId)
  if (!player) return fail(state, 'You are not in this match')
  player.hintPending = false
  return ok(state)
}

export function hintContext(state, userId) {
  const round = current(state)
  const player = state.players.find((p) => p.userId === userId)
  if (!round || !player) return null
  return {
    topic: round.topic,
    prompt: round.prompt,
    code: round.code,
    options: round.options,
    explanation: round.explanation,
    correct: round.correct,
  }
}

function bumpTopic(player, topic, correct) {
  const key = topic || 'General'
  if (!player.topicStats[key]) player.topicStats[key] = { correct: 0, total: 0 }
  player.topicStats[key].total += 1
  if (correct) player.topicStats[key].correct += 1
}

function closeQuestion(state, now) {
  const round = current(state)
  if (!round || round.closed || round.phase === 'wager') return
  const participants = alivePlayers(state)
  for (const player of participants) {
    if (!round.accepted.some((a) => a.userId === player.userId)) {
      round.accepted.push({ userId: player.userId, selected: null, submittedAt: null, unanswered: true })
    }
  }

  const graded = []
  for (const answer of round.accepted) {
    if (answer.unanswered) {
      answer.correct = false
      answer.points = 0
      answer.timeMs = null
      answer.breakdown = { base: 0, speed: 0, fastest: 0, streak: 0, reason: 'unanswered' }
      continue
    }
    answer.correct = isCorrect(round, answer.selected)
    answer.timeMs = Math.max(0, answer.submittedAt - round.startedAt)
    graded.push(answer)
  }
  const correctTimes = graded.filter((a) => a.correct).map((a) => a.timeMs)
  const fastestTime = correctTimes.length ? Math.min(...correctTimes) : null

  for (const answer of round.accepted) {
    const player = state.players.find((p) => p.userId === answer.userId)
    if (!player) continue
    if (answer.unanswered) {
      player.unanswered += 1
      player.streak = 0
      continue
    }
    const scored = scoreAnswer({
      correct: answer.correct,
      timeMs: answer.timeMs,
      timeLimitMs: round.timeLimitSec * 1000,
      settings: state.settings,
      streakBefore: player.streak,
      isFastest: answer.correct && answer.timeMs === fastestTime,
      armDouble: player.armDouble,
      armShield: player.armShield,
    })
    let points = scored.points
    if (state.settings.mode === 'auction') {
      const wager = round.wagers?.[player.userId] || 0
      if (answer.correct) {
        points += wager
        player.coins += wager
      } else {
        points -= wager
        player.coins = Math.max(0, player.coins - wager)
      }
      scored.breakdown.wager = answer.correct ? wager : -wager
    }
    answer.points = points
    answer.breakdown = scored.breakdown
    player.score += points
    player.streak = scored.streak
    player.longestStreak = Math.max(player.longestStreak, player.streak)
    if (answer.correct) player.correct += 1
    else player.wrong += 1
    if (answer.correct && (player.fastestMs == null || answer.timeMs < player.fastestMs)) player.fastestMs = answer.timeMs
    player.timeSum += answer.timeMs
    player.timeCount += 1
    bumpTopic(player, round.topic, answer.correct)
    if (!answer.correct && state.settings.mode === 'survival') player.lives = Math.max(0, player.lives - 1)
    player.armDouble = false
    player.armShield = false
  }

  round.closed = true
  state.phase = 'reveal'
  state.phaseEndsAt = now + Math.max(1, Number(state.settings.revealDelay) || 5) * 1000
}

function ranked(state) {
  return [...state.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (b.correct !== a.correct) return b.correct - a.correct
    const at = a.timeCount ? a.timeSum / a.timeCount : Number.POSITIVE_INFINITY
    const bt = b.timeCount ? b.timeSum / b.timeCount : Number.POSITIVE_INFINITY
    if (at !== bt) return at - bt
    return a.username.localeCompare(b.username)
  })
}

function finish(state, now) {
  if (state.xpApplied) return
  const order = ranked(state)
  const top = order[0]?.score ?? 0
  const winners = order.filter((p) => p.score === top)
  state.draw = winners.length !== 1
  state.winnerId = state.draw ? null : winners[0].userId
  let place = 1
  order.forEach((player, index) => {
    if (index > 0 && player.score !== order[index - 1].score) place = index + 1
    const target = state.players.find((p) => p.userId === player.userId)
    const attempted = target.correct + target.wrong + target.unanswered
    const xp = Math.max(
      0,
      20 +
        Math.round(Math.max(0, target.score) / 25) +
        target.correct * 2 +
        (!state.draw && target.userId === state.winnerId ? 40 : 0),
    )
    const doubled = target.powerupsUsed.includes('double')
    target.xpEarned = doubled ? xp * 2 : xp
    target.place = place
    target.accuracy = attempted ? target.correct / attempted : 0
    target.avgTimeMs = target.timeCount ? Math.round(target.timeSum / target.timeCount) : null
    const fresh = []
    if (!state.draw && target.userId === state.winnerId && target.wins === 0) fresh.push('first-win')
    if (target.longestStreak >= 5) fresh.push('hot-streak')
    if (target.matchesPlayed + 1 >= 10) fresh.push('veteran')
    if (attempted >= 5 && target.accuracy === 1) fresh.push('perfect')
    if (target.xp < 500 && target.xp + target.xpEarned >= 500) fresh.push('scholar')
    target.achievementsNew = fresh
  })
  state.phase = 'finished'
  state.status = 'finished'
  state.finishedAt = now
  state.phaseEndsAt = now
  state.xpApplied = true
}

function goNext(state, now) {
  if (state.settings.mode === 'survival' && alivePlayers(state).length <= 1) {
    finish(state, now)
    return
  }
  if (state.index + 1 < state.questionBank.length) {
    state.index += 1
    startCurrent(state, now)
    return
  }
  const order = ranked(state)
  const tied = order.length > 1 && order[0].score === order[1].score
  if (tied && state.settings.tieBreak === 'sudden' && state.spare && !state.suddenUsed) {
    state.suddenUsed = true
    state.questionBank.push(state.spare)
    state.spare = null
    state.index += 1
    startCurrent(state, now)
    return
  }
  if (tied && state.settings.tieBreak === 'draw') {
    finish(state, now)
    return
  }
  finish(state, now)
}

export function tick(input, now) {
  const state = clone(input)
  if (state.phase === 'finished') return { state, error: null, changed: false }
  if (now < state.phaseEndsAt) return { state, error: null, changed: false }
  if (state.phase === 'wager') {
    openQuestionAfterWager(state, now)
    return ok(state)
  }
  if (state.phase === 'question') {
    closeQuestion(state, now)
    return ok(state)
  }
  if (state.phase === 'reveal') {
    if (state.settings.autoAdvance === false) return { state, error: null, changed: false }
    goNext(state, now)
    return ok(state)
  }
  return { state, error: null, changed: false }
}

export function advance(input, now) {
  const state = clone(input)
  if (state.phase === 'finished') return fail(state, 'Match is over')
  if (state.phase === 'question' || state.phase === 'wager') return fail(state, 'Wait until the question is revealed')
  if (state.phase === 'reveal') {
    goNext(state, now)
    return ok(state)
  }
  return fail(state, 'Nothing to advance')
}

export function setConnected(input, userId, connected) {
  const state = clone(input)
  const player = state.players.find((p) => p.userId === userId)
  if (!player) return fail(state, 'Player not found')
  player.connected = connected
  return ok(state)
}

function publicRound(round, reveal) {
  if (!round) return null
  const base = {
    questionId: round.questionId,
    type: round.type,
    prompt: round.prompt,
    code: round.code,
    image: round.image,
    topic: round.topic,
    difficulty: round.difficulty,
    options: round.options,
    timeLimitMs: round.phase === 'wager' ? 10000 : round.timeLimitSec * 1000,
    timeLimitSec: round.timeLimitSec,
  }
  if (!reveal) return base
  return {
    ...base,
    correct: round.correct,
    acceptable: round.acceptable,
    explanation: round.explanation,
    answers: round.accepted.map((a) => ({
      userId: a.userId,
      selected: a.selected,
      correct: Boolean(a.correct),
      points: a.points || 0,
      timeMs: a.timeMs ?? null,
      unanswered: Boolean(a.unanswered),
      breakdown: a.breakdown || null,
    })),
  }
}

export function viewMatch(input, userId, now, { review = false } = {}) {
  const state = input
  const me = state.players.find((p) => p.userId === userId)
  const reveal = state.phase === 'reveal' || state.phase === 'finished'
  const showExplanation = review || state.phase === 'finished' || state.settings.showExplanations !== false
  const round = current(state)
  const order = ranked(state)
  const players = order.map((p) => {
    const submitted = Boolean(round && !round.closed && round.accepted.some((a) => a.userId === p.userId))
    const mine = round?.accepted.find((a) => a.userId === p.userId)
    const row = {
      userId: p.userId,
      username: p.username,
      avatar: p.avatar,
      score: p.score,
      streak: p.streak,
      longestStreak: p.longestStreak,
      lives: p.lives,
      connected: p.connected !== false,
      correct: p.correct,
      wrong: p.wrong,
      unanswered: p.unanswered,
      submitted,
      powerupsLeft: POWERUP_IDS.length - p.powerupsUsed.length,
      place: p.place,
      xpEarned: state.phase === 'finished' ? p.xpEarned : null,
      accuracy: state.phase === 'finished' ? p.accuracy : null,
      avgTimeMs: state.phase === 'finished' ? p.avgTimeMs : null,
      fastestMs: state.phase === 'finished' ? p.fastestMs : null,
    }
    if (reveal && mine) {
      row.selected = mine.selected
      row.roundPoints = mine.points || 0
      row.roundCorrect = Boolean(mine.correct)
    }
    return row
  })

  let question = null
  if (round && state.phase !== 'finished') {
    question = publicRound(round, false)
    if (me?.fiftyEliminated?.length) {
      question = {
        ...question,
        options: question.options.filter((o) => !me.fiftyEliminated.includes(o.id)),
      }
    }
  }

  let revealBlock = null
  if (reveal && round) {
    const full = publicRound(round, true)
    revealBlock = {
      ...full,
      explanation: showExplanation ? full.explanation : null,
    }
  }

  const history = state.rounds
    .filter((item) => item.closed && item.phase !== 'wager')
    .map((item) => {
      const full = publicRound(item, true)
      return { ...full, explanation: showExplanation ? full.explanation : null }
    })

  return {
    id: state.id,
    roomId: state.roomId,
    quizTitle: state.quizTitle,
    status: state.status,
    phase: state.phase,
    phaseEndsAt: state.phaseEndsAt,
    serverNow: now,
    index: state.index,
    total: state.questionBank.length,
    warning: state.warning,
    sudden: Boolean(state.suddenUsed && state.index === state.questionBank.length - 1 && state.phase !== 'finished'),
    settings: {
      mode: state.settings.mode,
      showExplanations: state.settings.showExplanations,
      powerUps: state.settings.powerUps,
      negativeMarking: state.settings.negativeMarking,
      revealDelay: state.settings.revealDelay,
      tieBreak: state.settings.tieBreak,
      lives: state.settings.lives,
    },
    players,
    question,
    reveal: revealBlock,
    history: state.phase === 'finished' || review ? history : history.slice(0, -1),
    me: me
      ? {
          powerupsUsed: me.powerupsUsed,
          hint: me.hint,
          submitted: Boolean(round && round.accepted.some((a) => a.userId === userId)),
          wager: round?.wagers?.[userId] ?? null,
          coins: me.coins,
          selected: round?.accepted.find((a) => a.userId === userId)?.selected ?? null,
        }
      : null,
    results: state.phase === 'finished'
      ? {
          draw: state.draw,
          winnerId: state.winnerId,
          finishedAt: state.finishedAt,
          players: state.players.map((p) => ({
            userId: p.userId,
            username: p.username,
            avatar: p.avatar,
            score: p.score,
            place: p.place,
            correct: p.correct,
            wrong: p.wrong,
            unanswered: p.unanswered,
            accuracy: p.accuracy,
            avgTimeMs: p.avgTimeMs,
            longestStreak: p.longestStreak,
            fastestMs: p.fastestMs,
            xpEarned: p.xpEarned,
            topicStats: p.topicStats,
            achievementsNew: p.achievementsNew,
            coins: p.coins,
          })),
        }
      : null,
  }
}

export { POWERUP_IDS, fallbackHint }
