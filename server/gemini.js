function parseJson(text) {
  const trimmed = String(text || '').trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/, '')
  try {
    return JSON.parse(trimmed)
  } catch {
    const start = trimmed.indexOf('{')
    const end = trimmed.lastIndexOf('}')
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1))
    const a = trimmed.indexOf('[')
    const b = trimmed.lastIndexOf(']')
    if (a >= 0 && b > a) return JSON.parse(trimmed.slice(a, b + 1))
    throw new Error('Gemini returned text that was not valid JSON')
  }
}

async function callModel(model, key, parts) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.6, responseMimeType: 'application/json' },
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message = data.error?.message || `Gemini request failed (${res.status})`
    const error = new Error(message)
    error.status = res.status
    throw error
  }
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
  return parseJson(text)
}

export async function geminiJSON(prompt, images = []) {
  const key = process.env.GEMINI_API_KEY
  if (!key) {
    const error = new Error('Add GEMINI_API_KEY to the .env file in the project root. Manual quizzes and imports still work.')
    error.code = 'NO_KEY'
    error.status = 503
    throw error
  }
  const preferred = process.env.GEMINI_MODEL
  const models = [...new Set([preferred, 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean))]
  const parts = [{ text: prompt }]
  for (const image of images.slice(0, 4)) {
    parts.push({ inline_data: { mime_type: image.mime || 'image/png', data: image.data } })
  }
  let last = null
  for (const model of models) {
    try {
      return await callModel(model, key, parts)
    } catch (error) {
      last = error
      const missing = error.status === 404 || /not found|unknown model/i.test(error.message || '')
      if (!missing) throw error
    }
  }
  throw last || new Error('Gemini request failed')
}
