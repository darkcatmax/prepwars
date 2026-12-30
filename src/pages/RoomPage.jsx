import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Settings2,
  Swords,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { MODES } from '../lib/format'
import { useRealtime } from '../lib/realtime'
import { tone } from '../lib/sound'
import { Avatar, Badge, Button, Field, inputClass, Notice, Spinner, Toggle } from '../components/ui'

export default function RoomPage() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [room, setRoom] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [busy, setBusy] = useState(false)
  const [showSettings, setShowSettings] = useState(true)
  const prevCount = useRef(0)

  const loadRoom = useCallback(async () => {
    try {
      const res = await api.room(code)
      setRoom(res.room)
      if (res.room.matchId && res.room.status === 'live') {
        navigate(`/match/${res.room.matchId}`, { replace: true })
      }
    } catch (err) {
      // Try joining automatically if user opened an invite link directly!
      try {
        const joined = await api.joinRoom({ code })
        setRoom(joined.room)
        if (joined.room.matchId && joined.room.status === 'live') {
          navigate(`/match/${joined.room.matchId}`, { replace: true })
        }
      } catch (joinErr) {
        setError(joinErr.message || err.message)
      }
    } finally {
      setLoading(false)
    }
  }, [code, navigate])

  useEffect(() => {
    loadRoom()
  }, [loadRoom])

  const wsStatus = useRealtime({
    roomId: room?.id || null,
    onRoom: (nextRoom) => {
      if (nextRoom.code !== code) return
      if (prevCount.current && nextRoom.players.length > prevCount.current) {
        tone('join')
      }
      prevCount.current = nextRoom.players.length
      setRoom(nextRoom)
      if (nextRoom.matchId && nextRoom.status === 'live') {
        navigate(`/match/${nextRoom.matchId}`, { replace: true })
      }
    },
  })

  // Polling safety net in case a WS message is missed across reconnects
  useEffect(() => {
    if (!room?.id || room.status === 'live') return
    const id = setInterval(() => {
      api
        .room(code)
        .then((res) => {
          setRoom(res.room)
          if (res.room.matchId && res.room.status === 'live') {
            navigate(`/match/${res.room.matchId}`, { replace: true })
          }
        })
        .catch(() => {})
    }, 3500)
    return () => clearInterval(id)
  }, [room?.id, room?.status, code, navigate])

  if (loading) return <Spinner label="Entering lobby…" />
  if (!room) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-12 text-center">
        <Notice tone="rose">{error || 'Room not found.'}</Notice>
        <Button onClick={() => navigate('/')}>Back to Home</Button>
      </div>
    )
  }

  const me = room.players.find((p) => p.userId === profile?.id)
  const isHost = room.hostId === profile?.id
  const allReady = room.players.length >= 2 && room.players.every((p) => p.ready)
  const inviteLink = `${window.location.origin}/join/${room.code}`

  async function copy(text, kind) {
    await navigator.clipboard.writeText(text)
    setCopied(kind)
    setTimeout(() => setCopied(''), 1800)
  }

  async function toggleReady() {
    setError('')
    try {
      const res = await api.ready(room.id, !me?.ready)
      setRoom(res.room)
    } catch (err) {
      setError(err.message)
    }
  }

  async function updateSetting(patch) {
    if (!isHost) return
    setError('')
    try {
      const res = await api.updateRoom(room.id, patch)
      setRoom(res.room)
    } catch (err) {
      setError(err.message)
    }
  }

  async function start() {
    setBusy(true)
    setError('')
    try {
      const res = await api.startRoom(room.id)
      navigate(`/match/${res.matchId}`, { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function leave() {
    try {
      await api.leaveRoom(room.id)
    } finally {
      navigate('/')
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="glass flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5 sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="violet">{MODES.find((m) => m.id === room.settings.mode)?.name || room.settings.mode}</Badge>
            <Badge tone={wsStatus === 'connected' ? 'green' : 'amber'}>
              {wsStatus === 'connected' ? <Wifi size={12} /> : <WifiOff size={12} />}
              {wsStatus === 'connected' ? 'Live Sync' : 'Reconnecting…'}
            </Badge>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white">{room.quizTitle}</h1>
          <p className="text-sm text-slate-400">
            Waiting for players to ready up (2–10 players). Host participates too!
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div className="flex items-center gap-2 rounded-2xl border border-violet-400/35 bg-violet-500/10 px-4 py-2">
            <span className="text-xs uppercase tracking-wider text-violet-200">Room Code</span>
            <span className="mono text-2xl font-bold tracking-[0.2em] text-white">{room.code}</span>
            <button
              className="rounded-lg p-1.5 text-violet-200 hover:bg-white/10"
              onClick={() => copy(room.code, 'code')}
              title="Copy room code"
            >
              {copied === 'code' ? <Check size={16} className="text-emerald-300" /> : <Copy size={16} />}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => copy(inviteLink, 'link')}>
              {copied === 'link' ? <Check size={14} className="text-emerald-300" /> : <Link2 size={14} />}
              {copied === 'link' ? 'Link copied!' : 'Copy Invite Link'}
            </Button>
            <Button size="sm" tone="danger" onClick={leave}>
              <LogOut size={14} /> Leave
            </Button>
          </div>
        </div>
      </div>

      <Notice tone="rose">{error}</Notice>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Players panel */}
        <section className="glass space-y-4 rounded-3xl p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Users size={18} className="text-sky-300" /> Players ({room.players.length}/10)
            </h2>
            <Badge tone={allReady ? 'green' : 'slate'}>
              {allReady ? 'All Ready!' : `${room.players.filter((p) => p.ready).length} ready`}
            </Badge>
          </div>

          <div className="space-y-2">
            {room.players.map((p) => (
              <motion.div
                layout
                key={p.userId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex items-center gap-3 rounded-2xl border p-3 transition ${
                  p.ready ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-white/10 bg-black/25'
                }`}
              >
                <div className="relative">
                  <Avatar color={p.avatar} name={p.username} className="h-10 w-10" />
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[#0c1226] ${
                      p.connected ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                    title={p.connected ? 'Online' : 'Disconnected'}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-semibold text-white">
                    <span className="truncate">{p.username}</span>
                    {p.userId === profile?.id && <span className="text-xs text-slate-400">(you)</span>}
                    {p.host && <Crown size={14} className="shrink-0 text-amber-300" />}
                  </div>
                  <div className="text-xs text-slate-400">
                    {p.connected ? 'Connected' : 'Reconnecting…'}
                  </div>
                </div>
                <Badge tone={p.ready ? 'green' : 'slate'}>{p.ready ? 'Ready' : 'Waiting'}</Badge>
              </motion.div>
            ))}
          </div>

          <div className="space-y-2 pt-2">
            <Button
              tone={me?.ready ? 'ghost' : 'emerald'}
              size="lg"
              className="w-full"
              onClick={toggleReady}
            >
              {me?.ready ? 'Unready' : 'I’m Ready'}
            </Button>

            {isHost ? (
              <Button
                tone="neon"
                size="lg"
                className="w-full"
                disabled={!allReady || busy}
                onClick={start}
              >
                <Swords size={18} />
                {busy
                  ? 'Starting Match…'
                  : room.players.length < 2
                    ? 'Need at least 2 players'
                    : !allReady
                      ? 'Waiting for everyone to ready up'
                      : 'Start Battle!'}
              </Button>
            ) : (
              <p className="text-center text-xs text-slate-400">
                Waiting for the host to start once everyone is ready.
              </p>
            )}
          </div>
        </section>

        {/* Host Settings panel */}
        <section className="glass space-y-4 rounded-3xl p-5 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Settings2 size={18} className="text-violet-300" /> Match Rules
            </h2>
            <div className="flex items-center gap-2">
              {!isHost && <Badge>Read-only (Host controls)</Badge>}
              <Button size="sm" onClick={() => setShowSettings((v) => !v)}>
                {showSettings ? 'Collapse' : 'Expand'}
              </Button>
            </div>
          </div>

          {showSettings && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Mode">
                  <select
                    className={inputClass}
                    disabled={!isHost}
                    value={room.settings.mode}
                    onChange={(e) => updateSetting({ mode: e.target.value })}
                  >
                    {MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Seconds / Question">
                  <input
                    className={inputClass}
                    type="number"
                    disabled={!isHost}
                    min={room.settings.mode === 'rapid' ? 10 : 5}
                    max={room.settings.mode === 'rapid' ? 15 : 120}
                    value={room.settings.timePerQuestion}
                    onChange={(e) => updateSetting({ timePerQuestion: Number(e.target.value) || 20 })}
                  />
                </Field>
                <Field label="Question Limit" hint="0 = all">
                  <input
                    className={inputClass}
                    type="number"
                    disabled={!isHost}
                    min={0}
                    max={100}
                    value={room.settings.questionCount || 0}
                    onChange={(e) => updateSetting({ questionCount: Number(e.target.value) || 0 })}
                  />
                </Field>
                <Field label="Reveal Delay (sec)">
                  <input
                    className={inputClass}
                    type="number"
                    disabled={!isHost}
                    min={2}
                    max={15}
                    value={room.settings.revealDelay || 5}
                    onChange={(e) => updateSetting({ revealDelay: Number(e.target.value) || 5 })}
                  />
                </Field>
                <Field label="Tie-Breaker">
                  <select
                    className={inputClass}
                    disabled={!isHost}
                    value={room.settings.tieBreak || 'sudden'}
                    onChange={(e) => updateSetting({ tieBreak: e.target.value })}
                  >
                    <option value="sudden">Sudden-death question</option>
                    <option value="draw">Declare draw</option>
                  </select>
                </Field>
                {room.settings.mode === 'survival' && (
                  <Field label="Lives">
                    <input
                      className={inputClass}
                      type="number"
                      disabled={!isHost}
                      min={1}
                      max={10}
                      value={room.settings.lives || 3}
                      onChange={(e) => updateSetting({ lives: Number(e.target.value) || 3 })}
                    />
                  </Field>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <Toggle
                  disabled={!isHost}
                  checked={Boolean(room.settings.powerUps)}
                  onChange={(v) => updateSetting({ powerUps: v })}
                  label="Power-ups"
                  description="Double XP, Shield, 50/50, +10s, AI Hint"
                />
                <Toggle
                  disabled={!isHost}
                  checked={Boolean(room.settings.negativeMarking)}
                  onChange={(v) => updateSetting({ negativeMarking: v })}
                  label="Negative Marking"
                  description={`${room.settings.scoring?.incorrect ?? -25} pts for wrong answers`}
                />
                <Toggle
                  disabled={!isHost}
                  checked={Boolean(room.settings.speedBonus)}
                  onChange={(v) => updateSetting({ speedBonus: v })}
                  label="Speed Bonus"
                  description={`+${room.settings.scoring?.perSecond ?? 5} pts per remaining second`}
                />
                <Toggle
                  disabled={!isHost}
                  checked={Boolean(room.settings.streakBonus)}
                  onChange={(v) => updateSetting({ streakBonus: v })}
                  label="Streak Bonus"
                  description={`+${room.settings.scoring?.streakBonus ?? 50} every ${room.settings.scoring?.streakEvery ?? 3} in a row`}
                />
                <Toggle
                  disabled={!isHost}
                  checked={Boolean(room.settings.fastestBonus)}
                  onChange={(v) => updateSetting({ fastestBonus: v })}
                  label="Fastest Correct Bonus"
                  description={`+${room.settings.scoring?.fastest ?? 20} pts for fastest right answer`}
                />
                <Toggle
                  disabled={!isHost}
                  checked={Boolean(room.settings.showExplanations)}
                  onChange={(v) => updateSetting({ showExplanations: v })}
                  label="Show Explanations"
                  description="Display rationale between rounds"
                />
                <Toggle
                  disabled={!isHost}
                  checked={Boolean(room.settings.shuffleQuestions)}
                  onChange={(v) => updateSetting({ shuffleQuestions: v })}
                  label="Shuffle Questions"
                  description="Randomize order before starting"
                />
                <Toggle
                  disabled={!isHost}
                  checked={Boolean(room.settings.shuffleOptions)}
                  onChange={(v) => updateSetting({ shuffleOptions: v })}
                  label="Shuffle Options"
                  description="Randomize option placement"
                />
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
