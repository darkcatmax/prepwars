import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  History,
  House,
  Library,
  Loader2,
  LogOut,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { rankOf } from '../lib/format'
import { muted, setMuted } from '../lib/sound'

export const AVATAR_KEYS = ['violet', 'blue', 'green', 'amber', 'rose', 'cyan']

const AVATARS = {
  violet: 'from-fuchsia-500 to-violet-700',
  blue: 'from-sky-400 to-blue-700',
  green: 'from-emerald-400 to-teal-700',
  amber: 'from-amber-300 to-orange-600',
  rose: 'from-rose-400 to-pink-700',
  cyan: 'from-cyan-300 to-sky-600',
}

export function Avatar({ color = 'violet', name = '?', className = 'h-10 w-10', ring = '' }) {
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br text-sm font-bold text-white shadow-inner ${AVATARS[color] || AVATARS.violet} ${ring} ${className}`}
    >
      {(name || '?').slice(0, 1).toUpperCase()}
    </div>
  )
}

export function Button({ children, tone = 'ghost', size = 'md', className = '', ...props }) {
  const tones = {
    neon: 'neon font-semibold',
    ghost: 'border border-white/10 bg-white/5 text-slate-100 hover:bg-white/10 hover:border-white/20 transition',
    emerald: 'border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 transition font-medium',
    blue: 'border border-sky-400/35 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 transition font-medium',
    danger: 'border border-rose-400/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20 transition',
    amber: 'border border-amber-400/40 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25 transition',
  }
  const sizes = {
    sm: 'rounded-lg px-3 py-1.5 text-xs',
    md: 'rounded-xl px-4 py-2.5 text-sm',
    lg: 'rounded-2xl px-6 py-3 text-base',
  }
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 ${sizes[size]} ${tones[tone] || tones.ghost} disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export function Badge({ children, tone = 'slate', className = '' }) {
  const map = {
    slate: 'border-white/10 bg-white/5 text-slate-300',
    violet: 'border-violet-400/35 bg-violet-500/15 text-violet-200',
    blue: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
    green: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
    amber: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
    rose: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${map[tone] || map.slate} ${className}`}>
      {children}
    </span>
  )
}

export function Field({ label, hint, children }) {
  return (
    <label className="block text-sm">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="font-medium text-slate-300">{label}</span>
        {hint && <span className="text-xs text-slate-500">{hint}</span>}
      </div>
      {children}
    </label>
  )
}

export function Toggle({ checked, onChange, label, description, disabled = false }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
        checked ? 'border-emerald-400/35 bg-emerald-500/10' : 'border-white/10 bg-black/25 hover:border-white/20'
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-100">{label}</div>
        {description && <div className="text-xs text-slate-400">{description}</div>}
      </div>
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? 'bg-emerald-500' : 'bg-white/15'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
            checked ? 'left-5.5' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  )
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-400">
      <Loader2 size={24} className="animate-spin text-sky-400" />
      <span className="text-sm">{label}</span>
    </div>
  )
}

export const inputClass =
  'w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2.5 text-sm text-slate-100 outline-none ring-violet-400/60 placeholder:text-slate-500 transition focus:border-violet-400/50 focus:ring-2'

const CODE_KEYWORDS = new Set([
  'def', 'return', 'if', 'elif', 'else', 'for', 'while', 'class', 'import', 'from', 'in', 'not', 'and', 'or', 'as', 'with', 'lambda', 'yield', 'try', 'except', 'finally', 'pass', 'break', 'continue', 'None', 'True', 'False', 'print',
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS', 'ON', 'GROUP', 'BY', 'ORDER', 'HAVING', 'AS', 'AND', 'OR', 'NOT', 'NULL', 'IS', 'OVER', 'PARTITION', 'DESC', 'ASC', 'LIMIT', 'INSERT', 'UPDATE', 'DELETE', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX',
  'const', 'let', 'var', 'function', 'async', 'await', 'export', 'default', 'new', 'this', 'typeof', 'instanceof', 'true', 'false', 'null', 'undefined',
  'public', 'private', 'protected', 'static', 'void', 'int', 'long', 'double', 'float', 'boolean', 'bool', 'String', 'char', 'extends', 'implements', 'throws',
])

