import { useEffect, useState } from 'react'

function minutesFromMidnightNow(date = new Date()): number {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60
}

/** Local minutes-from-midnight; ticks ~every 30s and on tab focus. */
export function useNowMinutes(): number {
  const [nowMin, setNowMin] = useState(minutesFromMidnightNow)

  useEffect(() => {
    const tick = () => setNowMin(minutesFromMidnightNow())
    tick()
    const id = window.setInterval(tick, 30_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return nowMin
}
