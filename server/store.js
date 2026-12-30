import fs from 'fs'
import path from 'path'
import { ACHIEVEMENTS, SAMPLE_QUIZZES } from './seed.js'

const file = path.join(process.cwd(), '.data', 'db.json')
let cache = null

function empty() {
  return {
    schema: 1,
    users: [{ id: 'system', email: null, passwordHash: null, createdAt: 0 }],
    sessions: [],
    profiles: [
      {
        id: 'system',
        username: 'PrepWars',
        avatar: 'violet',
        xp: 0,
        streak: 0,
        lastPlayedDate: null,
        wins: 0,
        losses: 0,
        draws: 0,
        coins: 0,
        matchesPlayed: 0,
      },
    ],
    friendships: [],
    quizzes: [],
    questions: [],
    answerKeys: [],
    rooms: [],
    roomPlayers: [],
    matches: [],
    results: [],
    achievements: ACHIEVEMENTS,
    playerAchievements: [],
    bookmarks: [],
    xpEvents: [],
    aiUsage: [],
    extracts: [],
  }
}

function refreshSamples(db) {
  const sampleIds = new Set(db.quizzes.filter((q) => q.isSample).map((q) => q.id))
  db.quizzes = db.quizzes.filter((q) => !q.isSample)
  db.questions = db.questions.filter((q) => !sampleIds.has(q.quizId))
  db.answerKeys = db.answerKeys.filter((k) => db.questions.some((q) => q.id === k.questionId))
  SAMPLE_QUIZZES.forEach((sample, index) => {
    const quizId = `sample-${sample.subject.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
    db.quizzes.push({
      id: quizId,
      ownerId: 'system',
      title: sample.title,
      subject: sample.subject,
      topic: sample.topic,
      subtopic: '',
      folder: sample.folder || 'Samples',
      isSample: true,
      isPublic: true,
      blind: false,
      createdAt: index,
      updatedAt: index,
    })
    sample.questions.forEach((question, order) => {
      const questionId = `${quizId}__${question.id}`
      db.questions.push({
        id: questionId,
        quizId,
        order,
        type: question.type,
        prompt: question.prompt,
        code: question.code,
        image: null,
        options: question.options,
        difficulty: question.difficulty,
        topic: question.topic,
        timeLimit: question.timeLimit,
        flagged: false,
        flagReasons: [],
      })
      db.answerKeys.push({
        questionId,
        correct: question.correct,
        explanation: question.explanation,
      })
    })
  })
  db.achievements = ACHIEVEMENTS
}

export function getDb() {
  if (cache) return cache
  let db = empty()
  if (fs.existsSync(file)) {
    db = { ...empty(), ...JSON.parse(fs.readFileSync(file, 'utf8')) }
  }
  refreshSamples(db)
  cache = db
  save()
  return cache
}

export function save() {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const snapshot = JSON.stringify(cache)
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, snapshot)
  fs.renameSync(tmp, file)
}

export function update(mutator) {
  const db = getDb()
  const result = mutator(db)
  save()
  return result
}
