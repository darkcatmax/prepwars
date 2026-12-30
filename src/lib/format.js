export const RANKS = [
  { name: 'Bronze', min: 0 },
  { name: 'Silver', min: 500 },
  { name: 'Gold', min: 1000 },
  { name: 'Platinum', min: 2000 },
  { name: 'Diamond', min: 3000 },
  { name: 'Master', min: 5000 },
  { name: 'Grandmaster', min: 10000 },
]

export function rankOf(xp = 0) {
  let current = RANKS[0]
  for (const rank of RANKS) if (xp >= rank.min) current = rank
  const index = RANKS.indexOf(current)
  const next = RANKS[index + 1]
  const span = next ? next.min - current.min : 1
  const progress = next ? Math.min(1, (xp - current.min) / span) : 1
  return { ...current, next: next?.name || null, progress, level: Math.floor(xp / 100) + 1 }
}

export function pct(value) {
  return `${Math.round((value || 0) * 100)}%`
}

export function ms(value) {
  if (value == null) return '—'
  return `${(value / 1000).toFixed(1)}s`
}

export const MODES = [
  { id: 'classic', name: 'Classic Battle', blurb: 'Same questions, same clock.' },
  { id: 'rapid', name: 'Rapid Fire', blurb: '10–15 seconds each.' },
  { id: 'survival', name: 'Survival', blurb: 'Three lives. A miss costs one.' },
  { id: 'code', name: 'Code Prediction', blurb: 'Output-prediction questions only.' },
  { id: 'bug', name: 'Bug Hunter', blurb: 'Find the defect in the snippet.' },
  { id: 'auction', name: 'Knowledge Auction', blurb: 'Wager coins, then answer.' },
  { id: 'custom', name: 'Custom Battle', blurb: 'Host sets every rule.' },
]

export const QUESTION_TYPES = [
  ['mcq', 'Multiple choice'],
  ['multi', 'Multiple select'],
  ['tf', 'True or false'],
  ['fill', 'Fill in the blank'],
  ['code_output', 'Code output'],
  ['debug', 'Debugging'],
  ['sql', 'SQL'],
  ['scenario', 'Scenario'],
  ['aptitude', 'Aptitude'],
]

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read that image'))
    reader.readAsDataURL(file)
  })
}
