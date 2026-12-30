import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Shuffle,
  Swords,
  Trash2,
} from 'lucide-react'
import { api } from '../lib/api'
import { fileToDataUrl, QUESTION_TYPES } from '../lib/format'
import { Badge, Button, CodeBlock, difficultyTone, Field, inputClass, Notice, Spinner, Toggle } from '../components/ui'

function blankQuestion(defaultTopic = 'General') {
  return {
    id: undefined,
    type: 'mcq',
    prompt: '',
    code: '',
    image: '',
    options: [
      { id: 'a', text: '' },
      { id: 'b', text: '' },
      { id: 'c', text: '' },
      { id: 'd', text: '' },
    ],
    correct: 'a',
    explanation: '',
    difficulty: 'medium',
    topic: defaultTopic,
    timeLimit: 20,
    flagged: false,
    flagReasons: [],
  }
}

export default function QuizEditorPage() {
  const { id } = useParams()
  const isNew = !id
  const navigate = useNavigate()
  const location = useLocation()
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [regenId, setRegenId] = useState(null)
  const [hideAnswers, setHideAnswers] = useState(false)
  const [onlyFlagged, setOnlyFlagged] = useState(false)
  const [error, setError] = useState('')
  const [savedMsg, setSavedMsg] = useState('')
  const [warnings, setWarnings] = useState(location.state?.warnings || [])
  const [quiz, setQuiz] = useState({
    title: '',
    subject: 'General',
    topic: 'General',
    subtopic: '',
    folder: 'My quizzes',
    isPublic: false,
    blind: false,
    isSample: false,
    ownerId: null,
    questions: [blankQuestion('General')],
  })

  const canEdit = isNew || (quiz.ownerId && !quiz.isSample && !quiz.blind && quiz.questions.every((q) => q.correct !== undefined))

  useEffect(() => {
    if (isNew) return
    setLoading(true)
    api
      .quiz(id)
      .then((res) => {
        const qz = res.quiz
        setQuiz({
          ...qz,
          questions: (qz.questions || []).map((q) => ({
            ...q,
            code: q.code || '',
            image: q.image || '',
            options: q.options || [],
          })),
        })
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [id, isNew])

  function setMeta(key, val) {
    setQuiz((cur) => ({ ...cur, [key]: val }))
  }

  function updateQ(idx, patch) {
    setQuiz((cur) => {
      const next = [...cur.questions]
      next[idx] = { ...next[idx], ...patch }
      return { ...cur, questions: next }
    })
  }

  function changeType(idx, type) {
    const q = quiz.questions[idx]
    if (type === 'tf') {
      updateQ(idx, {
        type,
        options: [
          { id: 'true', text: 'True' },
          { id: 'false', text: 'False' },
        ],
        correct: 'true',
      })
    } else if (type === 'fill') {
      updateQ(idx, {
        type,
        options: [],
        correct: Array.isArray(q.correct) ? q.correct : q.correct ? [String(q.correct)] : [],
      })
    } else if (type === 'multi') {
      const options = q.options?.length >= 2 ? q.options : blankQuestion().options
      updateQ(idx, {
        type,
        options,
        correct: Array.isArray(q.correct) ? q.correct : options[0] ? [options[0].id] : [],
      })
    } else {
      const options = q.options?.length >= 2 ? q.options : blankQuestion().options
      updateQ(idx, {
        type,
        options,
        correct: Array.isArray(q.correct) ? q.correct[0] || options[0]?.id || 'a' : q.correct || options[0]?.id || 'a',
      })
    }
  }

  function updateOption(qIdx, oIdx, text) {
    const q = quiz.questions[qIdx]
    const options = [...q.options]
    options[oIdx] = { ...options[oIdx], text }
    updateQ(qIdx, { options })
  }

  function addOption(qIdx) {
    const q = quiz.questions[qIdx]
    if (q.options.length >= 8) return
    const idLetter = String.fromCharCode(97 + q.options.length)
    updateQ(qIdx, { options: [...q.options, { id: idLetter, text: '' }] })
  }

  function removeOption(qIdx, oIdx) {
    const q = quiz.questions[qIdx]
    if (q.options.length <= 2) return
    const removed = q.options[oIdx]
    const options = q.options.filter((_, i) => i !== oIdx)
    let correct = q.correct
    if (Array.isArray(correct)) correct = correct.filter((c) => c !== removed.id)
    else if (correct === removed.id) correct = options[0]?.id || 'a'
    updateQ(qIdx, { options, correct })
  }

  function moveQ(idx, dir) {
    setQuiz((cur) => {
      const next = [...cur.questions]
      const target = idx + dir
      if (target < 0 || target >= next.length) return cur
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return { ...cur, questions: next }
    })
  }

  function shuffleQuestions() {
    setQuiz((cur) => {
      const next = [...cur.questions]
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[next[i], next[j]] = [next[j], next[i]]
      }
      return { ...cur, questions: next }
    })
  }

  async function uploadImage(qIdx, event) {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const dataUrl = await fileToDataUrl(file)
      updateQ(qIdx, { image: dataUrl })
    } catch (err) {
      setError(err.message)
    }
  }

  function serializeQuestions() {
    return quiz.questions.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      code: q.code || null,
      image: q.image || null,
      options: q.type === 'fill' ? [] : q.options.map((o) => o.text),
      correctAnswer: q.type === 'fill' ? (Array.isArray(q.correct) ? q.correct : String(q.correct || '').split(',').map((s) => s.trim()).filter(Boolean)) : q.correct,
      explanation: q.explanation || '',
      difficulty: q.difficulty || 'medium',
      topic: q.topic || quiz.topic || 'General',
      timeLimit: Number(q.timeLimit) || 20,
    }))
  }

  async function save(andBattle = false) {
    setSaving(true)
    setError('')
    setSavedMsg('')
    try {
      const payload = {
        title: quiz.title.trim() || 'Untitled quiz',
        subject: quiz.subject.trim() || 'General',
        topic: quiz.topic.trim() || 'General',
        subtopic: quiz.subtopic || '',
        folder: quiz.folder.trim() || 'My quizzes',
        isPublic: Boolean(quiz.isPublic),
        blind: Boolean(quiz.blind),
        questions: serializeQuestions(),
      }
      const res = isNew ? await api.createQuiz(payload) : await api.saveQuiz(id, payload)
      setQuiz({
        ...res.quiz,
        questions: res.quiz.questions.map((q) => ({ ...q, code: q.code || '', image: q.image || '' })),
      })
      setSavedMsg('Saved!')
      setTimeout(() => setSavedMsg(''), 2000)
      if (andBattle) {
        navigate(`/battle?quiz=${res.quiz.id}`)
      } else if (isNew) {
        navigate(`/quiz/${res.quiz.id}`, { replace: true })
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function regenerateOne(question) {
    if (!id || !question.id) return
    setRegenId(question.id)
    setError('')
    try {
      const res = await api.regenerate({ quizId: id, questionId: question.id })
      setQuiz({
        ...res.quiz,
        questions: res.quiz.questions.map((q) => ({ ...q, code: q.code || '', image: q.image || '' })),
      })
      setWarnings(res.warnings || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setRegenId(null)
    }
  }

  async function exportJson() {
    if (!id) return
    try {
      const exported = await api.exportQuiz(id)
      const blob = new Blob([JSON.stringify(exported.quiz, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${(exported.quiz.title || 'quiz').replace(/[^a-z0-9-_]+/gi, '-')}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.message)
    }
  }

  const flaggedCount = useMemo(() => quiz.questions.filter((q) => q.flagged).length, [quiz.questions])
  const visibleIndices = useMemo(
    () => quiz.questions.map((q, i) => (onlyFlagged && !q.flagged ? null : i)).filter((i) => i != null),
    [quiz.questions, onlyFlagged],
  )

  if (loading) return <Spinner label="Loading quiz…" />

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{isNew ? 'Create Quiz Manually' : quiz.title || 'Quiz Editor'}</h1>
          <p className="text-sm text-slate-400">
            {quiz.questions.length} question{quiz.questions.length === 1 ? '' : 's'}
            {flaggedCount > 0 && ` · ${flaggedCount} flagged for review`}
            {quiz.blind && ' · Blind mode (answers stay hidden)'}
            {quiz.isSample && ' · Sample quiz (duplicate to edit)'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setHideAnswers((v) => !v)}>
            {hideAnswers ? <Eye size={14} /> : <EyeOff size={14} />}
            {hideAnswers ? 'Show answers' : 'Hide answers'}
          </Button>
          {flaggedCount > 0 && (
            <Button size="sm" tone={onlyFlagged ? 'amber' : 'ghost'} onClick={() => setOnlyFlagged((v) => !v)}>
              <AlertTriangle size={14} /> Flagged ({flaggedCount})
            </Button>
          )}
          {!isNew && (
            <Button size="sm" onClick={exportJson}>
              <Download size={14} /> Export
            </Button>
          )}
          {!isNew && (
            <Button
              size="sm"
              tone="blue"
              onClick={() => api.solo({ quizId: id }).then((r) => navigate(`/match/${r.matchId}`)).catch((e) => setError(e.message))}
            >
              <Play size={14} /> Solo
            </Button>
          )}
          {canEdit && (
            <>
              <Button size="sm" onClick={shuffleQuestions}>
                <Shuffle size={14} /> Shuffle
              </Button>
              <Button size="sm" tone="emerald" onClick={() => save(false)} disabled={saving}>
                {saving ? <Loader2 size={14} className="animate-spin" /> : savedMsg ? <Check size={14} /> : <Save size={14} />}
                {savedMsg || 'Save'}
              </Button>
              <Button size="sm" tone="neon" onClick={() => save(true)} disabled={saving}>
                <Swords size={14} /> Save & Battle
              </Button>
            </>
          )}
          {!canEdit && !isNew && (
            <>
              <Button size="sm" tone="neon" onClick={() => navigate(`/battle?quiz=${id}`)}>
                <Swords size={14} /> Battle
              </Button>
              <Button
                size="sm"
                onClick={() => api.duplicateQuiz(id).then((r) => navigate(`/quiz/${r.quiz.id}`)).catch((e) => setError(e.message))}
              >
                Duplicate to Edit
              </Button>
            </>
          )}
        </div>
      </div>

      <Notice tone="rose">{error}</Notice>
      {warnings.length > 0 && <Notice tone="amber">{warnings.slice(0, 6).join(' · ')}</Notice>}

      {canEdit && (
        <div className="glass grid gap-3 rounded-3xl p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <Field label="Title">
              <input className={inputClass} value={quiz.title} onChange={(e) => setMeta('title', e.target.value)} placeholder="e.g. Python Lists & Closures" />
            </Field>
          </div>
          <Field label="Subject">
            <input className={inputClass} value={quiz.subject} onChange={(e) => setMeta('subject', e.target.value)} />
          </Field>
          <Field label="Folder">
            <input className={inputClass} value={quiz.folder} onChange={(e) => setMeta('folder', e.target.value)} />
          </Field>
          <Field label="Topic">
            <input className={inputClass} value={quiz.topic} onChange={(e) => setMeta('topic', e.target.value)} />
          </Field>
          <Field label="Subtopic">
            <input className={inputClass} value={quiz.subtopic || ''} onChange={(e) => setMeta('subtopic', e.target.value)} />
          </Field>
          <div className="sm:col-span-2 flex items-end">
            <Toggle
              checked={Boolean(quiz.isPublic)}
              onChange={(v) => setMeta('isPublic', v)}
              label="Shareable in library"
              description="Allow friends with the link to view and battle this quiz"
            />
          </div>
        </div>
      )}

      <div className="space-y-4">
        {visibleIndices.map((idx) => {
          const q = quiz.questions[idx]
          if (!canEdit) {
            return (
              <article key={q.id || idx} className="glass space-y-3 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="violet">Q{idx + 1}</Badge>
                    <Badge tone={difficultyTone(q.difficulty)}>{q.difficulty}</Badge>
                    <Badge>{q.topic}</Badge>
                    <Badge>{q.type}</Badge>
                  </div>
                  <span className="text-xs text-slate-400">{q.timeLimit || 20}s</span>
                </div>
                <p className="text-base font-medium text-white">{q.prompt}</p>
                {q.code && <CodeBlock code={q.code} />}
                {q.image && <img src={q.image} alt="Question visual" className="max-h-64 rounded-xl border border-white/10" />}
                {q.options?.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => (
                      <div key={opt.id} className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-slate-200">
                        <span className="mr-2 uppercase text-slate-500">{opt.id}.</span>
                        {opt.text}
                      </div>
                    ))}
                  </div>
                )}
                {quiz.blind && <p className="text-xs italic text-fuchsia-300">Answer key hidden because this is a blind quiz.</p>}
              </article>
            )
          }

          return (
            <article
              key={q.id || `new-${idx}`}
              className={`glass space-y-4 rounded-2xl p-5 ${q.flagged ? 'border-amber-400/45' : ''}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="violet">Q{idx + 1}</Badge>
                  <Badge tone={difficultyTone(q.difficulty)}>{q.difficulty}</Badge>
                  {q.flagged && (
                    <Badge tone="amber">
                      <AlertTriangle size={12} /> Needs review
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" onClick={() => moveQ(idx, -1)} disabled={idx === 0} title="Move up">
                    <ArrowUp size={13} />
                  </Button>
                  <Button size="sm" onClick={() => moveQ(idx, 1)} disabled={idx === quiz.questions.length - 1} title="Move down">
                    <ArrowDown size={13} />
                  </Button>
                  {!isNew && q.id && (
                    <Button size="sm" onClick={() => regenerateOne(q)} disabled={regenId === q.id} title="Regenerate with AI">
                      {regenId === q.id ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                      Regen
                    </Button>
                  )}
                  <Button
                    size="sm"
                    tone="danger"
                    onClick={() =>
                      setQuiz((cur) => ({
                        ...cur,
                        questions: cur.questions.filter((_, i) => i !== idx),
                      }))
                    }
                    title="Delete question"
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
              </div>

              {q.flagged && q.flagReasons?.length > 0 && (
                <Notice tone="amber">{q.flagReasons.join(' · ')}</Notice>
              )}

              <div className="grid gap-3 sm:grid-cols-4">
                <Field label="Type">
                  <select className={inputClass} value={q.type} onChange={(e) => changeType(idx, e.target.value)}>
                    {QUESTION_TYPES.map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Difficulty">
                  <select className={inputClass} value={q.difficulty} onChange={(e) => updateQ(idx, { difficulty: e.target.value })}>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </Field>
                <Field label="Topic">
                  <input className={inputClass} value={q.topic} onChange={(e) => updateQ(idx, { topic: e.target.value })} />
                </Field>
                <Field label="Timer (sec)">
                  <input
                    className={inputClass}
                    type="number"
                    min={5}
                    max={180}
                    value={q.timeLimit}
                    onChange={(e) => updateQ(idx, { timeLimit: e.target.value })}
                  />
                </Field>
              </div>

              <Field label="Question Prompt">
                <textarea
                  className={`${inputClass} min-h-20 resize-y`}
                  value={q.prompt}
                  onChange={(e) => updateQ(idx, { prompt: e.target.value })}
                  placeholder="Write the interview question…"
                />
              </Field>

              <div className="grid gap-3 lg:grid-cols-2">
                <Field label="Code Snippet (optional)">
                  <textarea
                    className={`${inputClass} mono min-h-24 resize-y text-xs`}
                    value={q.code || ''}
                    onChange={(e) => updateQ(idx, { code: e.target.value })}
                    placeholder="Paste Python, SQL, JS, or Java code…"
                  />
                </Field>
                <div className="space-y-2">
                  <span className="block text-sm font-medium text-slate-300">Question Image (optional)</span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs hover:bg-white/10">
                      <ImagePlus size={14} /> Upload image
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => uploadImage(idx, e)} />
                    </label>
                    {q.image && (
                      <Button size="sm" tone="danger" onClick={() => updateQ(idx, { image: '' })}>
                        Remove
                      </Button>
                    )}
                  </div>
                  {q.image && <img src={q.image} alt="Preview" className="max-h-28 rounded-xl border border-white/10" />}
                  {q.code && <CodeBlock code={q.code} className="max-h-32 text-xs" />}
                </div>
              </div>

              {q.type === 'fill' ? (
                <Field label="Acceptable answers (comma-separated)">
                  <input
                    className={inputClass}
                    type={hideAnswers ? 'password' : 'text'}
                    value={Array.isArray(q.correct) ? q.correct.join(', ') : q.correct || ''}
                    onChange={(e) =>
                      updateQ(idx, {
                        correct: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="60, 60 km/h"
                  />
                </Field>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-300">
                      Options {hideAnswers ? '(answers hidden)' : q.type === 'multi' ? '(check all correct)' : '(select correct)'}
                    </span>
                    {q.type !== 'tf' && q.options.length < 8 && (
                      <Button size="sm" type="button" onClick={() => addOption(idx)}>
                        <Plus size={13} /> Add option
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt, oIdx) => {
                      const selected = Array.isArray(q.correct)
                        ? q.correct.includes(opt.id)
                        : q.correct === opt.id
                      return (
                        <div
                          key={opt.id}
                          className={`flex items-center gap-2 rounded-xl border p-2 ${
                            !hideAnswers && selected
                              ? 'border-emerald-400/50 bg-emerald-500/10'
                              : 'border-white/10 bg-black/25'
                          }`}
                        >
                          {!hideAnswers && (
                            <input
                              type={q.type === 'multi' ? 'checkbox' : 'radio'}
                              name={`correct-${idx}`}
                              checked={selected}
                              onChange={() => {
                                if (q.type === 'multi') {
                                  const arr = Array.isArray(q.correct) ? [...q.correct] : []
                                  updateQ(idx, {
                                    correct: arr.includes(opt.id)
                                      ? arr.filter((c) => c !== opt.id)
                                      : [...arr, opt.id],
                                  })
                                } else {
                                  updateQ(idx, { correct: opt.id })
                                }
                              }}
                              className="h-4 w-4 accent-emerald-400"
                              title="Mark correct answer"
                            />
                          )}
                          <span className="w-5 text-center text-xs font-bold uppercase text-slate-400">
                            {opt.id.slice(0, 1)}
                          </span>
                          <input
                            className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-600"
                            value={opt.text}
                            readOnly={q.type === 'tf'}
                            onChange={(e) => updateOption(idx, oIdx, e.target.value)}
                            placeholder={`Option ${opt.id.toUpperCase()}`}
                          />
                          {q.type !== 'tf' && q.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() => removeOption(idx, oIdx)}
                              className="p-1 text-slate-500 hover:text-rose-300"
                              title="Remove option"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {!hideAnswers && (
                <Field label="Explanation">
                  <textarea
                    className={`${inputClass} min-h-16 resize-y`}
                    value={q.explanation || ''}
                    onChange={(e) => updateQ(idx, { explanation: e.target.value })}
                    placeholder="Explain why this answer is right so players learn after each round…"
                  />
                </Field>
              )}
            </article>
          )
        })}
      </div>

      {canEdit && (
        <div className="flex flex-wrap justify-between gap-3">
          <Button
            onClick={() =>
              setQuiz((cur) => ({
                ...cur,
                questions: [...cur.questions, blankQuestion(cur.topic || 'General')],
              }))
            }
          >
            <Plus size={16} /> Add Question
          </Button>
          <div className="flex gap-2">
            <Button tone="emerald" onClick={() => save(false)} disabled={saving}>
              <Save size={16} /> {saving ? 'Saving…' : 'Save Quiz'}
            </Button>
            <Button tone="neon" onClick={() => save(true)} disabled={saving}>
              <Swords size={16} /> Save & Battle
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
