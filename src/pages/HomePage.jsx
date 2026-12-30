import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { BookOpen, Bot, History, Library, PenLine, Swords, Trophy, UserRound, Zap } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { rankOf } from '../lib/format'
import { Badge, Button, inputClass } from '../components/ui'

const actions = [
  ['/battle', 'Create Room', 'Open a private 6-digit lobby and play too.', Swords, 'text-fuchsia-300'],
  ['/join', 'Join Room', 'Enter a code or open a friend’s link.', UserRound, 'text-sky-300'],
  ['/generate', 'Generate Quiz with AI', 'Prompt, notes, or an uploaded file.', Bot, 'text-emerald-300'],
  ['/create', 'Create Quiz Manually', 'Write questions, options, and explanations.', PenLine, 'text-amber-300'],
  ['/library', 'My Quiz Library', 'Samples plus everything you have saved.', Library, 'text-violet-300'],
  ['/practice', 'Solo Practice', 'Same scoring, no opponent required.', Zap, 'text-cyan-300'],
  ['/leaderboard', 'Leaderboard', 'Daily, weekly, monthly, friends, all-time.', Trophy, 'text-amber-300'],
  ['/history', 'Match History', 'Scores, accuracy, and rematch.', History, 'text-sky-300'],
  ['/analytics', 'Performance Analytics', 'Topic accuracy and score trend.', BookOpen, 'text-emerald-300'],
]

export default function HomePage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [ai, setAi] = useState(null)
  const rank = rankOf(profile?.xp || 0)

  useEffect(() => {
    api
      .health()
      .then((data) => setAi(data.ai))
      .catch(() => setAi(false))
  }, [])

  return (
    <div className="space-y-6">
      <section className="glass relative overflow-hidden rounded-3xl p-6 sm:p-7">
        <div className="pointer-events-none absolute -top-20 -right-20 h-60 w-60 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="violet">Level {rank.level}</Badge>
            <Badge tone={ai ? 'green' : 'slate'}>
              {ai == null ? 'Checking AI…' : ai ? 'Gemini Ready' : 'Offline / Manual Mode'}
            </Badge>
          </div>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Welcome back, <span className="neon-text">{profile?.username}</span>
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                {rank.name}
                {rank.next ? ` · ${Math.round(rank.progress * 100)}% to ${rank.next}` : ' · Max Rank'}
              </p>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center text-sm sm:gap-3">
              <Stat label="XP" value={profile?.xp || 0} color="text-fuchsia-300" />
              <Stat label="Rank" value={rank.name} color="text-sky-300" />
              <Stat label="Streak" value={`${profile?.streak || 0}d`} color="text-amber-300" />
              <Stat label="Wins" value={profile?.wins || 0} color="text-emerald-300" />
            </div>
          </div>
          <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-white/10">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 via-sky-400 to-emerald-400"
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(4, rank.progress * 100)}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          </div>
        </div>
      </section>

      <form
        className="glass flex flex-col gap-2 rounded-2xl p-2.5 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault()
          const clean = code.replace(/\D/g, '').slice(0, 6)
          if (clean.length === 6) navigate(`/join/${clean}`)
        }}
      >
        <input
          className={`${inputClass} mono tracking-widest`}
          inputMode="numeric"
          maxLength={6}
          placeholder="Quick join: enter 6-digit room code…"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <Button tone="neon" type="submit" disabled={code.length < 6}>
          Join Room
        </Button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {actions.map(([to, title, blurb, Icon, tint], idx) => (
          <motion.button
            key={to}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.03 }}
            className="glass group rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-violet-400/45"
            onClick={() => navigate(to)}
          >
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 transition group-hover:scale-105">
              <Icon className={tint} size={20} />
            </div>
            <div className="font-semibold text-white">{title}</div>
            <p className="mt-1 text-sm text-slate-400">{blurb}</p>
          </motion.button>
        ))}
      </div>

      <p className="text-xs text-slate-500">
        {ai == null
          ? 'Checking the AI generator…'
          : ai
            ? 'Gemini AI is configured securely on the server.'
            : 'GEMINI_API_KEY is not set. Manual quiz creation, JSON/CSV/text imports, sample quizzes, and real-time multiplayer battles all work normally.'}
      </p>
    </div>
  )
}

function Stat({ label, value, color = 'text-white' }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-black/35 px-3 py-2 sm:px-4">
      <div className={`text-sm font-bold sm:text-lg ${color}`}>{value}</div>
      <div className="text-[11px] text-slate-400">{label}</div>
    </div>
  )
}
