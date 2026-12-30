import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileUp, Loader2, Sparkles, Upload } from 'lucide-react'
import { api, filePayload } from '../lib/api'
import { Button, Field, inputClass, Notice } from '../components/ui'

const EXAMPLE_TEXT = `1. What is the worst-case time complexity of quicksort?
A) O(n)
B) O(n log n)
C) O(n^2)
D) O(log n)
Answer: C
Explanation: When the pivot consistently splits the array unevenly, quicksort degrades to quadratic time.

2. Which HTTP status code means Not Found?
A) 200
B) 301
C) 404
D) 500
Answer: C
Explanation: 404 indicates the requested resource could not be found.`

export default function ImportPage() {
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState('General')
  const [folder, setFolder] = useState('Imported')
  const [text, setText] = useState('')
  const [fileInfo, setFileInfo] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setError('')
    try {
      const payload = await filePayload(file)
      setFileInfo(payload)
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 60))
    } catch (err) {
      setError(err.message)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (!text.trim() && !fileInfo) {
      setError('Paste questions or choose a file first.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await api.parse({
        title: title.trim() || 'Imported quiz',
        subject,
        topic: subject,
        folder,
        text,
        ...(fileInfo || {}),
      })
      navigate(`/quiz/${res.quiz.id}`, { state: { warnings: res.warnings || [] } })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Import Questions</h1>
        <p className="mt-1 text-sm text-slate-400">
          Paste questions from ChatGPT, Claude, or Gemini — or upload JSON, CSV, Excel (.xlsx), DOCX, PPTX, PDF, or TXT. Works even without a Gemini API key for structured formats!
        </p>
      </div>

      <form className="glass space-y-4 rounded-3xl p-5 sm:p-6" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Quiz Title">
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Imported Set" />
          </Field>
          <Field label="Subject">
            <input className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field label="Folder">
            <input className={inputClass} value={folder} onChange={(e) => setFolder(e.target.value)} />
          </Field>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-black/25 p-5 text-center transition hover:border-sky-400/50">
          <FileUp size={22} className="mb-1.5 text-sky-300" />
          <span className="text-sm font-medium text-white">
            {fileInfo ? fileInfo.filename : 'Upload JSON, CSV, XLSX, DOCX, PPTX, PDF, or TXT'}
          </span>
          <span className="text-xs text-slate-500">Or paste content directly below</span>
          <input
            type="file"
            className="hidden"
            accept=".json,.csv,.xlsx,.txt,.docx,.pptx,.pdf"
            onChange={handleFile}
          />
        </label>

        <Field label="Paste Questions (JSON, CSV, or plain text blocks)">
          <textarea
            className={`${inputClass} mono min-h-56 resize-y text-xs`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={EXAMPLE_TEXT}
          />
        </Field>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => setText(EXAMPLE_TEXT)}>
            Load plain-text example
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() =>
              setText(
                JSON.stringify(
                  {
                    questions: [
                      {
                        question: 'Which data structure uses LIFO ordering?',
                        type: 'mcq',
                        options: ['Queue', 'Stack', 'Heap', 'Graph'],
                        correctAnswer: 'Stack',
                        explanation: 'A stack pops the most recently pushed element first (Last In, First Out).',
                        topic: 'DSA',
                        difficulty: 'easy',
                        timeLimit: 15,
                      },
                    ],
                  },
                  null,
                  2,
                ),
              )
            }
          >
            Load JSON example
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() =>
              setText(
                'question,optionA,optionB,optionC,optionD,answer,explanation,topic,difficulty\n"What is 2^10?",512,1024,2048,256,B,"2 raised to 10 is 1024.",CS,easy',
              )
            }
          >
            Load CSV example
          </Button>
        </div>

        <Notice tone="rose">{error}</Notice>

        <Button tone="neon" size="lg" className="w-full" type="submit" disabled={busy}>
          {busy ? (
            <>
              <Loader2 size={18} className="animate-spin" /> Parsing & validating…
            </>
          ) : (
            <>
              <Upload size={18} /> Import & Review Questions
            </>
          )}
        </Button>
      </form>

      <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-sm">
        <span className="text-slate-300">Want PrepWars to generate fresh questions automatically?</span>
        <Button size="sm" onClick={() => navigate('/generate')}>
          <Sparkles size={14} className="text-fuchsia-300" /> Open AI Studio
        </Button>
      </div>
    </div>
  )
}
