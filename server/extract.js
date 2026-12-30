import JSZip from 'jszip'
import mammoth from 'mammoth'

function decodeXml(value) {
  return String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function colIndex(letters) {
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export function extractPdfText(buffer) {
  const raw = buffer.toString('latin1')
  const parts = []
  const re = /\((?:\\[nrtbf()\\]|\\[0-7]{1,3}|[^\\)]){2,}\)/g
  let match
  while ((match = re.exec(raw))) {
    const text = match[0]
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '')
      .replace(/\\t/g, ' ')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\')
    if (/[A-Za-z]{3}/.test(text)) parts.push(text)
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

async function pptxText(buffer) {
  const zip = await JSZip.loadAsync(buffer)
  const chunks = []
  const names = Object.keys(zip.files).filter((name) => /ppt\/slides\/slide\d+\.xml$/.test(name))
  for (const name of names) {
    const xml = await zip.files[name].async('string')
    const bits = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXml(m[1]))
    if (bits.length) chunks.push(bits.join(' '))
  }
  return chunks.join('\n')
}

export async function xlsxToCsv(buffer) {
  const zip = await JSZip.loadAsync(buffer)
  const sharedXml = await zip.file('xl/sharedStrings.xml')?.async('string')
  const strings = []
  if (sharedXml) {
    for (const si of sharedXml.matchAll(/<si[\s\S]*?<\/si>/g)) {
      const texts = [...si[0].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1]))
      strings.push(texts.join(''))
    }
  }
  const sheet = await zip.file('xl/worksheets/sheet1.xml')?.async('string')
  if (!sheet) return ''
  const rows = []
  for (const row of sheet.matchAll(/<row[\s\S]*?<\/row>/g)) {
    const cells = []
    for (const cell of row[0].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
      const ref = /r="([A-Z]+)/.exec(cell[1])
      const col = ref ? colIndex(ref[1]) : cells.length
      const type = /t="([^"]+)"/.exec(cell[1])?.[1]
      let value = /<v>([\s\S]*?)<\/v>/.exec(cell[2])?.[1] ?? ''
      if (type === 's') value = strings[Number(value)] || ''
      if (type === 'inlineStr') {
        value = [...cell[2].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => decodeXml(m[1])).join('')
      }
      cells[col] = String(value).replace(/"/g, '""')
    }
    rows.push(cells.map((c) => `"${c ?? ''}"`).join(','))
  }
  return rows.join('\n')
}

export async function extractUpload({ filename = '', mime = '', base64 }) {
  if (!base64) return { text: '', images: [] }
  const buffer = Buffer.from(base64, 'base64')
  if (buffer.length > 8 * 1024 * 1024) {
    throw Object.assign(new Error('File is larger than 8 MB'), { status: 400 })
  }
  const name = filename.toLowerCase()
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(name)) {
    return { text: '', images: [{ mime: mime || 'image/png', data: base64 }] }
  }
  if (name.endsWith('.txt') || mime.startsWith('text/')) return { text: buffer.toString('utf8'), images: [] }
  if (name.endsWith('.csv')) return { text: buffer.toString('utf8'), images: [] }
  if (name.endsWith('.json')) return { text: buffer.toString('utf8'), images: [] }
  if (name.endsWith('.docx')) {
    const result = await mammoth.extractRawText({ buffer })
    return { text: result.value || '', images: [] }
  }
  if (name.endsWith('.pptx')) return { text: await pptxText(buffer), images: [] }
  if (name.endsWith('.xlsx')) return { text: await xlsxToCsv(buffer), images: [] }
  if (name.endsWith('.pdf') || mime === 'application/pdf') {
    const text = extractPdfText(buffer)
    if (!text) {
      throw Object.assign(new Error('Could not read text from this PDF. Paste the notes, or upload screenshots for Gemini to read.'), { status: 400 })
    }
    return { text, images: [] }
  }
  throw Object.assign(new Error('Upload a PDF, DOCX, PPTX, XLSX, CSV, JSON, TXT, or image.'), { status: 400 })
}
