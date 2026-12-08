/**
 * Parse a version / tag into numeric parts (leading `v` optional).
 * Prefers the core `X.Y.Z` before any prerelease suffix.
 */
export function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = raw.trim().replace(/^v/i, '')
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(cleaned)
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/** True when `candidate` is a higher X.Y.Z than `current` (prerelease suffix ignored). */
export function isNewerVersion(current: string, candidate: string): boolean {
  const a = parseSemver(current)
  const b = parseSemver(candidate)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) {
    if (b[i]! > a[i]!) return true
    if (b[i]! < a[i]!) return false
  }
  return false
}
