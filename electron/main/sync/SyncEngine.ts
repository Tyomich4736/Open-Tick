import { net } from 'electron'

/**
 * Sync engine — inbound pull (Phase 13) + outbound push (Phase 14).
 * Push is gated behind Settings → Sync → `sync.push_enabled` (default false).
 */
import type { SyncStatusDto, SyncProgressEvent, SyncPullResult } from '@shared/sync'
import { resolveAutoPushDelaySeconds } from '@shared/autoPush'
import { TICKTICK_SETTING_KEYS } from '@shared/ticktickCredentials'
import { getRepositories } from '../db/connection'
import { SyncStateRepository } from '../db/repositories/SyncStateRepository'
import { notifySyncComplete } from '../ipc/notify'
import { IPC_CHANNELS } from '@shared/channels'
import { BrowserWindow } from 'electron'
import { remoteFolderToLocal, remoteProjectToLocal, remoteTaskToLocal } from './mappers'
import {
  classifyVanishedTask,
  completedPullSince,
  completedPullWindowPlan,
} from './reconcileVanished'
import { resolveSectionIdForPull, upsertRemoteColumns } from './sectionPull'
import { getTickTickClient, TickTickApiError } from '../ticktick/TickTickClient'
import { pushDirtyEntities, type PushResult } from './pushDirty'
import { getTokenService } from '../ticktick/TokenService'
import { getTickTickConfig, isOAuthConfigured } from '../ticktick/config'

