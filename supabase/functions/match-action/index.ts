// Supabase Edge Function: match-action
// Server-authoritative multiplayer engine using the shared game-core.js & scoring.js logic.
// Deploy: supabase functions deploy match-action

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  advance,
  createMatchState,
  submitAnswer,
  submitWager,
  tick,
  usePowerup,
  viewMatch,
} from '../_shared/game-core.js'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || ''
    const { data: userData, error: authErr } = await supabase.auth.getUser(token)
    if (authErr || !userData.user) return json({ error: 'Unauthorized' }, 401)
    const userId = userData.user.id

    const { action, roomId, matchId, selected, amount, kind } = await req.json()

    if (action === 'start') {
      const { data: room } = await supabase.from('rooms').select('*').eq('id', roomId).single()
      if (!room || room.host_id !== userId) return json({ error: 'Only the host can start' }, 403)
      const { data: members } = await supabase
        .from('room_players')
        .select('user_id, ready, profiles(*)')
        .eq('room_id', roomId)
      if (!members || members.length < 2) return json({ error: 'Need at least 2 players' }, 400)
      if (members.some((m) => !m.ready)) return json({ error: 'Everyone must be ready' }, 400)

      const { data: qs } = await supabase
        .from('questions')
        .select('*, answer_keys(*)')
        .eq('quiz_id', room.quiz_id)
        .order('order_index')
      const playable = (qs || [])
        .filter((q) => q.answer_keys?.correct != null)
        .map((q) => ({
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          code: q.code,
          image: q.image,
          options: q.options,
          difficulty: q.difficulty,
          topic: q.topic,
          timeLimit: q.time_limit,
          correct: q.answer_keys.correct,
          explanation: q.answer_keys.explanation || '',
        }))

      const newMatchId = crypto.randomUUID()
      const { data: quiz } = await supabase.from('quizzes').select('title').eq('id', room.quiz_id).single()
      const state = createMatchState({
        id: newMatchId,
        roomId,
        quizTitle: quiz?.title || 'Quiz',
        players: members.map((m) => ({
          userId: m.user_id,
          username: m.profiles.username,
          avatar: m.profiles.avatar,
          coins: m.profiles.coins,
          xp: m.profiles.xp,
          matchesPlayed: m.profiles.matches_played,
          wins: m.profiles.wins,
        })),
        questions: playable,
        settings: room.settings,
        now: Date.now(),
      })

      await supabase.from('matches').insert({
        id: newMatchId,
        room_id: roomId,
        quiz_id: room.quiz_id,
        status: 'live',
        phase: state.phase,
        phase_ends_at: new Date(state.phaseEndsAt).toISOString(),
        settings: state.settings,
        state,
      })
      await supabase.from('rooms').update({ status: 'live' }).eq('id', roomId)
      return json({ matchId: newMatchId, match: viewMatch(state, userId, Date.now()) })
    }

    const { data: row } = await supabase.from('matches').select('*').eq('id', matchId).single()
    if (!row) return json({ error: 'Match not found' }, 404)
    let result
    if (action === 'answer') result = submitAnswer(row.state, userId, selected, Date.now())
    else if (action === 'wager') result = submitWager(row.state, userId, amount, Date.now())
    else if (action === 'powerup') result = usePowerup(row.state, userId, kind, Date.now())
    else if (action === 'advance') result = advance(row.state, Date.now())
    else if (action === 'tick') result = tick(row.state, Date.now())
    else if (action === 'view') return json({ match: viewMatch(row.state, userId, Date.now()) })
    else return json({ error: 'Unknown action' }, 400)

    if (result.error) return json({ error: result.error }, 400)
    if (result.changed) {
      await supabase
        .from('matches')
        .update({
          status: result.state.status,
          phase: result.state.phase,
          phase_ends_at: new Date(result.state.phaseEndsAt).toISOString(),
          current_index: result.state.index,
          state: result.state,
          winner_id: result.state.winnerId,
          is_draw: result.state.draw,
          finished_at: result.state.finishedAt ? new Date(result.state.finishedAt).toISOString() : null,
        })
        .eq('id', matchId)

      if (result.state.status === 'finished' && !row.state.xpApplied) {
        for (const p of result.state.players) {
          await supabase.from('match_results').upsert({
            match_id: matchId,
            user_id: p.userId,
            score: p.score,
            place: p.place,
            correct: p.correct,
            wrong: p.wrong,
            unanswered: p.unanswered,
            accuracy: p.accuracy,
            avg_time_ms: p.avgTimeMs,
            fastest_ms: p.fastestMs,
            longest_streak: p.longestStreak,
            xp_earned: p.xpEarned,
            topic_stats: p.topicStats,
            mode: result.state.settings.mode,
            quiz_title: result.state.quizTitle,
            is_draw: result.state.draw,
            winner_id: result.state.winnerId,
          })
        }
      }
    }

    return json({ match: viewMatch(result.state, userId, Date.now()) })
  } catch (err) {
    return json({ error: (err as Error).message || 'Server error' }, 500)
  }
})
