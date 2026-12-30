import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Swords } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { Button, Field, inputClass, Notice } from '../components/ui'

export default function AuthPage() {
  const { enter, profile } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next') || '/'
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ email: '', password: '', username: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (profile) navigate(next, { replace: true })
  }, [profile, next, navigate])

  function set(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = mode === 'signup'
        ? await api.signup(form)
        : await api.login({ email: form.email, password: form.password })
      await enter(result)
      navigate(next)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function guest() {
    setBusy(true)
    setError('')
    try {
      const result = await api.guest({ username: form.username || undefined })
      await enter(result)
      navigate(next)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    if (!supabase) {
      setError('Google login needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. Email and guest login work without them.')
      return
    }
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    })
    if (authError) setError(authError.message)
  }

  return (
    <div className="mx-auto grid min-h-screen max-w-5xl items-center gap-10 px-4 py-10 md:grid-cols-2">
      <div>
        <div className="mb-4 flex items-center gap-3 text-2xl font-bold">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-sky-500"><Swords /></span>
          PrepWars
        </div>
        <h1 className="text-4xl font-semibold tracking-tight">Study like it is a ranked match.</h1>
        <p className="mt-4 max-w-md text-slate-300">Private rooms, a shared clock, and quizzes you write yourself or generate for placement prep. Your friends see the same question at the same time.</p>
      </div>
      <form className="glass space-y-4 rounded-3xl p-6" onSubmit={submit}>
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-black/30 p-1 text-sm">
          {['login', 'signup'].map((item) => (
            <button key={item} type="button" className={`rounded-lg py-2 ${mode === item ? 'bg-white/15' : 'text-slate-400'}`} onClick={() => setMode(item)}>
              {item === 'login' ? 'Email login' : 'Create account'}
            </button>
          ))}
        </div>
        {mode === 'signup' && (
          <Field label="Username">
            <input className={inputClass} value={form.username} onChange={(e) => set('username', e.target.value)} placeholder="ada_bytes" required />
          </Field>
        )}
        <Field label="Email">
          <input className={inputClass} type="email" value={form.email} onChange={(e) => set('email', e.target.value)} required />
        </Field>
        <Field label="Password">
          <input className={inputClass} type="password" value={form.password} onChange={(e) => set('password', e.target.value)} minLength={6} required />
        </Field>
        <Notice>{error}</Notice>
        <Button tone="neon" className="w-full" disabled={busy}>{busy ? 'Working…' : mode === 'login' ? 'Enter the arena' : 'Create account'}</Button>
        <Button type="button" className="w-full" onClick={google}>Continue with Google</Button>
        <div className="border-t border-white/10 pt-4">
          <Field label="Guest username (optional)">
            <input className={inputClass} value={mode === 'signup' ? '' : form.username} onChange={(e) => set('username', e.target.value)} placeholder="auto if empty" />
          </Field>
          <Button type="button" className="mt-3 w-full" onClick={guest} disabled={busy}>Play as guest</Button>
        </div>
      </form>
    </div>
  )
}

export function GoogleCallback() {
  const { enter } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) {
      setError('Supabase is not configured in this build.')
      return
    }
    supabase.auth.getSession().then(async ({ data, error: sessionError }) => {
      if (sessionError || !data.session?.user?.email) {
        setError(sessionError?.message || 'Google did not return an email.')
        return
      }
      const user = data.session.user
      try {
        const result = await api.google({
          email: user.email,
          username: user.user_metadata?.full_name || user.user_metadata?.name || user.email.split('@')[0],
          providerId: user.id,
        })
        await enter(result)
        navigate(params.get('next') || '/', { replace: true })
      } catch (err) {
        setError(err.message)
      }
    })
  }, [enter, navigate, params])

  return <div className="grid min-h-screen place-items-center px-4"><Notice>{error || 'Signing you in with Google…'}</Notice></div>
}