function emitToRenderers(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export class SyncEngine {
  private pullPromise: Promise<SyncPullResult> | null = null
  private pushPromise: Promise<PushResult> | null = null
  private currentOperation: string | null = null
  private lastPullResult: SyncStatusDto['lastSyncResult'] = null
  private lastErrorAt: string | null = null
  private lastPullStats: SyncStatusDto['lastPullStats'] = null
  private lastStatusBroadcastAt = 0
  private statusBroadcastTimer: ReturnType<typeof setTimeout> | null = null
  private autoPushTimer: ReturnType<typeof setTimeout> | null = null
  private autoPushFireAt: number | null = null

  private syncState(): SyncStateRepository {
    return new SyncStateRepository(getRepositories().db)
  }

  private loadPersistedMeta(): void {
    const settings = getRepositories().settings
    this.lastPullResult =
      (settings.get<SyncStatusDto['lastSyncResult']>(TICKTICK_SETTING_KEYS.lastPullResult) as
        | SyncStatusDto['lastSyncResult']
        | null) ?? null
    this.lastErrorAt = settings.get<string>(TICKTICK_SETTING_KEYS.lastErrorAt)
    this.lastPullStats =
      settings.get<SyncStatusDto['lastPullStats']>(TICKTICK_SETTING_KEYS.lastPullStats) ?? null
  }

  private persistMeta(): void {
    const settings = getRepositories().settings
    settings.set(TICKTICK_SETTING_KEYS.lastPullResult, this.lastPullResult)
    settings.set(TICKTICK_SETTING_KEYS.lastErrorAt, this.lastErrorAt)
    settings.set(TICKTICK_SETTING_KEYS.lastPullStats, this.lastPullStats)
  }

  getStatus(): SyncStatusDto {
    this.loadPersistedMeta()
    const tokens = getTokenService()
    const state = this.syncState().get()
    const config = getTickTickConfig()
    const accountLabel =
      getRepositories().settings.get<string>(TICKTICK_SETTING_KEYS.accountLabel) ??
      (tokens.usingPat() ? 'Personal access token' : tokens.isConnected() ? 'TickTick account' : null)

    const autoSync =
      getRepositories().settings.get<number>('sync_interval_minutes') ?? 3
    const settings = getRepositories().settings
    const pushEnabled = settings.get<boolean>(TICKTICK_SETTING_KEYS.pushEnabled) === true
    const autoPushEnabled =
      settings.get<boolean>(TICKTICK_SETTING_KEYS.autoPushEnabled) === true
    const autoPushDelaySeconds = resolveAutoPushDelaySeconds(
      settings.get(TICKTICK_SETTING_KEYS.autoPushDelaySeconds),
    )

    return {
      isConnected: tokens.isConnected(),
      configured: isOAuthConfigured(config) || Boolean(config.accessTokenPat),
      accountLabel,
      isOnline: net.isOnline(),
      isSyncing: state.is_syncing || Boolean(this.pullPromise) || Boolean(this.pushPromise),
      lastSyncAt: state.last_full_sync_at,
      lastSyncResult: this.lastPullResult,
      lastError: state.last_error,
      lastErrorAt: this.lastErrorAt,
      pushEnabled,
      autoPushEnabled,
      autoPushDelaySeconds,
      nextAutoPushAt: this.autoPushFireAt ? new Date(this.autoPushFireAt).toISOString() : null,
      pendingPush: this.getPendingPushCounts(),
      conflicts: 0,
      currentOperation: this.currentOperation,
      autoSyncIntervalMinutes: autoSync,
      nextSyncAt: null,
      lastPullStats: this.lastPullStats,
      inboxRemoteId: state.inbox_remote_id,
    }
  }

  broadcastStatus(): void {
    this.lastStatusBroadcastAt = Date.now()
    if (this.statusBroadcastTimer) {
      clearTimeout(this.statusBroadcastTimer)
      this.statusBroadcastTimer = null
    }
    emitToRenderers(IPC_CHANNELS.SYNC_STATUS_CHANGED, this.getStatus())
  }

  /** Progress ticks only need status occasionally; always flush on start/end via broadcastStatus(). */
  private broadcastStatusThrottled(minIntervalMs = 500): void {
    const elapsed = Date.now() - this.lastStatusBroadcastAt
    if (elapsed >= minIntervalMs) {
      this.broadcastStatus()
      return
    }
    if (this.statusBroadcastTimer) return
    this.statusBroadcastTimer = setTimeout(() => {
      this.statusBroadcastTimer = null
      this.broadcastStatus()
    }, minIntervalMs - elapsed)
  }

  private getPendingPushCounts(): SyncStatusDto['pendingPush'] {
    const zero = { total: 0, tasks: 0, projects: 0, folders: 0, sections: 0 }
    try {
      const db = getRepositories().db

      const queueRows = db
        .prepare(`SELECT entity_type, COUNT(*) as c FROM sync_queue GROUP BY entity_type`)
        .all() as Array<{ entity_type: string; c: number }>
      const qByType = Object.fromEntries(queueRows.map((r) => [r.entity_type, r.c]))

      const getCount = (sql: string) => {
        const row = db.prepare(sql).get() as { c: number } | undefined
        return row?.c ?? 0
      }

      const dirtyTasks = getCount(`SELECT COUNT(*) as c FROM tasks WHERE sync_status LIKE 'pending_%'`)
      const dirtyProjects = getCount(`SELECT COUNT(*) as c FROM projects WHERE sync_status LIKE 'pending_%' AND is_inbox = 0`)
      const dirtyFolders = getCount(`SELECT COUNT(*) as c FROM project_folders WHERE sync_status LIKE 'pending_%'`)
      const dirtySections = getCount(`SELECT COUNT(*) as c FROM project_sections WHERE sync_status LIKE 'pending_%'`)

      const tasks = (qByType.task ?? 0) + dirtyTasks
      const projects = (qByType.project ?? 0) + dirtyProjects
      const folders = (qByType.folder ?? 0) + dirtyFolders
      const sections = (qByType.section ?? 0) + dirtySections

      return { total: tasks + projects + folders + sections, tasks, projects, folders, sections }
    } catch (e) {
      console.warn('[sync] getPendingPushCounts failed:', e)
      return zero
    }
  }

  private setProgress(progress: SyncProgressEvent): void {
    this.currentOperation = progress.message ?? null
    emitToRenderers(IPC_CHANNELS.SYNC_PROGRESS, progress)
    this.broadcastStatusThrottled()
  }

  async runFullPull(): Promise<SyncPullResult> {
    if (this.pullPromise) return this.pullPromise
    this.pullPromise = this.executeFullPull().finally(() => {
      this.pullPromise = null
      this.currentOperation = null
      this.broadcastStatus()
    })
    return this.pullPromise
  }

  /**
   * Optional startup pull (Settings → Sync). No-ops when disabled, offline, or disconnected.
   */
  maybePullOnStartup(): void {
    const enabled =
      getRepositories().settings.get<boolean>(TICKTICK_SETTING_KEYS.pullOnStartup) === true
    if (!enabled) return
    if (!getTokenService().isConnected()) return
    if (!net.isOnline()) return

    void this.runFullPull().catch((error) => {
      console.warn(
        '[sync] startup pull failed',
        error instanceof Error ? error.message : error,
      )
    })
  }

  private isAutoPushEligible(): boolean {
    const settings = getRepositories().settings
    if (settings.get<boolean>(TICKTICK_SETTING_KEYS.pushEnabled) !== true) return false
    if (settings.get<boolean>(TICKTICK_SETTING_KEYS.autoPushEnabled) !== true) return false
    if (!getTokenService().isConnected()) return false
    if (!net.isOnline()) return false
    return true
  }

  cancelAutoPush(): void {
    if (this.autoPushTimer) {
      clearTimeout(this.autoPushTimer)
      this.autoPushTimer = null
    }
    if (this.autoPushFireAt !== null) {
      this.autoPushFireAt = null
      this.broadcastStatus()
    }
  }

  /**
   * Debounce outbound push after local edits (Settings → Sync → Auto-push).
   * No-ops when auto-push/push disabled, offline, disconnected, or nothing pending.
   */
  scheduleAutoPush(): void {
    if (!this.isAutoPushEligible()) {
      this.cancelAutoPush()
      return
    }
    if (this.getPendingPushCounts().total === 0) {
      this.cancelAutoPush()
      return
    }

    const delayMs =
      resolveAutoPushDelaySeconds(
        getRepositories().settings.get(TICKTICK_SETTING_KEYS.autoPushDelaySeconds),
      ) * 1000

    if (this.autoPushTimer) clearTimeout(this.autoPushTimer)
    this.autoPushFireAt = Date.now() + delayMs
    this.autoPushTimer = setTimeout(() => {
      this.autoPushTimer = null
      this.autoPushFireAt = null
      void this.runScheduledAutoPush()
    }, delayMs)
    this.broadcastStatus()
  }

  /** Called when auto-push or push settings change — arm or clear the timer. */
  onAutoPushSettingsChanged(): void {
    if (!this.isAutoPushEligible()) {
      this.cancelAutoPush()
      this.broadcastStatus()
      return
    }
    this.scheduleAutoPush()
  }

  private async runScheduledAutoPush(): Promise<void> {
    this.broadcastStatus()
    if (!this.isAutoPushEligible()) return
    if (this.getPendingPushCounts().total === 0) return

    try {
      const result = await this.runPushIfEnabled()
      if (!this.isAutoPushEligible()) return
      const stillPending = this.getPendingPushCounts().total > 0
      if (!stillPending) return

      // Retry when sync was busy, or when we made progress but more remains.
      if (!result.ran || result.processed > 0) {
        this.scheduleAutoPush()
      }
    } catch (error) {
      console.warn(
        '[sync] auto-push failed',
        error instanceof Error ? error.message : error,
      )
      if (this.isAutoPushEligible() && this.getPendingPushCounts().total > 0) {
        this.scheduleAutoPush()
      }
    }
  }

  /**
   * Outbound push — requires Settings → Sync → Enable push to TickTick.
   * Processes dirty pending_* folders, projects, and tasks.
   */
  async runPushIfEnabled(): Promise<PushResult> {
    const enabled =
      getRepositories().settings.get<boolean>(TICKTICK_SETTING_KEYS.pushEnabled) === true

    if (!enabled) {
      return {
        ran: false,
        processed: 0,
        errors: ['Push is disabled (enable in Settings → Sync)'],
      }
    }

    if (this.pullPromise || this.pushPromise) {
      return {
        ran: false,
        processed: 0,
        errors: ['Sync already in progress'],
      }
    }

    const tokens = getTokenService()
    if (!tokens.isConnected()) {
      return { ran: false, processed: 0, errors: ['Not connected to TickTick'] }
    }
    if (!net.isOnline()) {
      return { ran: false, processed: 0, errors: ['You are offline'] }
    }

    this.pushPromise = this.executePush().finally(() => {
      this.pushPromise = null
      this.currentOperation = null
      this.broadcastStatus()
    })
    return this.pushPromise
  }

  private async executePush(): Promise<PushResult> {
    const stateRepo = this.syncState()
    stateRepo.setSyncing(true)
    this.broadcastStatus()

    try {
      const result = await pushDirtyEntities((message, current, total) => {
        this.setProgress({
          phase: 'push',
          current,
          total,
          message,
        })
      })

      if (result.errors.length) {
        const warning = result.errors.slice(0, 3).join(' · ')
        stateRepo.markError(warning)
        this.lastErrorAt = new Date().toISOString()
      } else {
        getRepositories().db
          .prepare('UPDATE sync_state SET is_syncing = 0, last_error = NULL WHERE id = 1')
          .run()
      }

      notifySyncComplete()

      this.persistMeta()
      this.broadcastStatus()
      return result
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Push failed'
      stateRepo.markError(message)
      this.lastErrorAt = new Date().toISOString()
      this.persistMeta()
      this.broadcastStatus()

      if (error instanceof TickTickApiError && error.status === 401) {
        emitToRenderers(IPC_CHANNELS.AUTH_EXPIRED, { message })
      }

      return { ran: true, processed: 0, errors: [message] }
    } finally {
      try {
        stateRepo.setSyncing(false)
      } catch {
        /* ignore */
      }
    }
  }

  private async executeFullPull(): Promise<SyncPullResult> {
    const tokens = getTokenService()
    if (!tokens.isConnected()) {
      throw new Error('Not connected to TickTick')
    }
    if (!net.isOnline()) {
      throw new Error('You are offline')
    }

    const repos = getRepositories()
    const stateRepo = this.syncState()
    const client = getTickTickClient()
    client.refreshConfig()

    stateRepo.setSyncing(true)
    this.broadcastStatus()

    const stats = { folders: 0, projects: 0, tasks: 0, skippedDirty: 0 }
    let partial = false
    const pullErrors: string[] = []

    // Monotonic pull progress — lock total after lists are known so % never shrinks.
    let progressStep = 0
    let progressTotal = 1
    const reportProgress = (message: string, entityType?: SyncProgressEvent['entityType']) => {
      progressStep = Math.min(progressStep + 1, progressTotal)
      this.setProgress({
        phase: 'pull',
        entityType,
        current: progressStep,
        total: progressTotal,
        message,
      })
    }

    try {
      this.setProgress({
        phase: 'pull',
        current: 0,
        total: 1,
        message: 'Pulling folders…',
      })

      const groups = await client.listProjectGroups()
      const folderIdByRemote = new Map<string, string>()
      for (const group of groups) {
        const mapped = remoteFolderToLocal(group)
        const folder = repos.folders.upsertFromRemote(mapped)
        folderIdByRemote.set(mapped.remote_id, folder.id)
        stats.folders += 1
      }

      this.setProgress({
        phase: 'pull',
        entityType: 'project',
        current: 0,
        total: 1,
        message: 'Pulling lists…',
      })

      const remoteProjects = await client.listProjects()
      const openProjects = remoteProjects.filter((p) => !p.closed)
      // folders + lists + inbox + each open list + completed + reconcile
      progressTotal = 2 + 1 + openProjects.length + 2
      progressStep = 2
      this.setProgress({
        phase: 'pull',
        entityType: 'project',
        current: progressStep,
        total: progressTotal,
        message: 'Pulling lists…',
      })

      const projectIdByRemote = new Map<string, string>()

      // Ensure inbox exists locally
      const inbox = repos.projects.ensureInbox()
      if (inbox.remote_id) projectIdByRemote.set(inbox.remote_id, inbox.id)

      for (const remote of openProjects) {
        const mapped = remoteProjectToLocal(remote)
        const folderId = mapped.group_remote_id
          ? folderIdByRemote.get(mapped.group_remote_id) ?? null
          : null
        const project = repos.projects.upsertFromRemote({
          ...mapped,
          folder_id: folderId,
        })
        projectIdByRemote.set(mapped.remote_id, project.id)
        stats.projects += 1
      }

      reportProgress('Pulling Inbox…', 'task')

      const activeByProject: Array<{
        localId: string
        remoteId: string
        activeRemoteIds: Set<string>
      }> = []

      try {
        const inboxData = await client.getInboxData()
        const inboxTasks = inboxData.tasks ?? []
        let inboxRemoteId = stateRepo.get().inbox_remote_id
        if (!inboxRemoteId && inboxTasks[0]?.projectId) {
          inboxRemoteId = inboxTasks[0].projectId
        }
        if (!inboxRemoteId && inboxData.project?.id) {
          inboxRemoteId = inboxData.project.id
        }
        if (inboxRemoteId) {
          repos.projects.setInboxRemoteId(inboxRemoteId)
          stateRepo.setInboxRemoteId(inboxRemoteId)
          projectIdByRemote.set(inboxRemoteId, repos.projects.ensureInbox().id)
        }
        const inboxTaskList = Array.isArray(inboxTasks) ? inboxTasks : []
        if (inboxRemoteId) {
          const inboxLocalId = projectIdByRemote.get(inboxRemoteId)
          if (inboxLocalId) {
            upsertRemoteColumns(repos, inboxLocalId, inboxData.columns)
          }
        }
        stats.tasks += this.upsertTaskBatch(
          inboxTaskList,
          projectIdByRemote,
          stats,
          inboxRemoteId ?? undefined,
        )
        if (inboxRemoteId) {
          const inboxLocalId = projectIdByRemote.get(inboxRemoteId)
          if (inboxLocalId) {
            repos.sections.assignNullTasksToDefault(inboxLocalId)
            activeByProject.push({
              localId: inboxLocalId,
              remoteId: inboxRemoteId,
              activeRemoteIds: new Set(
                inboxTaskList.map((t) => t.id).filter((id): id is string => Boolean(id)),
              ),
            })
          }
        }
      } catch (error) {
        partial = true
        const msg = error instanceof Error ? error.message : String(error)
        pullErrors.push(`Inbox: ${msg}`)
        console.warn('[sync] inbox pull failed', error)
      }

      let index = 0
      for (const remote of openProjects) {
        index += 1
        reportProgress(`Pulling lists (${index}/${openProjects.length})`, 'task')
        try {
          const data = await client.getProjectData(remote.id)
          const tasks = Array.isArray(data?.tasks) ? data.tasks : []
          const localProjectId = projectIdByRemote.get(remote.id)
          if (localProjectId) {
            upsertRemoteColumns(repos, localProjectId, data?.columns)
          }
          stats.tasks += this.upsertTaskBatch(tasks, projectIdByRemote, stats, remote.id)
          if (localProjectId) {
            repos.sections.assignNullTasksToDefault(localProjectId)
            activeByProject.push({
              localId: localProjectId,
              remoteId: remote.id,
              activeRemoteIds: new Set(
                tasks.map((t) => t.id).filter((id): id is string => Boolean(id)),
              ),
            })
          }
        } catch (error) {
          partial = true
          const msg = error instanceof Error ? error.message : String(error)
          pullErrors.push(`${remote.name ?? remote.id}: ${msg}`)
          console.warn(`[sync] project ${remote.id} pull failed`, error)
        }
        await sleep(200)
      }

      // `/data` omits completed tasks. Pull completions since last sync (capped lookback),
      // then drop locals that vanished from `/data` and are not in that completed set.
      reportProgress('Pulling completed…', 'task')
      const completedRemoteIds = new Set<string>()
      const completedAtByRemote = new Map<string, string | null>()
      try {
        const completedProjectIds = openProjects.map((p) => p.id)
        const inboxRemoteId = stateRepo.get().inbox_remote_id
        if (inboxRemoteId && !completedProjectIds.includes(inboxRemoteId)) {
          completedProjectIds.push(inboxRemoteId)
        }

        const since = completedPullSince(stateRepo.get().last_full_sync_at)
        const windowPlan = completedPullWindowPlan(since)
        const completedTasks = await client.listCompletedTasksSince(
          completedProjectIds,
          since,
          windowPlan,
        )
        for (const t of completedTasks) {
          if (!t.id) continue
          completedRemoteIds.add(t.id)
          completedAtByRemote.set(t.id, t.completedTime ?? null)
        }
        if (completedTasks.length > 0) {
          stats.tasks += this.upsertTaskBatch(completedTasks, projectIdByRemote, stats)
        }
      } catch (error) {
        partial = true
        const msg = error instanceof Error ? error.message : String(error)
        pullErrors.push(`Completed: ${msg}`)
        console.warn('[sync] completed tasks pull failed', error)
      }

      reportProgress('Reconciling completed…', 'task')
      try {
        stats.tasks += this.reconcileVanishedTasks(
          activeByProject,
          completedRemoteIds,
          completedAtByRemote,
        )
      } catch (error) {
        partial = true
        const msg = error instanceof Error ? error.message : String(error)
        pullErrors.push(`Reconcile: ${msg}`)
        console.warn('[sync] vanished-task reconcile failed', error)
      }

      this.setProgress({
        phase: 'pull',
        current: progressTotal,
        total: progressTotal,
        message: 'Pull complete',
      })

      const warning =
        partial && pullErrors.length ? pullErrors.slice(0, 3).join(' · ') : null
      stateRepo.markFullSyncSuccess({ warning })
      this.lastPullResult = partial ? 'partial' : 'success'
      this.lastErrorAt = warning ? new Date().toISOString() : null
      this.lastPullStats = stats
      this.persistMeta()

      // Soft verification label
      getTokenService().setVerification(remoteProjects.length)
      repos.settings.set(
        TICKTICK_SETTING_KEYS.accountLabel,
        tokens.usingPat() ? 'Personal access token' : 'TickTick account',
      )

      notifySyncComplete()

      const result: SyncPullResult = {
        ok: true,
        partial,
        stats,
        error: null,
      }
      this.broadcastStatus()
      return result
    } catch (error) {
      const message =
        error instanceof TickTickApiError || error instanceof Error
          ? error.message
          : 'Pull failed'
      stateRepo.markError(message)
      this.lastPullResult = 'failed'
      this.lastErrorAt = new Date().toISOString()
      this.persistMeta()
      this.broadcastStatus()

      if (error instanceof TickTickApiError && error.status === 401) {
        emitToRenderers(IPC_CHANNELS.AUTH_EXPIRED, { message })
      }

      throw error instanceof Error ? error : new Error(message)
    }
  }

  /**
   * Local pending tasks missing from a successful `/data` pull were completed or
   * deleted remotely. Apply completed-list hits; otherwise soft-delete locally.
   * No per-task GETs — those were capped and left stale rows behind.
   */
  private reconcileVanishedTasks(
    projects: Array<{ localId: string; remoteId: string; activeRemoteIds: Set<string> }>,
    alreadyCompletedRemoteIds: Set<string>,
    completedAtByRemote: Map<string, string | null>,
  ): number {
    const repos = getRepositories()
    let count = 0

    for (const project of projects) {
      const missing = repos.tasks
        .listSyncedPendingWithRemote(project.localId)
        .filter((row) => !project.activeRemoteIds.has(row.remote_id))

      for (const row of missing) {
        const local = repos.tasks.getById(row.id)
        if (!local || local.deleted_at) continue

        const action = classifyVanishedTask({
          localStatus: local.status,
          inCompletedPull: alreadyCompletedRemoteIds.has(row.remote_id),
        })

        if (action === 'force_complete') {
          repos.tasks.applyRemoteCompletion(
            row.id,
            completedAtByRemote.get(row.remote_id) ?? local.completed_at,
          )
          count += 1
        } else if (action === 'remove') {
          repos.tasks.markRemovedFromRemote(row.id)
          count += 1
        }
      }
    }
    return count
  }

  private upsertTaskBatch(
    remotes: import('../ticktick/remoteTypes').RemoteTask[],
    projectIdByRemote: Map<string, string>,
    stats: { skippedDirty: number },
    /** Fallback when a task omits projectId (scoped project/inbox fetch). */
    fallbackProjectRemoteId?: string,
  ): number {
    const repos = getRepositories()
    const mappedList = remotes.map(remoteTaskToLocal)

    // Parents before children (rough: null parent first, then others — two passes)
    const ordered = [
      ...mappedList.filter((t) => !t.parent_remote_id),
      ...mappedList.filter((t) => t.parent_remote_id),
    ]

    let count = 0
    const remoteToLocalTask = new Map<string, string>()

    // Seed map with existing remote tasks
    for (const m of ordered) {
      const existing = repos.tasks.getByRemoteId(m.remote_id)
      if (existing) remoteToLocalTask.set(m.remote_id, existing.id)
    }

    for (const m of ordered) {
      const projectId =
        projectIdByRemote.get(m.project_remote_id) ??
        (fallbackProjectRemoteId
          ? projectIdByRemote.get(fallbackProjectRemoteId)
          : undefined)
      if (!projectId) {
        console.warn(
          '[sync] skip task without local list',
          m.remote_id,
          m.project_remote_id,
        )
        continue
      }

      const existing = repos.tasks.getByRemoteId(m.remote_id)
      if (existing && existing.sync_status !== 'synced') {
        // Remote completion wins over local dirty edits so pull does not leave
        // TickTick-completed tasks stuck as pending.
        if (
          m.status === 'completed' &&
          existing.status !== 'completed' &&
          !existing.deleted_at
        ) {
          repos.tasks.applyRemoteCompletion(existing.id, m.completed_at)
          remoteToLocalTask.set(m.remote_id, existing.id)
          count += 1
        } else {
          stats.skippedDirty += 1
        }
        continue
      }

      let parentId: string | null = null
      if (m.parent_remote_id) {
        parentId =
          remoteToLocalTask.get(m.parent_remote_id) ??
          repos.tasks.getByRemoteId(m.parent_remote_id)?.id ??
          null
      }

      const sectionId = resolveSectionIdForPull(
        repos,
        m.column_remote_id,
        existing?.section_id ?? null,
        projectId,
      )

      const task = repos.tasks.upsertFromRemote({
        remote_id: m.remote_id,
        project_id: projectId,
        parent_id: parentId,
        section_id: sectionId,
        title: m.title,
        content: m.content,
        priority: m.priority,
        status: m.status,
        due_date: m.due_date,
        start_date: m.start_date,
        is_all_day: m.is_all_day,
        time_zone: m.time_zone,
        recurrence_rule: m.recurrence_rule,
        sort_order: m.sort_order,
        remote_updated_at: m.remote_updated_at,
        completed_at: m.completed_at,
        tags: m.tags,
        reminders: m.reminders,
      })
      remoteToLocalTask.set(m.remote_id, task.id)
      count += 1
    }
    return count
  }
}

let engine: SyncEngine | null = null

export function getSyncEngine(): SyncEngine {
  if (!engine) engine = new SyncEngine()
  return engine
}

export function resetSyncEngineForTests(): void {
  engine = null
}
