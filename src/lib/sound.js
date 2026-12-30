let ctx

export function muted() {
  return localStorage.getItem('pw_mute') === '1'
}

export function setMuted(value) {
  localStorage.setItem('pw_mute', value ? '1' : '0')
}

function beep(freq, duration = 0.16, type = 'sine', volume = 0.045, delay = 0) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return
  ctx = ctx || new AudioCtx()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  const now = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export function tone(kind) {
  if (muted()) return
  if (kind === 'ok') {
    beep(587.33, 0.12, 'triangle', 0.05, 0)
    beep(880, 0.2, 'triangle', 0.05, 0.09)
  } else if (kind === 'bad') {
    beep(240, 0.15, 'sawtooth', 0.035, 0)
    beep(175, 0.22, 'sawtooth', 0.035, 0.1)
  } else if (kind === 'tick') {
    beep(740, 0.06, 'sine', 0.025, 0)
  } else if (kind === 'power') {
    beep(523.25, 0.1, 'sine', 0.045, 0)
    beep(659.25, 0.1, 'sine', 0.045, 0.06)
    beep(1046.5, 0.18, 'triangle', 0.05, 0.12)
  } else if (kind === 'win') {
    beep(523.25, 0.14, 'triangle', 0.05, 0)
    beep(659.25, 0.14, 'triangle', 0.05, 0.11)
    beep(783.99, 0.14, 'triangle', 0.05, 0.22)
    beep(1046.5, 0.35, 'triangle', 0.055, 0.33)
  } else if (kind === 'join') {
    beep(440, 0.09, 'sine', 0.035, 0)
    beep(554.37, 0.12, 'sine', 0.035, 0.07)
  } else {
    beep(440, 0.12, 'sine', 0.035, 0)
  }
}
