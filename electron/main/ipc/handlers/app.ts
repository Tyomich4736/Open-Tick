import { app, shell } from 'electron'
import { IPC_CHANNELS } from '@shared/channels'
import type { IpcResult, UpdateCheckResult } from '@shared/ipc-types'
import { checkForUpdate } from '../../updates/checkForUpdate'
import { runIpcHandler, runIpcHandlerAsync } from '../ipcWrapper'

export function handlePing(): IpcResult<'pong'> {
  return { ok: true, data: 'pong' }
}

export function handleGetVersion(): IpcResult<{ version: string; platform: NodeJS.Platform }> {
  return {
    ok: true,
    data: {
      version: app.getVersion(),
      platform: process.platform,
    },
  }
}

export function handleCheckForUpdate(): Promise<IpcResult<UpdateCheckResult>> {
  return runIpcHandlerAsync(() => checkForUpdate(app.getVersion()))
}

export function handleOpenExternal(url: string): IpcResult<void> {
  return runIpcHandler(() => {
    const trimmed = url?.trim()
    if (!trimmed || !/^https?:\/\//i.test(trimmed)) {
      throw new Error('Cannot open URL: only http(s) links are allowed')
    }
    void shell.openExternal(trimmed)
  })
}

export const APP_HANDLERS = {
  [IPC_CHANNELS.APP_PING]: handlePing,
  [IPC_CHANNELS.APP_GET_VERSION]: handleGetVersion,
  [IPC_CHANNELS.APP_CHECK_FOR_UPDATE]: handleCheckForUpdate,
  [IPC_CHANNELS.APP_OPEN_EXTERNAL]: handleOpenExternal,
} as const
