/** Auto-push delay helpers — shared by main process + Settings UI. */

export const AUTO_PUSH_DELAY_OPTIONS_SECONDS = [5, 15, 30, 60, 120] as const

export type AutoPushDelaySeconds = (typeof AUTO_PUSH_DELAY_OPTIONS_SECONDS)[number]

export const DEFAULT_AUTO_PUSH_DELAY_SECONDS: AutoPushDelaySeconds = 15

const MIN_DELAY = AUTO_PUSH_DELAY_OPTIONS_SECONDS[0]
const MAX_DELAY = AUTO_PUSH_DELAY_OPTIONS_SECONDS[AUTO_PUSH_DELAY_OPTIONS_SECONDS.length - 1]

/** Clamp / coerce a stored setting to a supported delay (seconds). */
export function resolveAutoPushDelaySeconds(raw: unknown): AutoPushDelaySeconds {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN
  if (!Number.isFinite(n)) return DEFAULT_AUTO_PUSH_DELAY_SECONDS
  const rounded = Math.round(n)
  if (rounded < MIN_DELAY) return MIN_DELAY
  if (rounded > MAX_DELAY) return MAX_DELAY
  const exact = AUTO_PUSH_DELAY_OPTIONS_SECONDS.find((o) => o === rounded)
  if (exact !== undefined) return exact
  // Nearest option
  let best: AutoPushDelaySeconds = DEFAULT_AUTO_PUSH_DELAY_SECONDS
  let bestDist = Number.POSITIVE_INFINITY
  for (const o of AUTO_PUSH_DELAY_OPTIONS_SECONDS) {
    const d = Math.abs(o - rounded)
    if (d < bestDist) {
      best = o
      bestDist = d
    }
  }
  return best
}

export function formatAutoPushDelayLabel(seconds: number): string {
  if (seconds < 60) return `${seconds} seconds`
  const minutes = seconds / 60
  return minutes === 1 ? '1 minute' : `${minutes} minutes`
}
