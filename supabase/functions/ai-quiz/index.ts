// Supabase Edge Function: ai-quiz
// Securely holds GEMINI_API_KEY on the server, enforces rate limits, and validates AI outputs.
// Deploy: supabase functions deploy ai-quiz
// Secret: supabase secrets set GEMINI_API_KEY=your_key

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { parseQuizText, validateQuestionList } from '../_shared/validate.js'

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

async function callGemini(prompt: string, images: Array<{ mime: string; data: string }> = []) {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw Object.assign(new Error('GEMINI_API_KEY secret is not configured.'), { status: 503 })
  const preferred = Deno.env.get('GEMINI_MODEL')
  const models = [...new Set([preferred, 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean))]
  const parts: Array<Record<string, unknown>> = [{ text: prompt }]
  for (const img of images.slice(0, 4)) {
    parts.push({ inline_data: { mime_type: img.mime || 'image/png', data: img.data } })
  }
  let lastError: Error | null = null
  for (const model of models) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature: 0.6, responseMimeType: 'application/json' },
        }),
      },
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      lastError = new Error(data.error?.message || `Gemini error (${res.status})`)
      if (res.status === 404) continue
      throw lastError
    }
    const text = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || ''
    return JSON.parse(text.replace(/^```json\s*/i, '').replace(/```$/, '').trim())
  }
  throw lastError || new Error('Gemini request failed')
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

    const body = await req.json()
    const action = body.action || 'generate'

    // Rate limit: 12 AI calls per hour
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const { count } = await supabase
      .from('ai_usage')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', hourAgo)
    if ((count || 0) >= 12) return json({ error: 'AI rate limit reached (12/hour).' }, 429)

    if (action === 'parse') {
      const local = parseQuizText(body.text || '')
      if (local.questions.length > 0) return json(local)
      await supabase.from('ai_usage').insert({ user_id: userId, action: 'parse' })
      const data = await callGemini(
        `Extract quiz questions as JSON {"questions":[...]} from:\n${String(body.text || '').slice(0, 28000)}`,
      )
      return json(validateQuestionList(Array.isArray(data) ? data : data.questions || []))
    }

    if (action === 'hint') {
      await supabase.from('ai_usage').insert({ user_id: userId, action: 'hint' })
      const data = await callGemini(
        `Give a concise hint without revealing the answer. Question: ${body.prompt}\n${body.code || ''}\nReturn JSON {"hint":"..."}`,
      )
      return json({ hint: data.hint || 'Eliminate contradictory options carefully.' })
    }

    if (action === 'analyze') {
      await supabase.from('ai_usage').insert({ user_id: userId, action: 'analyze' })
      const data = await callGemini(
        `Give concise interview coaching as JSON {"feedback":"...","nextQuiz":"..."}. Facts: ${JSON.stringify(body.summary || {})}`,
      )
      return json({ feedback: data.feedback, nextQuiz: data.nextQuiz })
    }

    await supabase.from('ai_usage').insert({ user_id: userId, action: 'generate' })
    const countReq = Math.max(1, Math.min(100, Number(body.count) || 5))
    const prompt = `Create ${countReq} original technical-interview questions and return JSON {"questions":[...]}.
Difficulty: ${body.difficulty || 'mixed'}. Subject: ${body.subject || 'General'}. Topic: ${body.topic || 'General'}.
Type: ${body.questionType || 'mixed'}. Language: ${body.language || 'unspecified'}. Time: ${body.timePerQuestion || 20}s.
Instructions: ${body.prompt || 'None'}.
${body.strictSource ? 'STRICT SOURCE ONLY: use only the provided source text.' : ''}
${body.sourceText ? `SOURCE:\n${String(body.sourceText).slice(0, 28000)}` : ''}`

    const raw = await callGemini(prompt, body.images || [])
    const validated = validateQuestionList(Array.isArray(raw) ? raw : raw.questions || [], {
      forcedDifficulty: body.difficulty !== 'mixed' ? body.difficulty : null,
    })
    return json(validated)
  } catch (err) {
    const status = (err as { status?: number }).status || 500
    return json({ error: (err as Error).message || 'Server error' }, status)
  }
})
