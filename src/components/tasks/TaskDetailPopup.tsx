import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { TaskDetailPanel } from '@/components/tasks/TaskDetailPanel'
import { useCalendarStore } from '@/stores/calendarStore'

const EXIT_MS = 180

/**
 * Calendar task details: keep mounted through exit so opacity/transform
 * can animate on the compositor (no height layout thrash).
 */
export function TaskDetailPopup() {
  const popupTaskId = useCalendarStore((s) => s.popupTaskId)
  const closeTaskPopup = useCalendarStore((s) => s.closeTaskPopup)
  const [displayId, setDisplayId] = useState<string | null>(popupTaskId)
  const [entered, setEntered] = useState(Boolean(popupTaskId))
  const exitTimer = useRef<number | null>(null)

  useEffect(() => {
    if (popupTaskId) {
      if (exitTimer.current != null) {
        window.clearTimeout(exitTimer.current)
        exitTimer.current = null
      }
      // Swap content in-place when already open — no enter flash.
      if (displayId && entered) {
        setDisplayId(popupTaskId)
        return
      }
      setDisplayId(popupTaskId)
      setEntered(false)
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => setEntered(true))
      })
      return () => cancelAnimationFrame(frame)
    }

    setEntered(false)
    exitTimer.current = window.setTimeout(() => {
      setDisplayId(null)
      exitTimer.current = null
    }, EXIT_MS)
    return () => {
      if (exitTimer.current != null) {
        window.clearTimeout(exitTimer.current)
        exitTimer.current = null
      }
    }
    // displayId/entered intentionally omitted — only react to store open/close.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open animation driven by popupTaskId
  }, [popupTaskId])

  useEffect(() => {
    if (!displayId) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') closeTaskPopup()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [displayId, closeTaskPopup])

  if (!displayId) return null

  return createPortal(
    <div
      className={[
        'fixed inset-0 z-40 flex items-center justify-center p-4',
        'bg-black/40 transition-opacity duration-[180ms] ease-out',
        'motion-reduce:transition-none',
        entered ? 'opacity-100' : 'opacity-0',
      ].join(' ')}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeTaskPopup()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Task details"
        className={[
          'flex max-h-[min(88vh,720px)] w-full max-w-lg flex-col overflow-hidden',
          'rounded-xl border border-border bg-bg-primary shadow-xl',
          'transition-[opacity,transform] duration-[180ms] ease-out will-change-transform',
          'motion-reduce:transition-none motion-reduce:transform-none',
          entered
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-1.5 scale-[0.985] opacity-0',
        ].join(' ')}
      >
        <TaskDetailPanel taskId={displayId} variant="modal" onClose={closeTaskPopup} />
      </div>
    </div>,
    document.body,
  )
}
