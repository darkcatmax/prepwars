import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CheckCircle2,
  Clock,
  Coins,
  FastForward,
  Flame,
  Heart,
  Lightbulb,
  Loader2,
  Shield,
  Sparkles,
  Timer,
  Wifi,
  WifiOff,
  XCircle,
  Zap,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useRealtime } from '../lib/realtime'
import { tone } from '../lib/sound'
import ResultsView from '../components/ResultsView'
import {
  Avatar,
  Badge,
  Button,
  CodeBlock,
  difficultyTone,
  inputClass,
  Notice,
  Spinner,
  useCountdown,
} from '../components/ui'

const CARD_COLORS = [
  'border-violet-400/35 bg-violet-500/12 hover:bg-violet-500/25 hover:border-violet-300/60',
  'border-sky-400/35 bg-sky-500/12 hover:bg-sky-500/25 hover:border-sky-300/60',
  'border-emerald-400/35 bg-emerald-500/12 hover:bg-emerald-500/25 hover:border-emerald-300/60',
  'border-amber-400/35 bg-amber-500/12 hover:bg-amber-500/25 hover:border-amber-300/60',
  'border-fuchsia-400/35 bg-fuchsia-500/12 hover:bg-fuchsia-500/25 hover:border-fuchsia-300/60',
  'border-cyan-400/35 bg-cyan-500/12 hover:bg-cyan-500/25 hover:border-cyan-300/60',
]

const POWERUPS = [
  { id: 'fifty', label: '50/50', icon: Zap, desc: 'Remove wrong options' },
  { id: 'hint', label: 'AI Hint', icon: Lightbulb, desc: 'Subtle clue' },
  { id: 'time', label: '+10s', icon: Timer, desc: 'Extend clock' },
  { id: 'shield', label: 'Shield', icon: Shield, desc: 'Block penalty' },
  { id: 'double', label: '2x XP', icon: Sparkles, desc: 'Double pts & XP' },
]

