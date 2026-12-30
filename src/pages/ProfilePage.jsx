import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Award, Bookmark, Check, Coins, Save } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { RANKS, rankOf } from '../lib/format'
import { Avatar, AVATAR_KEYS, Badge, Button, Field, inputClass, Notice } from '../components/ui'

export default function ProfilePage() {
  const { session, profile, refresh } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState(profile?.username || '')
  const [avatar, setAvatar] = useState(profile?.avatar || 'violet')
  const [bookmarks, setBookmarks] = useState([])
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setUsername(profile?.username || '')
    setAvatar(profile?.avatar || 'violet')
  }, [profile?.username, profile?.avatar])

  useEffect(() => {
    api
      .bookmarks()
      .then((res) => setBookmarks(res.questions || []))
      .catch(() => {})
  }, [])

  const rank = rankOf(profile?.xp || 0)

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMsg('')
    try {
      await api.updateProfile({ username: username.trim(), avatar })
      await refresh()
      setMsg('Profile updated!')
      setTimeout(() => setMsg(''), 2000)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <h1 className="text-2xl font-bold">Profile & Achievements</h1>

      <form className="glass grid gap-6 rounded-3xl p-6 md:grid-cols-5" onSubmit={save}>
        <div className="flex flex-col items-center justify-center gap-3 md:col-span-2">
          <Avatar color={avatar} name={username || profile?.username} className="h-24 w-24 text-3xl" ring="ring-2 ring-white/20" />
          <div className="flex flex-wrap justify-center gap-2">
            {AVATAR_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setAvatar(key)}
                className={`rounded-full p-0.5 transition ${avatar === key ? 'ring-2 ring-white' : 'opacity-65 hover:opacity-100'}`}
                title={key}
              >
                <Avatar color={key} name={key} className="h-7 w-7 text-[10px]" />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs text-amber-300">
            <Coins size={14} /> {profile?.coins ?? 0} Auction Coins
          </div>
        </div>

        <div className="space-y-4 md:col-span-3">
          <Field label="Username" hint="3–16 chars, letters/numbers/_">
            <input className={inputClass} value={username} onChange={(e) => setUsername(e.target.value)} />
          </Field>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <MiniStat label="Matches" value={profile?.matchesPlayed || 0} />
            <MiniStat label="Wins" value={profile?.wins || 0} />
            <MiniStat label="Losses" value={profile?.losses || 0} />
            <MiniStat label="Draws" value={profile?.draws || 0} />
            <MiniStat label="Streak" value={`${profile?.streak || 0}d`} />
            <MiniStat label="Level" value={rank.level} />
          </div>
          <Notice tone="rose">{error}</Notice>
          <Notice tone="green">{msg}</Notice>
          <Button tone="neon" type="submit" disabled={saving}>
            {msg ? <Check size={15} /> : <Save size={15} />}
            {saving ? 'Saving…' : 'Save Profile'}
          </Button>
        </div>
      </form>

      {/* Rank Tier Ladder */}
      <section className="glass rounded-3xl p-5">
        <h2 className="mb-3 text-base font-semibold">Rank Ladder ({profile?.xp || 0} XP)</h2>
        <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {RANKS.map((r) => {
            const reached = (profile?.xp || 0) >= r.min
            return (
              <div
                key={r.name}
                className={`rounded-2xl border p-3 text-center text-xs ${
                  rank.name === r.name
                    ? 'border-fuchsia-400 bg-fuchsia-500/20 text-white'
                    : reached
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100'
                      : 'border-white/10 bg-black/25 text-slate-500'
                }`}
              >
                <div className="font-bold">{r.name}</div>
                <div className="mt-0.5">{r.min}+ XP</div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Achievements */}
      <section className="glass rounded-3xl p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
          <Award size={18} className="text-amber-300" /> Achievements
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(session?.achievements || []).map((a) => (
            <div
              key={a.id}
              className={`rounded-2xl border p-4 ${
                a.unlockedAt
                  ? 'border-amber-400/45 bg-amber-500/10'
                  : 'border-white/10 bg-black/25 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">{a.name}</span>
                {a.unlockedAt && <Badge tone="amber">Unlocked</Badge>}
              </div>
              <p className="mt-1 text-xs text-slate-400">{a.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Bookmarks */}
      <section className="glass rounded-3xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Bookmark size={18} className="text-sky-300" /> Bookmarked Questions ({bookmarks.length})
          </h2>
          {bookmarks.length > 0 && (
            <Button
              size="sm"
              tone="blue"
              onClick={() => api.reuseBookmarks().then((r) => navigate(`/quiz/${r.quiz.id}`)).catch((e) => setError(e.message))}
            >
              Practice as Quiz
            </Button>
          )}
        </div>
        {!bookmarks.length ? (
          <p className="text-sm text-slate-400">Bookmark tricky questions from any match review to revise them later.</p>
        ) : (
          <div className="space-y-2">
            {bookmarks.map((q) => (
              <div key={q.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <div className="truncate text-white">{q.prompt}</div>
                  <div className="text-xs text-slate-400">
                    {q.topic} · {q.difficulty}
                  </div>
                </div>
                <Button
                  size="sm"
                  tone="danger"
                  onClick={() =>
                    api
                      .bookmark({ questionId: q.id, remove: true })
                      .then(() => setBookmarks((cur) => cur.filter((x) => x.id !== q.id)))
                  }
                >
                  Remove
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function MiniStat({ label, value }) {
  return (
    <div className="rounded-xl border border-white/8 bg-black/30 p-2.5">
      <div className="text-base font-bold text-white">{value}</div>
      <div className="text-slate-400">{label}</div>
    </div>
  )
}
