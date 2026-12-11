import { useCallback, useEffect, useState } from 'react'
import type { AuthStatus } from '@shared/auth'
import {
  AUTO_PUSH_DELAY_OPTIONS_SECONDS,
  DEFAULT_AUTO_PUSH_DELAY_SECONDS,
  formatAutoPushDelayLabel,
  resolveAutoPushDelaySeconds,
} from '@shared/autoPush'
import { TICKTICK_SETTING_KEYS } from '@shared/ticktickCredentials'
import { ipc } from '@/lib/ipc-client'

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <label
      className={[
        'flex items-start justify-between gap-4',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
      ].join(' ')}
    >
      <div>
        <div className="text-sm font-medium text-text-primary">{label}</div>
        <p className="mt-0.5 text-xs text-text-muted">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 accent-[var(--color-accent)]"
      />
    </label>
  )
}

export function SyncSettings() {
  const [auth, setAuth] = useState<AuthStatus | null>(null)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [autoPushEnabled, setAutoPushEnabled] = useState(false)
  const [autoPushDelaySeconds, setAutoPushDelaySeconds] = useState(DEFAULT_AUTO_PUSH_DELAY_SECONDS)
  const [pullOnStartup, setPullOnStartup] = useState(false)
  const [ready, setReady] = useState(false)

  const refresh = useCallback(async () => {
    const [authRes, pushRes, autoPushRes, delayRes, pullRes] = await Promise.all([
      ipc.auth.status(),
      ipc.settings.get<boolean>(TICKTICK_SETTING_KEYS.pushEnabled),
      ipc.settings.get<boolean>(TICKTICK_SETTING_KEYS.autoPushEnabled),
      ipc.settings.get<number>(TICKTICK_SETTING_KEYS.autoPushDelaySeconds),
      ipc.settings.get<boolean>(TICKTICK_SETTING_KEYS.pullOnStartup),
    ])
    if (authRes.ok) setAuth(authRes.data)
    if (pushRes.ok) setPushEnabled(!!pushRes.data)
    if (autoPushRes.ok) setAutoPushEnabled(!!autoPushRes.data)
    if (delayRes.ok) setAutoPushDelaySeconds(resolveAutoPushDelaySeconds(delayRes.data))
    if (pullRes.ok) setPullOnStartup(!!pullRes.data)
    setReady(true)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const configured = Boolean(auth?.configured)

  if (!ready) {
    return <p className="text-sm text-text-muted">Loading…</p>
  }

  return (
    <section className="max-w-lg space-y-8">
      <div>
        <h3 className="font-medium text-text-primary">TickTick sync</h3>
        <p className="mt-1 text-sm text-text-muted">
          Control when Open Tick exchanges data with TickTick. Configure credentials under Account
          first.
        </p>

        {!configured && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">
            Save API credentials in Settings → Account to enable these options.
          </p>
        )}

        <div className="mt-4 space-y-4 rounded-lg border border-border p-4">
          <ToggleRow
            label="Enable push to TickTick"
            description="When enabled, local changes can be sent to TickTick. Use with caution."
            checked={pushEnabled}
            disabled={!configured}
            onChange={(next) => {
              setPushEnabled(next)
              void ipc.settings.set(TICKTICK_SETTING_KEYS.pushEnabled, next)
            }}
          />
          <ToggleRow
            label="Auto-push local changes"
            description="After you edit tasks or lists, wait briefly then push automatically. Requires push to be enabled."
            checked={autoPushEnabled}
            disabled={!configured || !pushEnabled}
            onChange={(next) => {
              setAutoPushEnabled(next)
              void ipc.settings.set(TICKTICK_SETTING_KEYS.autoPushEnabled, next)
            }}
          />
          <label
            className={[
              'flex items-start justify-between gap-4',
              !configured || !pushEnabled || !autoPushEnabled
                ? 'cursor-not-allowed opacity-50'
                : '',
            ].join(' ')}
          >
            <div>
              <div className="text-sm font-medium text-text-primary">Auto-push delay</div>
              <p className="mt-0.5 text-xs text-text-muted">
                How long to wait after the last local change before pushing.
              </p>
            </div>
            <select
              value={autoPushDelaySeconds}
              disabled={!configured || !pushEnabled || !autoPushEnabled}
              onChange={(e) => {
                const next = resolveAutoPushDelaySeconds(Number(e.target.value))
                setAutoPushDelaySeconds(next)
                void ipc.settings.set(TICKTICK_SETTING_KEYS.autoPushDelaySeconds, next)
              }}
              className="mt-0.5 rounded-lg border border-border bg-bg-primary px-3 py-2 text-sm text-text-primary outline-none focus:border-accent disabled:cursor-not-allowed"
            >
              {AUTO_PUSH_DELAY_OPTIONS_SECONDS.map((seconds) => (
                <option key={seconds} value={seconds}>
                  {formatAutoPushDelayLabel(seconds)}
                </option>
              ))}
            </select>
          </label>
          <ToggleRow
            label="Pull on application startup"
            description="When the app starts and you are connected, download the latest data from TickTick."
            checked={pullOnStartup}
            disabled={!configured}
            onChange={(next) => {
              setPullOnStartup(next)
              void ipc.settings.set(TICKTICK_SETTING_KEYS.pullOnStartup, next)
            }}
          />
        </div>
      </div>
    </section>
  )
}
