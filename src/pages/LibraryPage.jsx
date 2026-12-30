import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FolderOpen,
  Play,
  Plus,
  Search,
  Share2,
  Sparkles,
  Swords,
  Trash2,
  Upload,
} from 'lucide-react'
import { api } from '../lib/api'
import { MODES } from '../lib/format'
import { Badge, Button, Field, inputClass, Notice, Spinner, Toggle } from '../components/ui'

export default function LibraryPage() {
  const navigate = useNavigate()
  const [data, setData] = useState({ quizzes: [], folders: [] })
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [folder, setFolder] = useState('')
  const [error, setError] = useState('')
  const [copiedId, setCopiedId] = useState(null)

  async function load(search = q, selected = folder) {
    setError('')
    const params = new URLSearchParams()
    if (search) params.set('q', search)
    if (selected) params.set('folder', selected)
    const next = await api.quizzes(params.toString() ? `?${params}` : '')
    setData(next)
    setLoading(false)
  }

  useEffect(() => {
    load().catch((err) => {
      setError(err.message)
      setLoading(false)
    })
  }, [])

  async function download(id) {
    try {
      const exported = await api.exportQuiz(id)
      const blob = new Blob([JSON.stringify(exported.quiz, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${(exported.quiz.title || 'quiz').replace(/[^a-z0-9-_]+/gi, '-')}.json`
      link.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.message)
    }
  }

  async function shareQuiz(quiz) {
    try {
      if (quiz.mine && !quiz.isSample && !quiz.isPublic) {
        await api.saveQuiz(quiz.id, { isPublic: true })
        await load()
      }
      const url = `${window.location.origin}/quiz/${quiz.id}`
      await navigator.clipboard.writeText(url)
      setCopiedId(quiz.id)
      setTimeout(() => setCopiedId(null), 1800)
    } catch (err) {
      setError(err.message || 'Could not copy link')
    }
  }

  async function handleBookmarks() {
    try {
      const { quiz } = await api.reuseBookmarks()
      navigate(`/quiz/${quiz.id}`)
    } catch (err) {
      setError(err.message)
    }
  }

  const allFolders = [...new Set([...(data.folders || []), 'Samples', 'Review'])]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My Quiz Library</h1>
          <p className="text-sm text-slate-400">Sample interview packs plus every quiz you generate, import, or write.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate('/generate')}>
            <Sparkles size={15} className="text-fuchsia-300" /> AI Generate
          </Button>
          <Button onClick={() => navigate('/import')}>
            <Upload size={15} /> Import
          </Button>
          <Button tone="neon" onClick={() => navigate('/create')}>
            <Plus size={15} /> New quiz
          </Button>
        </div>
      </div>

      <div className="glass flex flex-col gap-2 rounded-2xl p-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute top-3.5 left-3 text-slate-500" />
          <input
            className={`${inputClass} pl-9`}
            placeholder="Search by title, subject, or topic…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
          />
        </div>
        <div className="relative sm:w-48">
          <FolderOpen size={15} className="pointer-events-none absolute top-3.5 left-3 text-slate-500" />
          <select
            className={`${inputClass} pl-9`}
            value={folder}
            onChange={(e) => {
              setFolder(e.target.value)
              load(q, e.target.value)
            }}
          >
            <option value="">All folders</option>
            {allFolders.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <Button onClick={() => load()}>Search</Button>
        <Button onClick={handleBookmarks}>
          <BookOpen size={15} /> Bookmarks
        </Button>
      </div>

      <Notice>{error}</Notice>

      {loading ? (
        <Spinner label="Loading quizzes…" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.quizzes.map((quiz) => (
            <article
              key={quiz.id}
              className="glass flex flex-col justify-between gap-4 rounded-2xl p-4 transition hover:border-violet-400/35"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    className="text-left text-base font-semibold text-white transition hover:text-sky-300"
                    onClick={() => navigate(`/quiz/${quiz.id}`)}
                  >
                    {quiz.title}
                  </button>
                  <div className="flex flex-wrap gap-1.5">
                    {quiz.isSample && <Badge tone="blue">Sample</Badge>}
                    {quiz.blind && <Badge tone="violet">Blind</Badge>}
                    {quiz.isPublic && !quiz.isSample && <Badge tone="green">Shared</Badge>}
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {quiz.folder} · {quiz.subject} · {quiz.count} question{quiz.count === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" tone="neon" onClick={() => navigate(`/battle?quiz=${quiz.id}`)}>
                  <Swords size={13} /> Battle
                </Button>
                <Button
                  size="sm"
                  tone="blue"
                  onClick={() =>
                    api
                      .solo({ quizId: quiz.id })
                      .then((res) => navigate(`/match/${res.matchId}`))
                      .catch((err) => setError(err.message))
                  }
                >
                  <Play size={13} /> Solo
                </Button>
                <Button size="sm" onClick={() => navigate(`/quiz/${quiz.id}`)}>
                  {quiz.mine && !quiz.isSample ? 'Edit' : 'Preview'}
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    api
                      .duplicateQuiz(quiz.id)
                      .then((res) => navigate(`/quiz/${res.quiz.id}`))
                      .catch((err) => setError(err.message))
                  }
                  title="Duplicate quiz"
                >
                  <Copy size={13} />
                </Button>
                <Button size="sm" onClick={() => shareQuiz(quiz)} title="Copy share link">
                  {copiedId === quiz.id ? <Check size={13} className="text-emerald-300" /> : <Share2 size={13} />}
                </Button>
                <Button size="sm" onClick={() => download(quiz.id)} title="Export JSON">
                  <Download size={13} />
                </Button>
                {quiz.mine && !quiz.isSample && (
                  <Button
                    size="sm"
                    tone="danger"
                    onClick={() =>
                      api
                        .deleteQuiz(quiz.id)
                        .then(() => load())
                        .catch((err) => setError(err.message))
                    }
                    title="Delete quiz"
                  >
                    <Trash2 size={13} />
                  </Button>
                )}
              </div>
            </article>
          ))}
          {!data.quizzes.length && (
            <div className="glass col-span-full rounded-2xl p-8 text-center text-slate-400">
              No quizzes match this filter. Try clearing search or create a new quiz.
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function PracticePage() {
  const navigate = useNavigate()
  const [quizzes, setQuizzes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [powerUps, setPowerUps] = useState(true)
  const [timePerQuestion, setTimePerQuestion] = useState(25)

  useEffect(() => {
    api
      .quizzes()
      .then((data) => setQuizzes(data.quizzes))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  async function startSolo(quizId) {
    setError('')
    try {
      const res = await api.solo({
        quizId,
        settings: { powerUps, timePerQuestion: Number(timePerQuestion) || 25 },
      })
      navigate(`/match/${res.matchId}`)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Solo Practice</h1>
        <p className="text-sm text-slate-400">
          Same server-authoritative clock, scoring, explanations, and analytics — just you vs the timer.
        </p>
      </div>
      <div className="glass grid gap-3 rounded-2xl p-4 sm:grid-cols-2">
        <Field label="Default seconds per question">
          <input
            className={inputClass}
            type="number"
            min={5}
            max={120}
            value={timePerQuestion}
            onChange={(e) => setTimePerQuestion(e.target.value)}
          />
        </Field>
        <div className="flex items-end">
          <Toggle
            checked={powerUps}
            onChange={setPowerUps}
            label="Enable power-ups"
            description="50/50, Hint, Double XP, Shield, +10s"
          />
        </div>
      </div>
      <Notice>{error}</Notice>
      {loading ? (
        <Spinner label="Loading quizzes…" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {quizzes.map((quiz) => (
            <button
              key={quiz.id}
              className="glass flex flex-col items-start rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:border-sky-400/40"
              onClick={() => startSolo(quiz.id)}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <Badge tone={quiz.isSample ? 'blue' : 'violet'}>{quiz.subject}</Badge>
                <span className="text-xs text-slate-400">{quiz.count} Qs</span>
              </div>
              <div className="mt-3 font-semibold text-white">{quiz.title}</div>
              <div className="mt-1 text-xs text-slate-400">{quiz.topic}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function BattlePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [quizzes, setQuizzes] = useState([])
  const [quizId, setQuizId] = useState(params.get('quiz') || '')
  const [mode, setMode] = useState('classic')
  const [settings, setSettings] = useState({
    timePerQuestion: 20,
    questionCount: 0,
    powerUps: true,
    negativeMarking: true,
    speedBonus: true,
    streakBonus: true,
    fastestBonus: true,
    showExplanations: true,
    shuffleQuestions: true,
    shuffleOptions: true,
    revealDelay: 5,
    lives: 3,
    tieBreak: 'sudden',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .quizzes()
      .then((data) => {
        setQuizzes(data.quizzes)
        if (!quizId && data.quizzes[0]) setQuizId(params.get('quiz') || data.quizzes[0].id)
      })
      .catch((err) => setError(err.message))
  }, [])

  function set(key, value) {
    setSettings((cur) => ({ ...cur, [key]: value }))
  }

  function pickMode(nextMode) {
    setMode(nextMode)
    if (nextMode === 'rapid') set('timePerQuestion', 12)
    else if (nextMode === 'survival') {
      set('negativeMarking', false)
      set('lives', 3)
    } else if (nextMode === 'code' || nextMode === 'bug') {
      set('timePerQuestion', 25)
    }
  }

  async function create() {
    setBusy(true)
    setError('')
    try {
      const { room } = await api.createRoom({
        quizId,
        mode,
        settings: {
          ...settings,
          timePerQuestion: Number(settings.timePerQuestion) || 20,
          questionCount: Number(settings.questionCount) || 0,
          revealDelay: Number(settings.revealDelay) || 5,
          lives: Number(settings.lives) || 3,
        },
      })
      navigate(`/room/${room.code}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Create Multiplayer Room</h1>
        <p className="text-sm text-slate-400">
          Host a private 6-digit lobby for 2–10 players. You participate and play with everyone else.
        </p>
      </div>

      <div className="glass space-y-4 rounded-3xl p-5">
        <Field label="Select Quiz">
          <select className={inputClass} value={quizId} onChange={(e) => setQuizId(e.target.value)}>
            <option value="">Choose a quiz…</option>
            {quizzes.map((quiz) => (
              <option key={quiz.id} value={quiz.id}>
                {quiz.title} ({quiz.count} Qs){quiz.isSample ? ' · Sample' : ''}
              </option>
            ))}
          </select>
        </Field>

        <div>
          <span className="mb-2 block text-sm font-medium text-slate-300">Game Mode</span>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => pickMode(m.id)}
                className={`rounded-2xl border p-3 text-left transition ${
                  mode === m.id
                    ? 'border-violet-400/70 bg-violet-500/20 shadow-lg shadow-violet-500/15'
                    : 'border-white/10 bg-black/25 hover:border-white/25'
                }`}
              >
                <div className="text-sm font-semibold text-white">{m.name}</div>
                <div className="mt-0.5 text-xs text-slate-400">{m.blurb}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Seconds / question" hint={mode === 'rapid' ? '10–15s' : '5–120s'}>
            <input
              className={inputClass}
              type="number"
              min={mode === 'rapid' ? 10 : 5}
              max={mode === 'rapid' ? 15 : 120}
              value={settings.timePerQuestion}
              onChange={(e) => set('timePerQuestion', e.target.value)}
            />
          </Field>
          <Field label="Question limit" hint="0 = all">
            <input
              className={inputClass}
              type="number"
              min={0}
              max={100}
              value={settings.questionCount}
              onChange={(e) => set('questionCount', e.target.value)}
            />
          </Field>
          <Field label="Tie-breaker">
            <select className={inputClass} value={settings.tieBreak} onChange={(e) => set('tieBreak', e.target.value)}>
              <option value="sudden">Sudden-death question</option>
              <option value="draw">Declare draw</option>
            </select>
          </Field>
        </div>

        {mode === 'survival' && (
          <Field label="Starting lives">
            <input
              className={`${inputClass} sm:w-40`}
              type="number"
              min={1}
              max={10}
              value={settings.lives}
              onChange={(e) => set('lives', e.target.value)}
            />
          </Field>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <Toggle
            checked={settings.powerUps}
            onChange={(v) => set('powerUps', v)}
            label="Power-ups"
            description="Double XP, Shield, 50/50, +10s, AI Hint"
          />
          <Toggle
            checked={settings.negativeMarking}
            onChange={(v) => set('negativeMarking', v)}
            label="Negative marking (-25)"
            description="Penalize wrong answers"
          />
          <Toggle
            checked={settings.speedBonus}
            onChange={(v) => set('speedBonus', v)}
            label="Speed bonus (+5/sec)"
            description="Reward remaining seconds"
          />
          <Toggle
            checked={settings.showExplanations}
            onChange={(v) => set('showExplanations', v)}
            label="Show explanations"
            description="Reveal rationale after each round"
          />
          <Toggle
            checked={settings.shuffleQuestions}
            onChange={(v) => set('shuffleQuestions', v)}
            label="Shuffle questions"
            description="Randomize order per match"
          />
          <Toggle
            checked={settings.shuffleOptions}
            onChange={(v) => set('shuffleOptions', v)}
            label="Shuffle options"
            description="Randomize answer choices"
          />
        </div>

        <Notice>{error}</Notice>
        <Button tone="neon" size="lg" className="w-full" disabled={!quizId || busy} onClick={create}>
          <Swords size={18} /> {busy ? 'Opening Lobby…' : 'Open Private Lobby'}
        </Button>
      </div>
    </div>
  )
}

export function JoinPage() {
  const navigate = useNavigate()
  const { code: urlCode } = useParams()
  const [code, setCode] = useState(urlCode || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (urlCode) setCode(urlCode)
  }, [urlCode])

  async function join(event) {
    event?.preventDefault()
    const clean = code.trim()
    if (!clean) return
    setBusy(true)
    setError('')
    try {
      const { room } = await api.joinRoom({ code: clean })
      navigate(`/room/${room.code}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <form className="glass space-y-4 rounded-3xl p-6" onSubmit={join}>
        <div className="text-center">
          <h1 className="text-2xl font-bold">Join a Room</h1>
          <p className="mt-1 text-sm text-slate-400">Enter your friend’s 6-digit invite code to enter the lobby.</p>
        </div>
        <input
          className={`${inputClass} mono text-center text-2xl tracking-[0.3em]`}
          inputMode="numeric"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          autoFocus
        />
        <Notice>{error}</Notice>
        <Button tone="neon" size="lg" className="w-full" type="submit" disabled={busy || code.length < 6}>
          {busy ? 'Joining…' : 'Join Lobby'}
        </Button>
      </form>
    </div>
  )
}
