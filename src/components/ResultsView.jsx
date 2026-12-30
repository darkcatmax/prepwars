import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import confetti from 'canvas-confetti'
import { motion } from 'framer-motion'
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Crown,
  Flame,
  Home,
  Loader2,
  RefreshCw,
  RotateCcw,
  Share2,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ms, pct } from '../lib/format'
import { tone } from '../lib/sound'
import { Avatar, Badge, Button, CodeBlock, difficultyTone, Notice } from '../components/ui'

function formatChoiceText(q, val) {
  if (val == null || val === '') return 'Unanswered'
  if (q.type === 'fill') return String(val)
  if (Array.isArray(val)) {
    return val
      .map((id) => q.options?.find((o) => o.id === String(id))?.text || id)
      .join(', ')
  }
  return q.options?.find((o) => o.id === String(val))?.text || String(val)
}

export default function ResultsView({ match, rematch, onRematchUpdate }) {
  const { profile, refresh } = useAuth()
  const navigate = useNavigate()
  const [reviewMode, setReviewMode] = useState('none') // none | all | mistakes
  const [analysis, setAnalysis] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [bookmarked, setBookmarked] = useState(new Set())

  const results = match.results
  const ordered = useMemo(
    () => [...(results?.players || [])].sort((a, b) => a.place - b.place || b.score - a.score),
    [results?.players],
  )
  const me = ordered.find((p) => p.userId === profile?.id)
  const winner = results?.draw ? null : ordered[0]
  const iWon = winner?.userId === profile?.id

  useEffect(() => {
    refresh().catch(() => {})
    api
      .bookmarks()
      .then((res) => setBookmarked(new Set((res.questions || []).map((q) => q.id))))
      .catch(() => {})
    if (!results?.draw && (iWon || ordered.length === 1)) {
      tone('win')
      try {
        confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } })
        setTimeout(() => confetti({ particleCount: 60, angle: 60, spread: 55, origin: { x: 0 } }), 250)
        setTimeout(() => confetti({ particleCount: 60, angle: 120, spread: 55, origin: { x: 1 } }), 400)
      } catch {
        /* ignore canvas errors in headless environments */
      }
    }
  }, [match.id])

  const topicChart = useMemo(() => {
    if (!me?.topicStats) return []
    return Object.entries(me.topicStats).map(([topic, stat]) => ({
      topic: topic.length > 14 ? `${topic.slice(0, 12)}…` : topic,
      fullTopic: topic,
      accuracy: stat.total ? Math.round((stat.correct / stat.total) * 100) : 0,
      correct: stat.correct,
      total: stat.total,
    }))
  }, [me])

  const reviewQuestions = useMemo(() => {
    const all = match.history || []
    if (reviewMode === 'mistakes') {
      return all.filter((q) => {
        const myAns = q.answers?.find((a) => a.userId === profile?.id)
        return myAns && !myAns.correct
      })
    }
    return all
  }, [match.history, reviewMode, profile?.id])

  async function runAnalysis() {
    setAnalyzing(true)
    setError('')
    try {
      const data = await api.analyze(match.id)
      setAnalysis(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleRematch() {
    setBusyAction('rematch')
    setError('')
    try {
      const res = await api.rematch(match.id)
      onRematchUpdate?.({ code: res.room.code, roomId: res.room.id })
      navigate(`/room/${res.room.code}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyAction('')
    }
  }

  async function handleWeakTopicsBattle() {
    setBusyAction('weak')
    setError('')
    try {
      const res = await api.weakTopics(match.id)
      onRematchUpdate?.({ code: res.room.code, roomId: res.room.id, weakTopics: true })
      navigate(`/room/${res.room.code}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyAction('')
    }
  }

  async function handlePracticeMistakes() {
    setBusyAction('mistakes')
    setError('')
    try {
      const res = await api.mistakes(match.id)
      navigate(`/quiz/${res.quiz.id}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyAction('')
    }
  }

  async function toggleBookmark(questionId) {
    const has = bookmarked.has(questionId)
    try {
      await api.bookmark({ questionId, remove: has })
      setBookmarked((prev) => {
        const next = new Set(prev)
        if (has) next.delete(questionId)
        else next.add(questionId)
        return next
      })
    } catch (err) {
      setError(err.message)
    }
  }

  async function shareResults() {
    const lines = [
      `PrepWars · ${match.quizTitle}`,
      results.draw ? 'Result: Draw!' : `Winner: ${winner?.username} (${winner?.score} pts)`,
      ...ordered.map((p) => `#${p.place} ${p.username}: ${p.score} pts · ${pct(p.accuracy)} acc · +${p.xpEarned} XP`),
    ]
    await navigator.clipboard.writeText(lines.join('\n'))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const podium = ordered.slice(0, 3)

  return (
    <div className="space-y-6 pb-14">
      {/* Rematch Banner */}
      {rematch?.code && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl border-emerald-400/40 bg-emerald-500/10 px-5 py-3">
          <div className="text-sm font-medium text-emerald-100">
            {rematch.weakTopics
              ? `Weak Topics rematch lobby is open (code ${rematch.code})!`
              : `Rematch lobby is open (code ${rematch.code})!`}
          </div>
          <Button size="sm" tone="emerald" onClick={() => navigate(`/room/${rematch.code}`)}>
            <Swords size={14} /> Join Lobby {rematch.code}
          </Button>
        </div>
      )}

      {/* Hero Winner Banner */}
      <section className="glass relative overflow-hidden rounded-3xl p-6 text-center sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(168,85,247,0.25),transparent_65%)]" />
        <div className="relative space-y-2">
          <Badge tone={results.draw ? 'amber' : iWon ? 'green' : 'violet'}>
            {results.draw ? 'Draw Match' : iWon ? 'Victory!' : 'Match Complete'}
          </Badge>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {results.draw ? (
              'Dead Heat! It’s a Draw'
            ) : (
              <>
                <span className="neon-text">{winner?.username}</span> Wins!
              </>
            )}
          </h1>
          <p className="text-sm text-slate-400">
            {match.quizTitle} · {match.settings.mode} mode
            {match.sudden ? ' · Decided in Sudden Death' : ''}
          </p>

          {/* Animated Podium */}
          <div className="mx-auto mt-6 flex max-w-xl items-end justify-center gap-3 pt-4 sm:gap-5">
            {podium.length >= 2 && (
              <PodiumSlot player={podium[1]} place={2} height="h-24" color="from-slate-300/30 to-slate-500/20" delay={0.18} />
            )}
            {podium[0] && (
              <PodiumSlot player={podium[0]} place={1} height="h-32" color="from-amber-400/35 to-fuchsia-500/25" delay={0.05} crown />
            )}
            {podium[2] && (
              <PodiumSlot player={podium[2]} place={3} height="h-20" color="from-orange-400/30 to-amber-700/20" delay={0.28} />
            )}
          </div>
        </div>
      </section>

      <Notice tone="rose">{error}</Notice>

      {/* Action Buttons */}
      <div className="flex flex-wrap justify-center gap-2">
        <Button tone="neon" onClick={handleRematch} disabled={busyAction === 'rematch'}>
          {busyAction === 'rematch' ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />}
          Rematch
        </Button>
        <Button tone="blue" onClick={handleWeakTopicsBattle} disabled={busyAction === 'weak'}>
          {busyAction === 'weak' ? <Loader2 size={15} className="animate-spin" /> : <Swords size={15} />}
          Battle Again on Weak Topics
        </Button>
        <Button onClick={handlePracticeMistakes} disabled={busyAction === 'mistakes'}>
          <RefreshCw size={15} /> Practice Weak Topics
        </Button>
        <Button onClick={() => navigate('/generate')}>
          <Sparkles size={15} className="text-fuchsia-300" /> Generate Similar
        </Button>
        <Button onClick={() => setReviewMode((m) => (m === 'all' ? 'none' : 'all'))}>
          Review All Questions
        </Button>
        <Button onClick={() => setReviewMode((m) => (m === 'mistakes' ? 'none' : 'mistakes'))}>
          Review Mistakes
        </Button>
        <Button onClick={shareResults}>
          {copied ? <Check size={15} className="text-emerald-300" /> : <Share2 size={15} />}
          {copied ? 'Copied!' : 'Share Results'}
        </Button>
        <Button onClick={() => navigate('/')}>
          <Home size={15} /> Home
        </Button>
      </div>

      {/* Leaderboard Table */}
      <section className="glass overflow-hidden rounded-3xl p-5">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
          <Trophy size={18} className="text-amber-300" /> Final Standings
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                <th className="pb-2.5 pr-3">Rank</th>
                <th className="pb-2.5 pr-3">Player</th>
                <th className="pb-2.5 pr-3">Score</th>
                <th className="pb-2.5 pr-3">Correct / Wrong / Skip</th>
                <th className="pb-2.5 pr-3">Accuracy</th>
                <th className="pb-2.5 pr-3">Avg Time</th>
                <th className="pb-2.5 pr-3">Fastest</th>
                <th className="pb-2.5 pr-3">Best Streak</th>
                <th className="pb-2.5">XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {ordered.map((p) => (
                <tr key={p.userId} className={p.userId === profile?.id ? 'bg-violet-500/10' : ''}>
                  <td className="py-3 pr-3 font-bold">#{p.place}</td>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <Avatar color={p.avatar} name={p.username} className="h-8 w-8 text-xs" />
                      <span className="font-semibold text-white">{p.username}</span>
                    </div>
                  </td>
                  <td className="py-3 pr-3 font-bold text-sky-300">{p.score}</td>
                  <td className="py-3 pr-3">
                    <span className="text-emerald-300">{p.correct}</span> /{' '}
                    <span className="text-rose-300">{p.wrong}</span> /{' '}
                    <span className="text-slate-400">{p.unanswered}</span>
                  </td>
                  <td className="py-3 pr-3">{pct(p.accuracy)}</td>
                  <td className="py-3 pr-3">{ms(p.avgTimeMs)}</td>
                  <td className="py-3 pr-3">{ms(p.fastestMs)}</td>
                  <td className="py-3 pr-3">
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Flame size={13} /> {p.longestStreak}
                    </span>
                  </td>
                  <td className="py-3 font-semibold text-emerald-300">+{p.xpEarned} XP</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {me?.achievementsNew?.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-sm">
            <Zap size={15} className="text-amber-300" />
            <span className="font-medium text-amber-100">Unlocked badges:</span>
            {me.achievementsNew.map((id) => (
              <Badge key={id} tone="amber">
                {id}
              </Badge>
            ))}
          </div>
        )}
      </section>

      {/* Head-to-head + Topic Performance */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="glass rounded-3xl p-5">
          <h2 className="mb-3 text-lg font-semibold">Topic-Wise Performance</h2>
          {topicChart.length > 0 ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topicChart} margin={{ top: 10, right: 12, left: -12, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="topic" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 12 }} unit="%" />
                  <Tooltip
                    contentStyle={{ background: '#0c1226', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12 }}
                    formatter={(val) => [`${val}%`, 'Accuracy']}
                  />
                  <Bar dataKey="accuracy" fill="#38bdf8" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-slate-400">No topic data recorded for this match.</p>
          )}
        </section>

        {/* AI Performance Analysis */}
        <section className="glass space-y-3 rounded-3xl p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Sparkles size={18} className="text-fuchsia-300" /> AI Coach Analysis
            </h2>
            <Button size="sm" tone="neon" onClick={runAnalysis} disabled={analyzing}>
              {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {analysis ? 'Refresh' : 'Analyze Match'}
            </Button>
          </div>
          {!analysis ? (
            <p className="text-sm text-slate-400">
              Get personalized feedback on your strong topics, weak areas, repeated mistakes, and what quiz to take next.
            </p>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="rounded-2xl border border-white/10 bg-black/30 p-3 text-slate-200">{analysis.feedback}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-xs uppercase tracking-wider text-emerald-300">Strong Topics</div>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.strong.length ? analysis.strong.map((t) => <Badge key={t} tone="green">{t}</Badge>) : <span className="text-xs text-slate-500">None yet</span>}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-xs uppercase tracking-wider text-rose-300">Weak Topics</div>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.weak.length ? analysis.weak.map((t) => <Badge key={t} tone="rose">{t}</Badge>) : <span className="text-xs text-slate-500">All solid!</span>}
                  </div>
                </div>
              </div>
              {analysis.mistakes?.length > 0 && (
                <div>
                  <div className="mb-1 text-xs uppercase tracking-wider text-amber-300">Concepts to Revise</div>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-slate-300">
                    {analysis.mistakes.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}
              <div className="text-xs text-slate-400">
                Recommended next quiz: <strong className="text-sky-300">{analysis.nextQuiz}</strong>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Head-to-Head Comparison (when 2+ players) */}
      {ordered.length >= 2 && (
        <section className="glass rounded-3xl p-5">
          <h2 className="mb-4 text-lg font-semibold">Head-to-Head Comparison</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ordered.map((p) => (
              <div key={p.userId} className="rounded-2xl border border-white/10 bg-black/25 p-4">
                <div className="flex items-center gap-2.5">
                  <Avatar color={p.avatar} name={p.username} className="h-9 w-9" />
                  <div>
                    <div className="font-semibold text-white">
                      #{p.place} {p.username}
                    </div>
                    <div className="text-xs text-slate-400">{p.score} pts</div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-white/5 p-2">
                    <div className="font-bold text-white">{pct(p.accuracy)}</div>
                    <div className="text-slate-400">Acc</div>
                  </div>
                  <div className="rounded-xl bg-white/5 p-2">
                    <div className="font-bold text-white">{ms(p.avgTimeMs)}</div>
                    <div className="text-slate-400">Avg</div>
                  </div>
                  <div className="rounded-xl bg-white/5 p-2">
                    <div className="font-bold text-amber-300">{p.longestStreak}</div>
                    <div className="text-slate-400">Streak</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Question Review Section */}
      {reviewMode !== 'none' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">
              {reviewMode === 'mistakes' ? 'Review Mistakes' : 'All Questions Review'} ({reviewQuestions.length})
            </h2>
            <Button size="sm" onClick={() => setReviewMode('none')}>
              Close Review
            </Button>
          </div>
          {!reviewQuestions.length && (
            <div className="glass rounded-2xl p-6 text-center text-sm text-emerald-300">
              Clean sweep! No mistakes to review.
            </div>
          )}
          {reviewQuestions.map((q, idx) => {
            const isBm = bookmarked.has(q.questionId)
            return (
              <article key={`${q.questionId}-${idx}`} className="glass space-y-3 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="violet">Q{idx + 1}</Badge>
                    <Badge tone={difficultyTone(q.difficulty)}>{q.difficulty}</Badge>
                    <Badge>{q.topic}</Badge>
                  </div>
                  <Button size="sm" onClick={() => toggleBookmark(q.questionId)}>
                    {isBm ? <BookmarkCheck size={14} className="text-amber-300" /> : <Bookmark size={14} />}
                    {isBm ? 'Bookmarked' : 'Bookmark'}
                  </Button>
                </div>
                <p className="font-medium text-white">{q.prompt}</p>
                {q.code && <CodeBlock code={q.code} />}
                {q.image && <img src={q.image} alt="Question visual" className="max-h-56 rounded-xl border border-white/10" />}
                <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100">
                  <strong>Correct Answer:</strong> {formatChoiceText(q, q.type === 'fill' ? (q.acceptable || []).join(' / ') : q.correct)}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(q.answers || []).map((a) => {
                    const pl = results.players.find((p) => p.userId === a.userId)
                    return (
                      <div
                        key={a.userId}
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          a.correct
                            ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                            : a.unanswered
                              ? 'border-white/10 bg-white/5 text-slate-400'
                              : 'border-rose-400/30 bg-rose-500/10 text-rose-100'
                        }`}
                      >
                        <strong>{pl?.username || 'Player'}:</strong> {formatChoiceText(q, a.selected)} ({a.points >= 0 ? `+${a.points}` : a.points} pts)
                      </div>
                    )
                  })}
                </div>
                {q.explanation && (
                  <p className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-slate-300">
                    {q.explanation}
                  </p>
                )}
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}

function PodiumSlot({ player, place, height, color, delay, crown = false }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, type: 'spring', stiffness: 220, damping: 20 }}
      className="flex w-28 flex-col items-center sm:w-36"
    >
      {crown && <Crown size={24} className="mb-1 text-amber-300 drop-shadow" />}
      <Avatar
        color={player.avatar}
        name={player.username}
        className={crown ? 'h-14 w-14 text-lg' : 'h-11 w-11'}
        ring={crown ? 'ring-2 ring-amber-300/80' : 'ring-1 ring-white/25'}
      />
      <div className="mt-2 max-w-full truncate text-sm font-bold text-white">{player.username}</div>
      <div className="text-xs text-sky-300">{player.score} pts</div>
      <div
        className={`mt-2 flex w-full items-center justify-center rounded-t-2xl border border-white/15 bg-gradient-to-b text-2xl font-extrabold text-white ${height} ${color}`}
      >
        #{place}
      </div>
    </motion.div>
  )
}
