import { create } from 'zustand'
import { format } from 'date-fns'
import {
  calendarDaysCountSetting,
  calendarModeSetting,
} from '@/hooks/useCalendarViewPrefs'
import {
  DEFAULT_CALENDAR_DAYS_COUNT,
  DEFAULT_CALENDAR_MODE,
  DAYS_COUNT_OPTIONS,
  type CalendarMode,
  type DaysCount,
} from '@/lib/calendarView'
import { useTaskSelectionStore } from '@/stores/taskSelectionStore'

export type { CalendarMode, DaysCount }
export { DAYS_COUNT_OPTIONS }

interface CalendarState {
  mode: CalendarMode
  /** Local calendar day as `yyyy-MM-dd` */
  cursorDate: string
  daysCount: DaysCount
  /** Task detail popup (calendar has no side panel). */
  popupTaskId: string | null
  setMode: (mode: CalendarMode) => void
  setCursorDate: (date: Date | string) => void
  setDaysCount: (count: DaysCount) => void
  openTaskPopup: (id: string) => void
  closeTaskPopup: () => void
  focusTitleToken: number
  requestFocusTitle: () => void
}

function toDateKey(date: Date | string): string {
  if (typeof date === 'string') return date.slice(0, 10)
  return format(date, 'yyyy-MM-dd')
}

export const useCalendarStore = create<CalendarState>((set) => ({
  mode: DEFAULT_CALENDAR_MODE,
  cursorDate: format(new Date(), 'yyyy-MM-dd'),
  daysCount: DEFAULT_CALENDAR_DAYS_COUNT,
  popupTaskId: null,
  setMode: (mode) => {
    set({ mode })
    calendarModeSetting.setValue(mode)
  },
  setCursorDate: (date) => set({ cursorDate: toDateKey(date) }),
  setDaysCount: (daysCount) => {
    set({ daysCount })
    calendarDaysCountSetting.setValue(daysCount)
  },
  openTaskPopup: (id) => {
    useTaskSelectionStore.getState().selectOne(id)
    set({ popupTaskId: id })
  },
  closeTaskPopup: () => {
    set({ popupTaskId: null })
    useTaskSelectionStore.getState().clear()
  },
  focusTitleToken: 0,
  requestFocusTitle: () =>
    set((s) => ({ focusTitleToken: s.focusTitleToken + 1 })),
}))

void Promise.all([calendarModeSetting.whenReady(), calendarDaysCountSetting.whenReady()]).then(
  () => {
    useCalendarStore.setState({
      mode: calendarModeSetting.getValue(),
      daysCount: calendarDaysCountSetting.getValue(),
    })
  },
)