function tokenizeCode(code) {
  const tokenRegex = /(#[^\n]*|\/\/[^\n]*|--[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g
  const parts = []
  let lastIndex = 0
  let match
  while ((match = tokenRegex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'plain', text: code.slice(lastIndex, match.index) })
    }
    const text = match[0]
    if (text.startsWith('#') || text.startsWith('//') || text.startsWith('--')) {
      parts.push({ type: 'comment', text })
    } else if (text.startsWith('"') || text.startsWith("'")) {
      parts.push({ type: 'string', text })
    } else if (/^\d/.test(text)) {
      parts.push({ type: 'number', text })
    } else if (CODE_KEYWORDS.has(text) || CODE_KEYWORDS.has(text.toUpperCase()) && text === text.toUpperCase() && text.length >= 2) {
      parts.push({ type: 'keyword', text })
    } else {
      parts.push({ type: 'plain', text })
    }
    lastIndex = match.index + text.length
  }
  if (lastIndex < code.length) parts.push({ type: 'plain', text: code.slice(lastIndex) })
  return parts
}

export function CodeBlock({ code, className = '' }) {
  const tokens = useMemo(() => (code ? tokenizeCode(code) : []), [code])
  if (!code) return null
  return (
    <pre className={`mono overflow-x-auto rounded-2xl border border-white/10 bg-[#050814]/90 p-4 text-sm leading-6 text-slate-100 ${className}`}>
      <code>
        {tokens.map((tok, i) => {
          if (tok.type === 'comment') return <span key={i} className="text-slate-500 italic">{tok.text}</span>
          if (tok.type === 'string') return <span key={i} className="text-emerald-300">{tok.text}</span>
          if (tok.type === 'number') return <span key={i} className="text-amber-300">{tok.text}</span>
          if (tok.type === 'keyword') return <span key={i} className="text-sky-300 font-medium">{tok.text}</span>
          return <span key={i}>{tok.text}</span>
        })}
      </code>
    </pre>
  )
}

export function Notice({ children, tone = 'amber' }) {
  if (!children) return null
  const styles = {
    amber: 'border-amber-300/30 bg-amber-400/10 text-amber-100',
    green: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100',
    rose: 'border-rose-400/35 bg-rose-500/10 text-rose-100',
    blue: 'border-sky-400/35 bg-sky-500/10 text-sky-100',
  }
  return <div className={`rounded-xl border px-3.5 py-2.5 text-sm ${styles[tone] || styles.amber}`}>{children}</div>
}

export function difficultyTone(difficulty) {
  if (difficulty === 'easy') return 'green'
  if (difficulty === 'hard') return 'rose'
  return 'amber'
}

const links = [
  ['/', 'Home', House],
  ['/generate', 'AI Studio', Sparkles],
  ['/library', 'Library', Library],
  ['/leaderboard', 'Ranks', Trophy],
  ['/history', 'History', History],
  ['/analytics', 'Stats', BarChart3],
]

export function Shell({ children }) {
  const { profile, logout } = useAuth()
  const navigate = useNavigate()
  const [quiet, setQuiet] = useState(muted())
  const rank = rankOf(profile?.xp || 0)

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070b16]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <button
            className="flex items-center gap-2.5 font-bold tracking-tight transition hover:opacity-90"
            onClick={() => navigate('/')}
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-fuchsia-500 via-violet-600 to-sky-500 shadow-lg shadow-violet-600/30">
              <Swords size={18} />
            </span>
            <span className="text-base">
              Prep<span className="neon-text">Wars</span>
            </span>
          </button>

          <nav className="ml-3 hidden items-center gap-1 md:flex">
            {links.map(([to, label, Icon]) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition ${
                    isActive
                      ? 'bg-white/12 text-white shadow-inner'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon size={15} /> {label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <button
              className="rounded-lg border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              aria-label={quiet ? 'Unmute' : 'Mute'}
              title={quiet ? 'Unmute sounds' : 'Mute sounds'}
              onClick={() => {
                setMuted(!quiet)
                setQuiet(!quiet)
              }}
            >
              {quiet ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pr-3 pl-1 transition hover:border-white/20 hover:bg-white/10"
              onClick={() => navigate('/profile')}
            >
              <Avatar color={profile?.avatar} name={profile?.username} className="h-8 w-8" />
              <span className="hidden text-left text-xs sm:block">
                <span className="block font-semibold text-white">{profile?.username}</span>
                <span className="text-slate-400">
                  {rank.name} · {profile?.xp || 0} XP
                </span>
              </span>
            </button>
            <button
              className="rounded-lg p-2 text-slate-400 transition hover:bg-white/5 hover:text-rose-300"
              aria-label="Log out"
              title="Log out"
              onClick={() => {
                logout()
                navigate('/login')
              }}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:hidden">
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                  isActive ? 'bg-white/15 text-white' : 'text-slate-400'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  )
}

export function useCountdown(endsAt, serverNow) {
  const skew = useRef(0)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (serverNow) skew.current = Date.now() - serverNow
  }, [serverNow])
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 120)
    return () => clearInterval(id)
  }, [])
  return Math.max(0, (endsAt || 0) - (now - skew.current))
}
