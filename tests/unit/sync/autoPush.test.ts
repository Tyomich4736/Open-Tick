import { describe, expect, it } from 'vitest'
import {
  AUTO_PUSH_DELAY_OPTIONS_SECONDS,
  DEFAULT_AUTO_PUSH_DELAY_SECONDS,
  formatAutoPushDelayLabel,
  resolveAutoPushDelaySeconds,
} from '@shared/autoPush'

describe('resolveAutoPushDelaySeconds', () => {
  it('returns default for invalid values', () => {
    expect(resolveAutoPushDelaySeconds(undefined)).toBe(DEFAULT_AUTO_PUSH_DELAY_SECONDS)
    expect(resolveAutoPushDelaySeconds(null)).toBe(DEFAULT_AUTO_PUSH_DELAY_SECONDS)
    expect(resolveAutoPushDelaySeconds('nope')).toBe(DEFAULT_AUTO_PUSH_DELAY_SECONDS)
    expect(resolveAutoPushDelaySeconds(Number.NaN)).toBe(DEFAULT_AUTO_PUSH_DELAY_SECONDS)
  })

  it('accepts exact options', () => {
    for (const seconds of AUTO_PUSH_DELAY_OPTIONS_SECONDS) {
      expect(resolveAutoPushDelaySeconds(seconds)).toBe(seconds)
    }
  })

  it('parses numeric strings', () => {
    expect(resolveAutoPushDelaySeconds('30')).toBe(30)
  })

  it('clamps below/above range', () => {
    expect(resolveAutoPushDelaySeconds(1)).toBe(5)
    expect(resolveAutoPushDelaySeconds(999)).toBe(120)
  })

  it('snaps to nearest option', () => {
    expect(resolveAutoPushDelaySeconds(20)).toBe(15)
    expect(resolveAutoPushDelaySeconds(45)).toBe(30)
    expect(resolveAutoPushDelaySeconds(90)).toBe(60)
  })
})

describe('formatAutoPushDelayLabel', () => {
  it('formats seconds and minutes', () => {
    expect(formatAutoPushDelayLabel(5)).toBe('5 seconds')
    expect(formatAutoPushDelayLabel(15)).toBe('15 seconds')
    expect(formatAutoPushDelayLabel(60)).toBe('1 minute')
    expect(formatAutoPushDelayLabel(120)).toBe('2 minutes')
  })
})
