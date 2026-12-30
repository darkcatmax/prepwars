import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { EyeOff, FileUp, Loader2, PenLine, Sparkles, Upload } from 'lucide-react'
import { api, filePayload } from '../lib/api'
import { QUESTION_TYPES } from '../lib/format'
import { Badge, Button, Field, inputClass, Notice, Toggle } from '../components/ui'

const PROMPT_EXAMPLES = [
  'Generate 10 medium-level Python output prediction questions for placement preparation.',
  'Generate 15 SQL interview questions covering joins, subqueries and window functions.',
  'Generate 12 tricky OOP questions frequently encountered in technical interviews.',
  'Generate a mixed quiz containing 5 DSA questions, 5 DBMS questions and 5 Python questions.',
]

export default function GeneratePage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('prompt')
  const [aiReady, setAiReady] = useState(null)
  const [form, setForm] = useState({
    title: '',
    subject: 'Python',
    topic: 'Output Prediction',
    subtopic: '',
    folder: 'AI Generated',
    count: 10,
    difficulty: 'mixed',
    questionType: 'mixed',
    language: 'Python',
    timePerQuestion: 20,
    prompt: '',
    sourceText: '',
    strictSource: false,
    blind: false,
  })
  const [extractInfo, setExtractInfo] = useState(null)
  const [extracting, setExtracting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [warnings, setWarnings] = useState([])

  useEffect(() => {
    api
      .health()
      .then((res) => setAiReady(res.ai))
      .catch(() => setAiReady(false))
  }, [])

  function set(key, value) {
    setForm((cur) => ({ ...cur, [key]: value }))
  }

  async function handleFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setExtracting(true)
    setError('')
    try {
      const payload = await filePayload(file)
      const result = await api.extract(payload)
      setExtractInfo({
        extractId: result.extractId,
        filename: file.name,
        textLength: (result.text || '').length,
        imageCount: result.imageCount || 0,
      })
      if (!form.title) {
        set('title', file.name.replace(/\.[^.]+$/, '').slice(0, 60))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setExtracting(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setWarnings([])
    try {
      const result = await api.generate({
        ...form,
        count: Math.max(1, Math.min(100, Number(form.count) || 5)),
        timePerQuestion: Math.max(5, Math.min(180, Number(form.timePerQuestion) || 20)),
        title: form.title.trim() || `${form.subject} ${form.topic || 'Quiz'}`.slice(0, 80),
        extractId: extractInfo?.extractId || undefined,
      })
      if (result.warnings?.length) setWarnings(result.warnings)
      if (form.blind) {
        const { room } = await api.createRoom({ quizId: result.quiz.id, mode: 'classic' })
        navigate(`/room/${room.code}`)
      } else {
        navigate(`/quiz/${result.quiz.id}`, { state: { warnings: result.warnings || [] } })
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">AI Quiz Studio</h1>
            {aiReady === true && <Badge tone="green">Gemini Online</Badge>}
            {aiReady === false && <Badge tone="amber">Key Not Set</Badge>}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Generate validated, placement-ready quizzes from a natural prompt, uploaded study materials, or screenshots.
          </p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => navigate('/import')}>
            <Upload size={15} /> Import External AI
          </Button>
          <Button onClick={() => navigate('/create')}>
            <PenLine size={15} /> Manual Quiz
          </Button>
        </div>
      </div>

      {aiReady === false && (
        <Notice tone="amber">
          <strong>GEMINI_API_KEY</strong> is not configured on the server yet. Add it to your <code>.env</code> file to enable AI generation. You can still{' '}
          <button className="underline" onClick={() => navigate('/import')}>
            import quizzes from ChatGPT/JSON/CSV
          </button>{' '}
          or{' '}
          <button className="underline" onClick={() => navigate('/create')}>
            create them manually
          </button>
          .
        </Notice>
      )}

      <div className="glass grid grid-cols-2 gap-2 rounded-2xl p-1.5 text-sm sm:grid-cols-3">
        {[
          ['prompt', 'Custom Prompt', Sparkles],
          ['materials', 'Upload Materials', FileUp],
          ['import', 'Import External AI', Upload],
        ].map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => (id === 'import' ? navigate('/import') : setTab(id))}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 font-medium transition ${
              tab === id ? 'bg-violet-500/25 text-white ring-1 ring-violet-400/40' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      <form className="glass space-y-5 rounded-3xl p-5 sm:p-6" onSubmit={submit}>
        {tab === 'prompt' ? (
          <div className="space-y-3">
            <Field label="Natural Language Prompt" hint="Describe count, difficulty, topics & style">
              <textarea
                className={`${inputClass} min-h-32 resize-y`}
                placeholder='e.g. "Generate 15 medium-level SQL interview questions covering joins, subqueries and window functions."'
                value={form.prompt}
                onChange={(e) => set('prompt', e.target.value)}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {PROMPT_EXAMPLES.map((ex, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => set('prompt', ex)}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300 transition hover:border-sky-400/40 hover:text-white"
                >
                  {ex.slice(0, 44)}…
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-black/25 p-6 text-center transition hover:border-violet-400/50">
              <FileUp size={26} className="mb-2 text-sky-300" />
              <span className="font-medium text-white">
                {extracting ? 'Extracting content…' : extractInfo ? extractInfo.filename : 'Upload PDF, PPTX, DOCX, Image, TXT, CSV, or JSON'}
              </span>
              <span className="mt-1 text-xs text-slate-400">
                Max 8 MB · Images are analyzed directly by Gemini Vision
              </span>
              <input
                type="file"
                className="hidden"
                accept=".pdf,.pptx,.docx,.txt,.csv,.json,.png,.jpg,.jpeg,.webp,.gif"
                onChange={handleFile}
              />
            </label>
            {extractInfo && (
              <Notice tone="green">
                Extracted <strong>{extractInfo.filename}</strong>
                {extractInfo.textLength > 0 && ` (${extractInfo.textLength.toLocaleString()} characters)`}
                {extractInfo.imageCount > 0 && ` (${extractInfo.imageCount} image ready)`}.
              </Notice>
            )}
            <Field label="Or paste study notes" hint="Optional alongside file upload">
              <textarea
                className={`${inputClass} min-h-32 resize-y`}
                placeholder="Paste lecture notes, textbook excerpts, or key definitions…"
                value={form.sourceText}
                onChange={(e) => set('sourceText', e.target.value)}
              />
            </Field>
            <Toggle
              checked={form.strictSource}
              onChange={(v) => set('strictSource', v)}
              label="Strict Source-Only Mode"
              description="Generate questions exclusively from your uploaded material or pasted notes."
            />
          </div>
        )}

        <div className="border-t border-white/10 pt-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-200">Generation Settings</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Quiz Title">
              <input
                className={inputClass}
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
                placeholder="SQL Window Functions Drill"
              />
            </Field>
            <Field label="Subject">
              <input className={inputClass} value={form.subject} onChange={(e) => set('subject', e.target.value)} />
            </Field>
            <Field label="Topic">
              <input className={inputClass} value={form.topic} onChange={(e) => set('topic', e.target.value)} />
            </Field>
            <Field label="Subtopic">
              <input className={inputClass} value={form.subtopic} onChange={(e) => set('subtopic', e.target.value)} placeholder="Optional" />
            </Field>
            <Field label="Folder">
              <input className={inputClass} value={form.folder} onChange={(e) => set('folder', e.target.value)} />
            </Field>
            <Field label="Number of questions" hint="1–100">
              <input
                className={inputClass}
                type="number"
                min={1}
                max={100}
                value={form.count}
                onChange={(e) => set('count', e.target.value)}
              />
            </Field>
            <Field label="Difficulty">
              <select className={inputClass} value={form.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
                <option value="mixed">Mixed</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </Field>
            <Field label="Question type">
              <select className={inputClass} value={form.questionType} onChange={(e) => set('questionType', e.target.value)}>
                <option value="mixed">Mixed types</option>
                {QUESTION_TYPES.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Language / Stack">
              <input
                className={inputClass}
                value={form.language}
                onChange={(e) => set('language', e.target.value)}
                placeholder="Python, Java, SQL, C++…"
              />
            </Field>
            <Field label="Seconds / question">
              <input
                className={inputClass}
                type="number"
                min={5}
                max={180}
                value={form.timePerQuestion}
                onChange={(e) => set('timePerQuestion', e.target.value)}
              />
            </Field>
          </div>
        </div>

        <Toggle
          checked={form.blind}
          onChange={(v) => set('blind', v)}
          label={
            <span className="inline-flex items-center gap-1.5">
              <EyeOff size={15} className="text-fuchsia-300" /> Blind Generation Mode
            </span>
          }
          description="Skip the preview and open a multiplayer room immediately — you won't see any answers beforehand!"
        />

        <Notice tone="rose">{error}</Notice>
        {warnings.length > 0 && <Notice>{warnings.join(' · ')}</Notice>}

        <Button tone="neon" size="lg" className="w-full" type="submit" disabled={busy || extracting}>
          {busy ? (
            <>
              <Loader2 size={18} className="animate-spin" /> Generating & validating questions…
            </>
          ) : form.blind ? (
            <>
              <EyeOff size={18} /> Generate Blind & Open Lobby
            </>
          ) : (
            <>
              <Sparkles size={18} /> Generate & Preview Quiz
            </>
          )}
        </Button>
      </form>
    </div>
  )
}
