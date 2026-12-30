import { useEffect, useState } from 'react'
import { BarChart3, Flame, Target, Trophy } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { rankOf } from '../lib/format'
import { Notice, Spinner } from '../components/ui'

export default function AnalyticsPage() {
  const { profile } = useAuth()
  const [data, setData] = useState({ series: [], topics: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .analytics()
      .then((res) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const rank = rankOf(profile?.xp || 0)
  const chartSeries = data.series.map((row, idx) => ({
    ...row,
    label: `#${idx + 1}`,
  }))
  const avgAcc = chartSeries.length
    ? Math.round(chartSeries.reduce((sum, r) => sum + r.accuracy, 0) / chartSeries.length)
    : 0
  const bestScore = chartSeries.length ? Math.max(...chartSeries.map((r) => r.score)) : 0

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <BarChart3 size={24} className="text-emerald-300" /> Performance Analytics
        </h1>
        <p className="text-sm text-slate-400">Track accuracy, score progression, and topic mastery over time.</p>
      </div>
      <Notice tone="rose">{error}</Notice>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={Trophy} label="Current Rank" value={rank.name} sub={`${profile?.xp || 0} XP`} tint="text-amber-300" />
        <Kpi icon={Target} label="Average Accuracy" value={`${avgAcc}%`} sub={`${chartSeries.length} matches`} tint="text-sky-300" />
        <Kpi icon={BarChart3} label="Best Score" value={bestScore} sub="Single match peak" tint="text-emerald-300" />
        <Kpi icon={Flame} label="Daily Streak" value={`${profile?.streak || 0}d`} sub={`${profile?.wins || 0} wins`} tint="text-fuchsia-300" />
      </div>

      {loading ? (
        <Spinner label="Crunching your stats…" />
      ) : !chartSeries.length ? (
        <div className="glass rounded-3xl p-10 text-center text-slate-400">
          Finish a solo practice or multiplayer match to populate your analytics charts.
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="glass rounded-3xl p-5">
            <h2 className="mb-3 text-base font-semibold">Score Trend</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartSeries} margin={{ top: 10, right: 12, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{ background: '#0c1226', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12 }}
                  />
                  <Line type="monotone" dataKey="score" stroke="#a855f7" strokeWidth={3} dot={{ r: 4, fill: '#e879f9' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="glass rounded-3xl p-5">
            <h2 className="mb-3 text-base font-semibold">Accuracy Trend (%)</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartSeries} margin={{ top: 10, right: 12, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 12 }} unit="%" />
                  <Tooltip
                    contentStyle={{ background: '#0c1226', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12 }}
                  />
                  <Area type="monotone" dataKey="accuracy" stroke="#10b981" fill="rgba(16,185,129,0.22)" strokeWidth={2.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="glass rounded-3xl p-5 lg:col-span-2">
            <h2 className="mb-3 text-base font-semibold">Topic Mastery</h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.topics} margin={{ top: 10, right: 12, left: -10, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="topic" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 12 }} unit="%" />
                  <Tooltip
                    contentStyle={{ background: '#0c1226', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12 }}
                    formatter={(val, _name, item) => [`${val}% (${item.payload.correct}/${item.payload.total})`, 'Accuracy']}
                  />
                  <Bar dataKey="accuracy" fill="#38bdf8" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function Kpi({ icon: Icon, label, value, sub, tint }) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400">{label}</span>
        <Icon size={16} className={tint} />
      </div>
      <div className="mt-2 text-2xl font-bold text-white">{value}</div>
      <div className="text-xs text-slate-500">{sub}</div>
    </div>
  )
}
