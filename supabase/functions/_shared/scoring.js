/** Points for one response. Pure function — used by the local server and Edge Functions. */

export const DEFAULT_SCORING = {
  correct: 100,
  perSecond: 5,
  incorrect: -25,
  streakEvery: 3,
  streakBonus: 50,
  fastest: 20,
}

/**
 * @param {object} args
 * @param {boolean} args.correct
 * @param {number|null} args.timeMs null when unanswered
 * @param {number} args.timeLimitMs
 * @param {object} args.settings
 * @param {number} args.streakBefore
 * @param {boolean} args.isFastest
 * @param {boolean} args.armDouble
 * @param {boolean} args.armShield
 */
export function scoreAnswer({
  correct,
  timeMs,
  timeLimitMs,
  settings,
  streakBefore,
  isFastest,
  armDouble,
  armShield,
}) {
  const rules = { ...DEFAULT_SCORING, ...(settings.scoring || {}) }

  if (timeMs == null) {
    return {
      points: 0,
      streak: 0,
      breakdown: { base: 0, speed: 0, fastest: 0, streak: 0, doubled: false, shielded: false, reason: 'unanswered' },
    }
  }

  if (!correct) {
    const penalty = settings.negativeMarking && !armShield ? rules.incorrect : 0
    return {
      points: penalty,
      streak: 0,
      breakdown: {
        base: penalty,
        speed: 0,
        fastest: 0,
        streak: 0,
        doubled: false,
        shielded: Boolean(armShield && settings.negativeMarking),
        reason: 'wrong',
      },
    }
  }

  const remainingSec = Math.max(0, Math.floor((timeLimitMs - timeMs) / 1000))
  const speed = settings.speedBonus ? remainingSec * rules.perSecond : 0
  const fastest = settings.fastestBonus && isFastest ? rules.fastest : 0
  const nextStreak = streakBefore + 1
  const streakBonus =
    settings.streakBonus && rules.streakEvery > 0 && nextStreak % rules.streakEvery === 0
      ? rules.streakBonus
      : 0
  let points = rules.correct + speed + fastest + streakBonus
  if (armDouble) points *= 2

  return {
    points,
    streak: nextStreak,
    breakdown: {
      base: rules.correct,
      speed,
      fastest,
      streak: streakBonus,
      doubled: Boolean(armDouble),
      shielded: false,
      reason: 'correct',
    },
  }
}
