const TYPE_MAP = {
  mcq: 'mcq',
  'multiple-choice': 'mcq',
  multiple_choice: 'mcq',
  single: 'mcq',
  multi: 'multi',
  'multiple-select': 'multi',
  multiple_select: 'multi',
  select: 'multi',
  tf: 'tf',
  'true-false': 'tf',
  true_false: 'tf',
  boolean: 'tf',
  fill: 'fill',
  'fill-in-the-blank': 'fill',
  fill_blank: 'fill',
  blank: 'fill',
  code_output: 'code_output',
  code: 'code_output',
  output: 'code_output',
  debug: 'debug',
  debugging: 'debug',
  bug: 'debug',
  sql: 'sql',
  scenario: 'scenario',
  aptitude: 'aptitude',
}

const CHOICE_TYPES = new Set(['mcq', 'multi', 'tf', 'code_output', 'debug', 'sql', 'scenario', 'aptitude'])

function letterId(i) {
  return i < 26 ? String.fromCharCode(97 + i) : `o${i}`
}

function asText(value) {
  if (value == null) return ''
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'object' && value.text) return String(value.text).trim()
  return String(value).trim()
}

function norm(s) {
  return asText(s).toLowerCase().replace(/\s+/g, ' ')
}

function mapType(value) {
  const key = norm(value || 'mcq').replace(/\s+/g, '_')
  return TYPE_MAP[key] || TYPE_MAP[key.replace(/_/g, '-')] || 'mcq'
}

function mapDifficulty(value) {
  const d = norm(value)
  if (d.startsWith('e')) return 'easy'
  if (d.startsWith('h')) return 'hard'
  if (d.startsWith('m')) return 'medium'
  return 'medium'
}

function optionList(raw) {
  if (!raw) return []
  const list = Array.isArray(raw) ? raw : String(raw).split(/\s*\|\s*/)
  return list
    .map(asText)
    .filter(Boolean)
    .slice(0, 8)
    .map((text, i) => ({ id: letterId(i), text }))
}

function resolveCorrect(type, options, raw) {
  if (type === 'fill') {
    const values = Array.isArray(raw) ? raw : String(raw ?? '').split(/\s*\|\s*/)
    return values.map(asText).filter(Boolean)
  }
  if (type === 'tf') {
    if (raw === true || norm(raw) === 'true' || norm(raw) === 't') return 'true'
    if (raw === false || norm(raw) === 'false' || norm(raw) === 'f') return 'false'
    const hit = options.find((o) => norm(o.text) === norm(raw) || o.id === norm(raw))
    return hit ? hit.id : null
  }
  if (type === 'multi') {
    let parts = raw
    if (typeof raw === 'string') parts = raw.split(/[,&+/]| and /i)
    if (!Array.isArray(parts)) parts = [raw]
    const ids = parts
      .map((part) => matchOption(options, part))
      .filter(Boolean)
    return [...new Set(ids)]
  }
  return matchOption(options, raw)
}

function matchOption(options, raw) {
  if (raw == null || raw === '') return null
  if (typeof raw === 'number' && options[raw]) return options[raw].id
  const text = asText(raw)
  if (/^\d+$/.test(text)) {
    const idx = Number(text)
    if (options[idx]) return options[idx].id
    if (idx >= 1 && options[idx - 1]) return options[idx - 1].id
  }
  if (/^[a-h]$/i.test(text) && options.length <= 8) {
    const idx = text.toLowerCase().charCodeAt(0) - 97
    if (options[idx]) return options[idx].id
  }
  const byId = options.find((o) => o.id === text)
  if (byId) return byId.id
  const byText = options.find((o) => norm(o.text) === norm(text))
  return byText ? byText.id : null
}

export function normalizeQuestion(raw, index = 0) {
  const issues = []
  const type = mapType(raw.type || raw.questionType || raw.kind)
  const prompt = asText(raw.prompt || raw.question || raw.text)
  const code = asText(raw.code || raw.snippet || raw.codeSnippet) || null
  let options = optionList(raw.options || raw.choices || raw.answers)
  if (type === 'tf' && options.length < 2) {
    options = [
      { id: 'true', text: 'True' },
      { id: 'false', text: 'False' },
    ]
  }
  if (type === 'fill') options = []

  const correct = resolveCorrect(
    type,
    options,
    raw.correct ?? raw.correctAnswer ?? raw.answer ?? raw.answersKey,
  )

  if (prompt.length < 8) issues.push('Question text is too short')
  if (CHOICE_TYPES.has(type)) {
    if (options.length < 2) issues.push('Needs at least two options')
    const texts = new Set()
    for (const option of options) {
      const key = norm(option.text)
      if (texts.has(key)) issues.push('Duplicate options')
      texts.add(key)
      if (!option.text) issues.push('Empty option')
    }
  }
  if (type === 'multi') {
    if (!Array.isArray(correct) || correct.length < 1) issues.push('Missing correct answers')
  } else if (type === 'fill') {
    if (!Array.isArray(correct) || correct.length < 1) issues.push('Missing acceptable answers')
  } else if (!correct) {
    issues.push('Missing or unmatched correct answer')
  }
  if (!asText(raw.explanation || raw.explain || raw.reason)) issues.push('Missing explanation')

  const confidence = Number(raw.confidence)
  const uncertain = raw.uncertain === true || raw.flagged === true || (Number.isFinite(confidence) && confidence < 0.7)
  if (uncertain) issues.push('Model marked this question as uncertain')

  const time = Number(raw.timeLimit ?? raw.time ?? raw.suggestedTime ?? raw.timeLimitSeconds)
  return {
    question: {
      id: asText(raw.id) || null,
      type,
      prompt,
      code,
      image: asText(raw.image) || null,
      options,
      difficulty: mapDifficulty(raw.difficulty),
      topic: asText(raw.topic || raw.subject) || 'General',
      timeLimit: Number.isFinite(time) && time >= 5 && time <= 180 ? Math.round(time) : 20,
      explanation: asText(raw.explanation || raw.explain || raw.reason),
      correct,
      flagged: issues.length > 0,
      flagReasons: issues,
      order: index,
    },
  }
}

