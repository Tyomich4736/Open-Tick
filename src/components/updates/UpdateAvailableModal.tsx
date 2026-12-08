import { Download, X } from 'lucide-react'
import { ipc } from '@/lib/ipc-client'

interface UpdateAvailableModalProps {
  latestVersion: string
  releaseUrl: string
  onDismiss: () => void
}

export function UpdateAvailableModal({
  latestVersion,
  releaseUrl,
  onDismiss,
}: UpdateAvailableModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="update-available-title"
        className="w-full max-w-md rounded-xl border border-border bg-bg-primary p-5 shadow-xl"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2
              id="update-available-title"
              className="text-lg font-semibold text-text-primary"
            >
              Update available
            </h2>
            <p className="mt-1 text-sm text-text-muted">
              Open Tick <span className="font-medium text-text-primary">{latestVersion}</span> is
              ready to download.
            </p>
          </div>
          <button type="button" onClick={onDismiss} aria-label="Close">
            <X className="size-5 text-text-muted" />
          </button>
        </div>

        <p className="mb-5 text-sm leading-relaxed text-text-primary">
          Download the latest release from GitHub, then install it to replace this version.
        </p>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg px-4 py-2 text-sm text-text-muted hover:bg-black/5 dark:hover:bg-white/5"
          >
            Later
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
            onClick={() => {
              void ipc.openExternal(releaseUrl)
              onDismiss()
            }}
          >
            <Download className="size-4" aria-hidden />
            Download
          </button>
        </div>
      </div>
    </div>
  )
}