export default function MatchPage() {
  const { id } = useParams()
  const { profile } = useAuth()
  const [match, setMatch] = useState(null)
  const [rematch, setRematch] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [fillValue, setFillValue] = useState('')
  const [multiSelected, setMultiSelected] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [powerBusy, setPowerBusy] = useState('')
  const lastPhaseKey = useRef('')
  const lastTickSec = useRef(99)

  const load = useCallback(async () => {
    try {
      const res = await api.match(id)
      setMatch(res.match)
      setRematch(res.rematch || null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const wsStatus = useRealtime({
    matchId: id,
    onMatch: (nextMatch, nextRematch) => {
      setMatch(nextMatch)
      if (nextRematch) setRematch(nextRematch)
    },
  })

  // Periodic sync fallback if socket briefly drops during a live match
  useEffect(() => {
    if (!match || match.status === 'finished') return
    const timer = setInterval(() => {
      if (wsStatus !== 'connected') {
        api
          .match(id)
          .then((res) => {
            setMatch(res.match)
            if (res.rematch) setRematch(res.rematch)
          })
          .catch(() => {})
      }
    }, 2500)
    return () => clearInterval(timer)
  }, [id, match?.status, wsStatus])

  const remainingMs = useCountdown(match?.phaseEndsAt, match?.serverNow)
  const remainingSec = Math.ceil(remainingMs / 1000)

  // Reset per-question local inputs and play feedback sounds on phase transitions
  useEffect(() => {
    if (!match) return
    const key = `${match.index}-${match.phase}`
    if (key === lastPhaseKey.current) return
    lastPhaseKey.current = key

    if (match.phase === 'question') {
      setFillValue('')
      setMultiSelected([])
      lastTickSec.current = 99
    }
    if (match.phase === 'reveal') {
      const myPlayer = match.players.find((p) => p.userId === profile?.id)
      if (myPlayer?.roundCorrect) tone('ok')
      else if (myPlayer?.selected != null) tone('bad')
    }
  }, [match?.index, match?.phase, profile?.id])

  // Subtle tick cue in the final 3 seconds of a question
  useEffect(() => {
    if (match?.phase !== 'question' || match?.me?.submitted) return
    if (remainingSec > 0 && remainingSec <= 3 && remainingSec !== lastTickSec.current) {
      lastTickSec.current = remainingSec
      tone('tick')
    }
  }, [remainingSec, match?.phase, match?.me?.submitted])

  if (loading) return <Spinner label="Entering arena…" />
  if (!match) return <Notice tone="rose">{error || 'Match not found.'}</Notice>

  if (match.status === 'finished') {
    return <ResultsView match={match} rematch={rematch} onRematchUpdate={setRematch} />
  }

  const q = match.phase === 'reveal' ? match.reveal : match.question
  const myPlayer = match.players.find((p) => p.userId === profile?.id)
  const totalMs = q?.timeLimitMs || 20000
  const pctLeft = Math.max(0, Math.min(100, (remainingMs / totalMs) * 100))
  const urgent = match.phase === 'question' && remainingSec <= 5
  const submitted = Boolean(match.me?.submitted)
  const outOfLives = myPlayer?.lives != null && myPlayer.lives <= 0

  async function submit(selected) {
    if (submitted || submitting || outOfLives || match.phase !== 'question') return
    setSubmitting(true)
    setError('')
    try {
      const res = await api.answer(id, selected)
      setMatch(res.match)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function wager(amount) {
    setError('')
    try {
      const res = await api.wager(id, amount)
      setMatch(res.match)
    } catch (err) {
      setError(err.message)
    }
  }

  async function triggerPowerup(kind) {
    setPowerBusy(kind)
    setError('')
    try {
      const res = await api.powerup(id, kind)
      setMatch(res.match)
      tone('power')
    } catch (err) {
      setError(err.message)
    } finally {
      setPowerBusy('')
    }
  }

  async function skipReveal() {
    setError('')
    try {
      const res = await api.advance(id)
      setMatch(res.match)
    } catch (err) {
      setError(err.message)
    }
  }

  function toggleMulti(optId) {
    if (submitted || outOfLives) return
    setMultiSelected((cur) => (cur.includes(optId) ? cur.filter((x) => x !== optId) : [...cur, optId]))
  }

  const isCorrectOption = (optId) => {
    if (!match.reveal) return false
    const c = match.reveal.correct
    if (Array.isArray(c)) return c.map(String).includes(String(optId))
    return String(c) === String(optId)
  }

  return (
    <div className="space-y-4 pb-12">
      {/* Reconnect Banner */}
      {wsStatus !== 'connected' && (
        <Notice tone="amber">
          <span className="inline-flex items-center gap-2">
            <WifiOff size={15} /> Connection interrupted — reconnecting to the live server…
          </span>
        </Notice>
      )}

      {match.warning && <Notice>{match.warning}</Notice>}
      {match.sudden && (
        <div className="rounded-2xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-amber-500/20 px-4 py-2 text-center text-sm font-bold tracking-wide text-amber-100">
          ⚡ SUDDEN DEATH TIE-BREAKER ⚡
        </div>
      )}

      {/* Scoreboard Strip */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {match.players.map((p, idx) => (
          <div
            key={p.userId}
            className={`glass flex items-center gap-3 rounded-2xl px-3.5 py-2.5 transition ${
              p.userId === profile?.id ? 'border-violet-400/45 bg-violet-500/12' : ''
            } ${p.lives === 0 ? 'opacity-50' : ''}`}
          >
            <div className="relative">
              <Avatar color={p.avatar} name={p.username} className="h-9 w-9 text-xs" />
              <span
                className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border border-[#0c1226] ${
                  p.connected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <span className="text-xs text-slate-400">#{idx + 1}</span>
                <span className="truncate">{p.username}</span>
                {p.streak >= 2 && (
                  <span className="inline-flex items-center gap-0.5 text-xs text-amber-300">
                    <Flame size={12} /> {p.streak}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-bold text-sky-300">{p.score} pts</span>
                {p.lives != null && (
                  <span className="inline-flex items-center gap-0.5 text-rose-300">
                    {Array.from({ length: p.lives }).map((_, i) => (
                      <Heart key={i} size={11} className="fill-rose-400 text-rose-400" />
                    ))}
                    {p.lives === 0 && 'KO'}
                  </span>
                )}
              </div>
            </div>

            {match.phase === 'question' && (
              <Badge tone={p.submitted ? 'green' : 'slate'}>
                {p.submitted ? (
                  <>
                    <CheckCircle2 size={12} /> Locked
                  </>
                ) : (
                  'Thinking…'
                )}
              </Badge>
            )}
            {match.phase === 'reveal' && p.roundPoints != null && (
              <Badge tone={p.roundCorrect ? 'green' : p.selected == null ? 'slate' : 'rose'}>
                {p.roundPoints >= 0 ? `+${p.roundPoints}` : p.roundPoints}
              </Badge>
            )}
          </div>
        ))}
      </div>

      {/* Timer & Progress Bar */}
      <div className="glass space-y-2.5 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="violet">
              Q {match.index + 1} / {match.total}
            </Badge>
            {q?.difficulty && <Badge tone={difficultyTone(q.difficulty)}>{q.difficulty}</Badge>}
            {q?.topic && <Badge>{q.topic}</Badge>}
            <Badge tone={wsStatus === 'connected' ? 'green' : 'amber'}>
              <Wifi size={11} /> {match.settings.mode}
            </Badge>
          </div>
          <div
            className={`mono inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${
              urgent ? 'timer-urgent bg-rose-500/20 text-rose-200' : 'bg-white/10 text-white'
            }`}
          >
            <Clock size={14} /> {remainingSec}s
          </div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-white/10">
          <motion.div
            className={`h-full rounded-full ${
              match.phase === 'reveal'
                ? 'bg-emerald-400'
                : urgent
                  ? 'bg-rose-500'
                  : 'bg-gradient-to-r from-fuchsia-500 via-sky-400 to-emerald-400'
            }`}
            animate={{ width: `${pctLeft}%` }}
            transition={{ duration: 0.12, ease: 'linear' }}
          />
        </div>
      </div>

      <Notice tone="rose">{error}</Notice>

      {/* Wager Phase (Knowledge Auction) */}
      {match.phase === 'wager' && (
        <motion.section
          key={`wager-${match.index}`}
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="glass space-y-4 rounded-3xl p-6 text-center"
        >
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-amber-500/20 text-amber-300">
            <Coins size={24} />
          </div>
          <h2 className="text-2xl font-bold">Knowledge Auction</h2>
          <p className="text-sm text-slate-400">
            Topic: <strong className="text-white">{q?.topic}</strong> · Difficulty: <strong className="text-white">{q?.difficulty}</strong>
            <br />
            Your coins: <strong className="text-amber-300">{match.me?.coins ?? 0}</strong>. Place your wager!
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {[0, 25, 50, 100].map((amt) => (
              <Button
                key={amt}
                tone={match.me?.wager === amt ? 'neon' : 'amber'}
                size="lg"
                disabled={amt > (match.me?.coins ?? 0) || match.me?.wager != null}
                onClick={() => wager(amt)}
              >
                <Coins size={16} /> {amt}
              </Button>
            ))}
          </div>
          {match.me?.wager != null && (
            <p className="text-sm text-emerald-300">Wager locked ({match.me.wager} coins). Waiting for opponents…</p>
          )}
        </motion.section>
      )}

      {/* Question / Reveal Card */}
      {match.phase !== 'wager' && q && (
        <AnimatePresence mode="wait">
          <motion.section
            key={`${match.index}-${match.phase === 'reveal' ? 'rev' : 'q'}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="glass space-y-5 rounded-3xl p-5 sm:p-7"
          >
            <h2 className="text-xl leading-snug font-semibold text-white sm:text-2xl">{q.prompt}</h2>
            {q.code && <CodeBlock code={q.code} />}
            {q.image && <img src={q.image} alt="Question visual" className="max-h-72 rounded-2xl border border-white/10" />}

            {/* AI Hint */}
            {match.me?.hint && (
              <Notice tone="blue">
                <span className="inline-flex items-start gap-2">
                  <Lightbulb size={16} className="mt-0.5 shrink-0 text-sky-300" />
                  <span>{match.me.hint}</span>
                </span>
              </Notice>
            )}

            {/* Answer Controls */}
            {q.type === 'fill' ? (
              <form
                className="flex flex-col gap-2 sm:flex-row"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (fillValue.trim()) submit(fillValue.trim())
                }}
              >
                <input
                  className={`${inputClass} py-3 text-base`}
                  value={fillValue}
                  disabled={submitted || outOfLives || match.phase === 'reveal'}
                  onChange={(e) => setFillValue(e.target.value)}
                  placeholder="Type your answer…"
                />
                {match.phase === 'question' && (
                  <Button tone="neon" size="lg" type="submit" disabled={submitted || outOfLives || !fillValue.trim() || submitting}>
                    {submitted ? 'Locked In' : 'Submit'}
                  </Button>
                )}
              </form>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  {(q.options || []).map((opt, idx) => {
                    const isMine =
                      q.type === 'multi'
                        ? (submitted ? (match.me?.selected || []) : multiSelected).includes(opt.id)
                        : String(match.me?.selected) === String(opt.id)
                    const revealCorrect = match.phase === 'reveal' && isCorrectOption(opt.id)
                    const revealWrongMine = match.phase === 'reveal' && isMine && !isCorrectOption(opt.id)

                    let stateStyle = CARD_COLORS[idx % CARD_COLORS.length]
                    if (revealCorrect) {
                      stateStyle = 'border-emerald-400 bg-emerald-500/25 shadow-lg shadow-emerald-500/20'
                    } else if (revealWrongMine) {
                      stateStyle = 'border-rose-400 bg-rose-500/25 shadow-lg shadow-rose-500/20'
                    } else if (match.phase === 'reveal') {
                      stateStyle = 'border-white/10 bg-white/5 opacity-60'
                    } else if (isMine) {
                      stateStyle = 'border-white bg-white/20 ring-2 ring-sky-300'
                    }

                    return (
                      <motion.button
                        key={opt.id}
                        type="button"
                        whileTap={match.phase === 'question' && !submitted ? { scale: 0.98 } : undefined}
                        disabled={match.phase === 'reveal' || (submitted && q.type !== 'multi') || outOfLives || submitting}
                        onClick={() => (q.type === 'multi' ? toggleMulti(opt.id) : submit(opt.id))}
                        className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition disabled:cursor-default ${stateStyle}`}
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-black/30 text-xs font-bold uppercase text-white">
                          {opt.id.slice(0, 1)}
                        </span>
                        <span className="flex-1 text-sm font-medium text-white sm:text-base">{opt.text}</span>
                        {revealCorrect && <CheckCircle2 size={18} className="shrink-0 text-emerald-300" />}
                        {revealWrongMine && <XCircle size={18} className="shrink-0 text-rose-300" />}
                      </motion.button>
                    )
                  })}
                </div>

                {q.type === 'multi' && match.phase === 'question' && !submitted && !outOfLives && (
                  <Button
                    tone="neon"
                    size="lg"
                    className="w-full sm:w-auto"
                    disabled={!multiSelected.length || submitting}
                    onClick={() => submit(multiSelected)}
                  >
                    Submit {multiSelected.length} Selected
                  </Button>
                )}
              </div>
            )}

            {/* Status helper */}
            {match.phase === 'question' && submitted && (
              <p className="text-center text-sm text-emerald-300">
                Answer locked in! Waiting for other players (opponent answers remain hidden until round ends).
              </p>
            )}
            {outOfLives && match.phase === 'question' && (
              <p className="text-center text-sm text-rose-300">
                You are out of lives — spectating the rest of this Survival match.
              </p>
            )}

            {/* Power-ups Bar */}
            {match.phase === 'question' && match.settings.powerUps && !submitted && !outOfLives && (
              <div className="border-t border-white/10 pt-4">
                <div className="mb-2 text-xs font-medium uppercase tracking-wider text-slate-400">
                  Power-Ups (1 use each per match)
                </div>
                <div className="flex flex-wrap gap-2">
                  {POWERUPS.map(({ id: pId, label, icon: Icon, desc }) => {
                    const used = match.me?.powerupsUsed?.includes(pId)
                    return (
                      <Button
                        key={pId}
                        size="sm"
                        tone={used ? 'ghost' : 'blue'}
                        disabled={used || powerBusy === pId}
                        onClick={() => triggerPowerup(pId)}
                        title={desc}
                      >
                        {powerBusy === pId ? <Loader2 size={13} className="animate-spin" /> : <Icon size={13} />}
                        {label}
                      </Button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Reveal Breakdown */}
            {match.phase === 'reveal' && match.reveal && (
              <div className="space-y-4 border-t border-white/10 pt-4">
                {match.reveal.type === 'fill' && (
                  <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-100">
                    <strong>Accepted Answers:</strong> {(match.reveal.acceptable || []).join(' / ')}
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  {(match.reveal.answers || []).map((a) => {
                    const pl = match.players.find((p) => p.userId === a.userId)
                    const label =
                      a.unanswered || a.selected == null
                        ? 'No answer'
                        : Array.isArray(a.selected)
                          ? a.selected.map((id) => q.options?.find((o) => o.id === id)?.text || id).join(', ')
                          : q.options?.find((o) => o.id === String(a.selected))?.text || String(a.selected)
                    return (
                      <div
                        key={a.userId}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                          a.correct
                            ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100'
                            : a.unanswered
                              ? 'border-white/10 bg-white/5 text-slate-400'
                              : 'border-rose-400/35 bg-rose-500/10 text-rose-100'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold">{pl?.username || 'Player'}</div>
                          <div className="truncate opacity-85">{label}</div>
                        </div>
                        <div className="shrink-0 text-right font-bold">
                          <div>{a.points >= 0 ? `+${a.points}` : a.points} pts</div>
                          {a.breakdown?.doubled && <div className="text-[10px] text-amber-300">2x!</div>}
                          {a.breakdown?.shielded && <div className="text-[10px] text-sky-300">Shielded</div>}
                          {a.breakdown?.fastest > 0 && <div className="text-[10px] text-emerald-300">Fastest!</div>}
                          {a.breakdown?.streak > 0 && <div className="text-[10px] text-amber-300">Streak +{a.breakdown.streak}</div>}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {match.reveal.explanation && (
                  <div className="rounded-2xl border border-sky-400/25 bg-sky-500/10 p-4 text-sm text-sky-50">
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-sky-300">Explanation</div>
                    {match.reveal.explanation}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button size="sm" onClick={skipReveal}>
                    <FastForward size={14} /> Next Question
                  </Button>
                </div>
              </div>
            )}
          </motion.section>
        </AnimatePresence>
      )}
    </div>
  )
}