export function validateQuestionList(list, { forcedDifficulty } = {}) {
  const questions = []
  const seen = new Set()
  for (const raw of list || []) {
    const { question } = normalizeQuestion(raw, questions.length)
    if (forcedDifficulty && forcedDifficulty !== 'mixed') question.difficulty = mapDifficulty(forcedDifficulty)
    const key = norm(question.prompt)
    if (key && seen.has(key)) {
      question.flagged = true
      question.flagReasons = [...question.flagReasons, 'Duplicate question']
    }
    if (key) seen.add(key)
    if (question.prompt) questions.push(question)
  }
  return {
    questions: questions.slice(0, 100),
    warnings: questions.flatMap((q, i) => q.flagReasons.map((reason) => `Q${i + 1}: ${reason}`)),
  }
}

function splitCsvLine(line) {
  const cells = []
  let current = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted && ch === '"' && line[i + 1] === '"') {
      current += '"'
      i++
    } else if (ch === '"') quoted = !quoted
    else if (ch === ',' && !quoted) {
      cells.push(current.trim())
      current = ''
    } else current += ch
  }
  cells.push(current.trim())
  return cells
}

function fromCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return null
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, ''))
  if (!headers.some((h) => h.includes('question') || h === 'prompt')) return null
  const rows = []
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line)
    const row = {}
    headers.forEach((h, i) => {
      row[h] = cells[i] || ''
    })
    const options = ['optiona', 'optionb', 'optionc', 'optiond', 'optione', 'option1', 'option2', 'option3', 'option4']
      .map((key) => row[key])
      .filter(Boolean)
    const inline = row.options || row.choices
    rows.push({
      question: row.question || row.prompt,
      type: row.type || row.questiontype,
      options: options.length ? options : inline,
      correctAnswer: row.answer || row.correct || row.correctanswer,
      explanation: row.explanation,
      topic: row.topic,
      difficulty: row.difficulty,
      code: row.code,
      timeLimit: row.time || row.timelimit,
    })
  }
  return rows
}

function fromBlocks(text) {
  const chunks = text.split(/\n\s*\n/).map((c) => c.trim()).filter(Boolean)
  const questions = []
  for (const chunk of chunks) {
    const lines = chunk.split(/\n/).map((l) => l.trim()).filter(Boolean)
    let prompt = ''
    const options = []
    let answer = ''
    let explanation = ''
    let code = []
    let inCode = false
    for (const line of lines) {
      if (/^```/.test(line)) {
        inCode = !inCode
        continue
      }
      if (inCode) {
        code.push(line)
        continue
      }
      const opt = line.match(/^(?:[-*]\s*)?([A-Ha-h])[).:\-]\s+(.+)/)
      if (opt) {
        options.push(opt[2])
        continue
      }
      const ans = line.match(/^(?:correct\s*)?answer\s*[:\-]\s*(.+)/i)
      if (ans) {
        answer = ans[1]
        continue
      }
      const exp = line.match(/^explanation\s*[:\-]\s*(.+)/i)
      if (exp) {
        explanation = exp[1]
        continue
      }
      if (!prompt) prompt = line.replace(/^(?:q(?:uestion)?\s*)?\d+[).:\-]\s*/i, '')
      else if (!options.length) prompt += ' ' + line
      else explanation = explanation ? `${explanation} ${line}` : line
    }
    if (prompt && (options.length || answer)) {
      questions.push({
        question: prompt,
        options,
        correctAnswer: answer,
        explanation,
        code: code.join('\n'),
      })
    }
  }
  return questions
}

export function parseQuizText(text) {
  const trimmed = String(text || '').trim()
  if (!trimmed) return { questions: [], warnings: ['Nothing to import'] }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const data = JSON.parse(trimmed)
      const list = Array.isArray(data) ? data : data.questions || data.quiz || []
      return validateQuestionList(list)
    } catch {
      /* fall through */
    }
  }
  const csv = fromCsv(trimmed)
  if (csv) return validateQuestionList(csv)
  const blocks = fromBlocks(trimmed)
  if (blocks.length) return validateQuestionList(blocks)
  return { questions: [], warnings: ['Could not find questions. Use JSON, CSV, or "1. question / A) option / Answer:" blocks.'] }
}

export function fallbackHint(round) {
  const correctTexts = new Set()
  const correctIds = new Set(
    Array.isArray(round.correct) ? round.correct.map(String) : round.correct != null ? [String(round.correct)] : [],
  )
  for (const option of round.options || []) {
    if (correctIds.has(String(option.id))) correctTexts.add(norm(option.text))
  }
  for (const answer of round.acceptable || []) correctTexts.add(norm(answer))
  let sentence = String(round.explanation || '').split(/(?<=\.)\s/)[0] || ''
  for (const banned of correctTexts) {
    if (banned && norm(sentence).includes(banned)) sentence = ''
  }
  if (sentence.trim().length >= 24) return `Hint: ${sentence.trim()}`
  return `Hint: Stay inside ${round.topic || 'this topic'} and eliminate choices that contradict the question statement.`
}
