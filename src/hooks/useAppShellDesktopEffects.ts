import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ipc } from '@/lib/ipc-client'
import { useTaskSelectionStore } from '@/stores/taskSelectionStore'
import { useToastStore } from '@/stores/toastStore'
import { useUiStore } from '@/stores/uiStore'

/** Desktop IPC side effects: hotkeys, task focus navigate, sticky create, toasts. */
export function useAppShellDesktopEffects(onTogglePalette: () => void) {
  const navigate = useNavigate()
  const setIntegrationOpen = useUiStore((s) => s.setIntegrationPanelOpen)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Use e.code (physical key) so shortcuts work on non-English layouts.
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault()
        onTogglePalette()
      }
      // Ctrl/Cmd+S — push local changes to TickTick (not Ctrl+Shift+S)
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyS') {
        e.preventDefault()
        void ipc.sync.push().then((res) => {
          const toast = useToastStore.getState().addToast
          if (!res.ok) {
            toast(res.error.message, 'error')
            return
          }
          const { processed, errors, ran } = res.data
          if (errors.length) {
            toast(errors[0] ?? 'Push finished with errors', 'error')
            return
          }
          if (!ran) {
            toast('Push did not run', 'info')
            return
          }
          toast(
            processed === 0 ? 'Nothing to push' : `Pushed ${processed} items`,
            processed === 0 ? 'info' : 'success',
          )
        })
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyS') {
        e.preventDefault()
        setIntegrationOpen(true)
        void ipc.sync.now().then((result) => {
          if (!result.ok) useToastStore.getState().addToast(result.error.message, 'error')
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onTogglePalette, setIntegrationOpen])

  useEffect(() => {
    const unsubFocus = ipc.onTaskFocus(({ taskId }) => {
      useTaskSelectionStore.getState().selectOne(taskId)
      void (async () => {
        const result = await ipc.tasks.get(taskId)
        if (result.ok) {
          navigate(`/project/${result.data.project_id}`)
        } else {
          navigate('/inbox')
        }
      })()
    })
    const unsubSticky = ipc.onDesktopNewSticky(() => {
      void (async () => {
        const selected = useTaskSelectionStore.getState().selectedIds[0]
        if (selected) {
          const result = await ipc.stickies.open(selected)
          if (!result.ok) useToastStore.getState().addToast(result.error.message, 'error')
          return
        }
        const projectList = await ipc.projects.list()
        if (!projectList.ok) {
          useToastStore.getState().addToast(projectList.error.message, 'error')
          return
        }
        const inbox = projectList.data.find((p) => p.is_inbox)
        if (!inbox) return
        const created = await ipc.tasks.create({
          title: 'New sticky note',
          project_id: inbox.id,
        })
        if (!created.ok) {
          useToastStore.getState().addToast(created.error.message, 'error')
          return
        }
        const sticky = await ipc.stickies.open(created.data.id)
        if (!sticky.ok) useToastStore.getState().addToast(sticky.error.message, 'error')
      })()
    })
    const unsubToast = ipc.onDesktopToast(({ message, type }) => {
      useToastStore.getState().addToast(message, type === 'error' ? 'error' : 'info')
    })
    return () => {
      unsubFocus()
      unsubSticky()
      unsubToast()
    }
  }, [navigate])
}
