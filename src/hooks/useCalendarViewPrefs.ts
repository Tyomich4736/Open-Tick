import { createPersistedSettingHook } from '@/hooks/createPersistedSettingHook'
import {
  DEFAULT_CALENDAR_DAYS_COUNT,
  DEFAULT_CALENDAR_MODE,
  parseCalendarMode,
  parseDaysCount,
  type CalendarMode,
  type DaysCount,
} from '@/lib/calendarView'

export const CALENDAR_VIEW_MODE_KEY = 'calendar_view_mode'
export const CALENDAR_DAYS_COUNT_KEY = 'calendar_days_count'

export {
  DEFAULT_CALENDAR_MODE,
  DEFAULT_CALENDAR_DAYS_COUNT,
} from '@/lib/calendarView'

export const calendarModeSetting = createPersistedSettingHook<CalendarMode>({
  key: CALENDAR_VIEW_MODE_KEY,
  defaultValue: DEFAULT_CALENDAR_MODE,
  parse: parseCalendarMode,
})

export const calendarDaysCountSetting = createPersistedSettingHook<DaysCount>({
  key: CALENDAR_DAYS_COUNT_KEY,
  defaultValue: DEFAULT_CALENDAR_DAYS_COUNT,
  parse: parseDaysCount,
})
