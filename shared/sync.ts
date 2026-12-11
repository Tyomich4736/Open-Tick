/** Sync status DTOs shared between main and renderer (Phase 13+). */

export interface SyncPendingPush {
  total: number
  tasks: number
  projects: number
  folders: number
  sections: number
}

/** Lightweight row for Integration panel “unpushed tasks” list. */
export interface PendingSyncTask {
  id: string
  title: string
  sync_status: 'pending_create' | 'pending_update' | 'pending_delete'
  project_id: string
  project_name: string
  project_is_inbox: boolean
  /** Soft-deleted locally (usually pending_delete). */
  deleted: boolean
}

export interface SyncPullStats {
  folders: number
  projects: number
  tasks: number
  skippedDirty: number
}

export interface SyncStatusDto {
  isConnected: boolean
  configured: boolean
  accountLabel: string | null
  isOnline: boolean
  isSyncing: boolean
  lastSyncAt: string | null
  lastSyncResult: 'success' | 'partial' | 'failed' | null
  lastError: string | null
  lastErrorAt: string | null
  /** When false, outbound push is opted out (Settings → Sync). */
  pushEnabled: boolean
  /** When true (and push enabled), local edits schedule an automatic push. */
  autoPushEnabled: boolean
  /** Debounce delay (seconds) used by auto-push. */
  autoPushDelaySeconds: number
  /** ISO time when the pending auto-push timer will fire, if scheduled. */
  nextAutoPushAt: string | null
  pendingPush: SyncPendingPush
  conflicts: number
  currentOperation: string | null
  autoSyncIntervalMinutes: number
  nextSyncAt: string | null
  lastPullStats: SyncPullStats | null
  inboxRemoteId: string | null
}

export interface SyncProgressEvent {
  phase: 'pull' | 'push'
  entityType?: 'folder' | 'project' | 'task'
  current: number
  total: number
  message?: string
}

export interface SyncPullResult {
  ok: boolean
  partial: boolean
  stats: SyncPullStats
  error: string | null
}
