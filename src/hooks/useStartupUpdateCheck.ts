import { useEffect, useState } from 'react'
import { ipc } from '@/lib/ipc-client'

export type StartupUpdateInfo = {
  latestVersion: string
  releaseUrl: string
}

/** On mount, ask main for a newer GitHub release; silent when none / offline. */
export function useStartupUpdateCheck(): {
  update: StartupUpdateInfo | null
  dismiss: () => void
} {
  const [update, setUpdate] = useState<StartupUpdateInfo | null>(null)

  useEffect(() => {
    let cancelled = false
    void ipc.checkForUpdate().then((result) => {
      if (cancelled || !result.ok || !result.data.available) return
      setUpdate({
        latestVersion: result.data.latestVersion,
        releaseUrl: result.data.releaseUrl,
      })
    })
    return () => {
      cancelled = true
    }
  }, [])

  return {
    update,
    dismiss: () => setUpdate(null),
  }
}
