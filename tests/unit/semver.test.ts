import { describe, expect, it } from 'vitest'
import { isNewerVersion, parseSemver } from '../../shared/semver'

describe('semver helpers', () => {
  it('parses versions with optional v prefix', () => {
    expect(parseSemver('1.2.3')).toEqual([1, 2, 3])
    expect(parseSemver('v1.2.3')).toEqual([1, 2, 3])
    expect(parseSemver('1.2.3-beta.1')).toEqual([1, 2, 3])
    expect(parseSemver('nope')).toBeNull()
  })

  it('detects newer releases', () => {
    expect(isNewerVersion('1.2.3', '1.2.4')).toBe(true)
    expect(isNewerVersion('1.2.3', 'v1.3.0')).toBe(true)
    expect(isNewerVersion('1.2.3', '2.0.0')).toBe(true)
    expect(isNewerVersion('1.2.3', '1.2.3')).toBe(false)
    expect(isNewerVersion('1.2.3', '1.2.2')).toBe(false)
    expect(isNewerVersion('1.2.3', 'v1.2.3-beta.9')).toBe(false)
  })
})
