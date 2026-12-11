import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CALENDAR_DAYS_COUNT,
  DEFAULT_CALENDAR_MODE,
  parseCalendarMode,
  parseDaysCount,
} from '../../src/lib/calendarView'

describe('parseCalendarMode', () => {
  it('accepts known modes', () => {
    expect(parseCalendarMode('month')).toBe('month')
    expect(parseCalendarMode('week')).toBe('week')
    expect(parseCalendarMode('days')).toBe('days')
    expect(parseCalendarMode('day')).toBe('day')
    expect(parseCalendarMode('agenda')).toBe('agenda')
  })

  it('rejects unknown values', () => {
    expect(parseCalendarMode('year')).toBeNull()
    expect(parseCalendarMode(1)).toBeNull()
    expect(parseCalendarMode(null)).toBeNull()
  })

  it('defaults stay valid', () => {
    expect(parseCalendarMode(DEFAULT_CALENDAR_MODE)).toBe(DEFAULT_CALENDAR_MODE)
  })
})

describe('parseDaysCount', () => {
  it('accepts 2–6', () => {
    expect(parseDaysCount(2)).toBe(2)
    expect(parseDaysCount('5')).toBe(5)
    expect(parseDaysCount(6)).toBe(6)
  })

  it('rejects out of range', () => {
    expect(parseDaysCount(1)).toBeNull()
    expect(parseDaysCount(7)).toBeNull()
    expect(parseDaysCount('nope')).toBeNull()
  })

  it('default is valid', () => {
    expect(parseDaysCount(DEFAULT_CALENDAR_DAYS_COUNT)).toBe(DEFAULT_CALENDAR_DAYS_COUNT)
  })
})
