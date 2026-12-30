import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, History, RotateCcw } from 'lucide-react'
import { api } from '../lib/api'
import { ms, pct } from '../lib/format'
import { Badge, Button, Notice, Spinner } from '../components/ui'

export default function HistoryPage() {
  const navigate = useNavigate()
  const [matches, setMatches] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .history()
      .then((res) => setMatches(res.matches || []))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  async function rematch(matchId) {
    setError('')
    try {
      const res = await api.rematch(matchId)
      navigate(`/room/${res.room.code}`)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <History size={24} className="text-sky-300" /> Match History
        </h1>
        <p className="text-sm text-slate-400">Your last 50 completed battles and solo drills.</p>
      </div>
      <Notice tone="rose">{error}</Notice>
      {loading ? (
        <Spinner label="Loading match history…" />
      ) : (
        <div className="space-y-3">
          {matches.map((m) => (
            <article key={m.id} className="glass flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-white">{m.quizTitle}</span>
                  <Badge tone={m.mode === 'solo' ? 'blue' : 'violet'}>{m.mode}</Badge>
                  <Badge tone={m.draw ? 'amber' : m.place === 1 ? 'green' : 'slate'}>
                    {m.draw ? 'Draw' : `#${m.place}`}
                  </Badge>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                  <span>Score: <strong className="text-sky-300">{m.score}</strong></span>
                  <span>Accuracy: <strong className="text-white">{pct(m.accuracy)}</strong></span>
                  <span>Correct: <strong className="text-emerald-300">{m.correct}</strong></span>
                  <span>Wrong: <strong className="text-rose-300">{m.wrong}</strong></span>
                  <span>Avg: {ms(m.avgTimeMs)}</span>
                  <span>XP: <strong className="text-emerald-300">+{m.xp}</strong></span>
                  <span>{new Date(m.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => navigate(`/match/${m.matchId}`)}>
                  <Eye size={13} /> Review
                </Button>
                {m.mode !== 'solo' && (
                  <Button size="sm" tone="neon" onClick={() => rematch(m.matchId)}>
                    <RotateCcw size={13} /> Rematch
                  </Button>
                )}
              </div>
            </article>
          ))}
          {!matches.length && (
            <div className="glass rounded-2xl p-10 text-center text-slate-400">
              No matches played yet. Start a solo drill or create a room!
            </div>
          )}
        </div>
      )}
    </div>
  )
}
