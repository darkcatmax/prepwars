import { useCallback, useEffect, useState } from 'react'
import { Check, Swords, Trophy, UserPlus } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { rankOf } from '../lib/format'
import { Avatar, Badge, Button, inputClass, Notice, Spinner } from '../components/ui'

const PERIODS = [
  ['daily', 'Daily'],
  ['weekly', 'Weekly'],
  ['monthly', 'Monthly'],
  ['all', 'All-Time'],
  ['friends', 'Friends'],
]

export default function LeaderboardPage() {
  const { profile } = useAuth()
  const [period, setPeriod] = useState('all')
  const [rows, setRows] = useState([])
  const [friends, setFriends] = useState([])
  const [friendName, setFriendName] = useState('')
  const [h2h, setH2h] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const load = useCallback(async (p = period) => {
    setLoading(true)
    setError('')
    try {
      const [lb, fr] = await Promise.all([api.leaderboard(p), api.friends()])
      setRows(lb.rows || [])
      setFriends(fr.friends || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    load(period)
  }, [period, load])

  async function addFriend(event) {
    event.preventDefault()
    if (!friendName.trim()) return
    setError('')
    setMsg('')
    try {
      await api.addFriend(friendName.trim())
      setMsg(`Friend request sent to ${friendName.trim()}.`)
      setFriendName('')
      load(period)
    } catch (err) {
      setError(err.message)
    }
  }

  async function accept(id) {
    try {
      await api.acceptFriend(id)
      load(period)
    } catch (err) {
      setError(err.message)
    }
  }

  async function checkH2h(username) {
    try {
      const res = await api.h2h(username)
      setH2h(res)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Trophy className="text-amber-300" size={24} /> Leaderboard
          </h1>
          <p className="text-sm text-slate-400">Climb from Bronze to Grandmaster across live ranked battles.</p>
        </div>
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/10 bg-black/30 p-1">
          {PERIODS.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setPeriod(id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                period === id ? 'bg-violet-500/30 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <Notice tone="rose">{error}</Notice>
      <Notice tone="green">{msg}</Notice>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="glass rounded-3xl p-5 lg:col-span-2">
          {loading ? (
            <Spinner label="Loading rankings…" />
          ) : (
            <div className="space-y-2">
              {rows.map((row) => {
                const r = rankOf(row.xp)
                const isMe = row.id === profile?.id
                return (
                  <div
                    key={row.id}
                    className={`flex items-center gap-3 rounded-2xl border px-4 py-3 transition ${
                      isMe
                        ? 'border-violet-400/50 bg-violet-500/15'
                        : 'border-white/8 bg-black/25 hover:border-white/20'
                    }`}
                  >
                    <div
                      className={`w-8 text-center text-base font-extrabold ${
                        row.rank === 1
                          ? 'text-amber-300'
                          : row.rank === 2
                            ? 'text-slate-200'
                            : row.rank === 3
                              ? 'text-orange-300'
                              : 'text-slate-400'
                      }`}
                    >
                      #{row.rank}
                    </div>
                    <Avatar color={row.avatar} name={row.username} className="h-10 w-10" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-semibold text-white">{row.username}</span>
                        <Badge tone="blue">{r.name}</Badge>
                      </div>
                      <div className="text-xs text-slate-400">
                        {row.wins}W · {row.losses}L · {row.draws}D · {row.streak}d streak
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-bold text-emerald-300">{row.boardXp} XP</div>
                      {!isMe && (
                        <button
                          className="text-xs text-sky-300 hover:underline"
                          onClick={() => checkH2h(row.username)}
                        >
                          vs me
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
              {!rows.length && (
                <p className="py-10 text-center text-sm text-slate-400">
                  No XP recorded in this timeframe yet. Play a match to claim #1!
                </p>
              )}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          {h2h && (
            <div className="glass space-y-2 rounded-3xl p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Swords size={15} className="text-fuchsia-300" /> Head-to-Head
                </h2>
                <button className="text-xs text-slate-400 hover:text-white" onClick={() => setH2h(null)}>
                  Clear
                </button>
              </div>
              <div className="text-base font-bold text-white">You vs {h2h.opponent?.username}</div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-emerald-500/15 p-2">
                  <div className="text-lg font-bold text-emerald-300">{h2h.wins}</div>
                  <div className="text-slate-300">Wins</div>
                </div>
                <div className="rounded-xl bg-rose-500/15 p-2">
                  <div className="text-lg font-bold text-rose-300">{h2h.losses}</div>
                  <div className="text-slate-300">Losses</div>
                </div>
                <div className="rounded-xl bg-white/10 p-2">
                  <div className="text-lg font-bold text-amber-200">{h2h.draws}</div>
                  <div className="text-slate-300">Draws</div>
                </div>
              </div>
            </div>
          )}

          <div className="glass space-y-4 rounded-3xl p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <UserPlus size={17} className="text-sky-300" /> Friends
            </h2>
            <form className="flex gap-2" onSubmit={addFriend}>
              <input
                className={inputClass}
                placeholder="Username"
                value={friendName}
                onChange={(e) => setFriendName(e.target.value)}
              />
              <Button tone="neon" size="sm" type="submit">
                Add
              </Button>
            </form>
            <div className="space-y-2">
              {friends.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <Avatar color={f.profile?.avatar} name={f.profile?.username} className="h-7 w-7 text-xs" />
                    <span className="truncate font-medium">{f.profile?.username}</span>
                  </div>
                  {f.incoming ? (
                    <Button size="sm" tone="emerald" onClick={() => accept(f.id)}>
                      <Check size={13} /> Accept
                    </Button>
                  ) : f.status === 'pending' ? (
                    <Badge tone="amber">Pending</Badge>
                  ) : (
                    <button
                      className="text-xs text-sky-300 hover:underline"
                      onClick={() => checkH2h(f.profile?.username)}
                    >
                      H2H
                    </button>
                  )}
                </div>
              ))}
              {!friends.length && <p className="text-xs text-slate-500">Add friends by username to track head-to-head stats.</p>}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
