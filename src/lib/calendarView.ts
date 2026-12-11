export type CalendarMode = 'month' | 'week' | 'days' | 'day' | 'agenda'

/** Visible day columns in “Days” mode. */
export type DaysCount = 2 | 3 | 4 | 5 | 6

export const CALENDAR_MODES: readonly CalendarMode[] = [
  'month',
  'week',
  'days',
  'day',
  'agenda',
]

export const DAYS_COUNT_OPTIONS: DaysCount[] = [2, 3, 4, 5, 6]

export const DEFAULT_CALENDAR_MODE: CalendarMode = 'month'
export const DEFAULT_CALENDAR_DAYS_COUNT: DaysCount = 3

export function parseCalendarMode(value: unknown): CalendarMode | null {
  if (typeof value !== 'string') return null
  return CALENDAR_MODES.includes(value as CalendarMode) ? (value as CalendarMode) : null
}

export function parseDaysCount(value: unknown): DaysCount | null {
  const n = typeof value === 'number' ? value : Number(value)
  return DAYS_COUNT_OPTIONS.includes(n as DaysCount) ? (n as DaysCount) : null
}
