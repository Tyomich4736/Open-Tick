import type { DragEvent } from 'react'
import type { SidebarBlockId } from '@shared/sidebarBlockOrder'

export const SIDEBAR_BLOCK_MIME = 'application/x-opentick-sidebar-block'

export type SidebarBlockDragProps = {
  draggable: boolean
  dropHighlight: boolean
  onDragStart: (e: DragEvent) => void
  onDragOver: (e: DragEvent) => void
  onDragLeave: (e: DragEvent) => void
  onDrop: (e: DragEvent) => void
  onDragEnd: (e: DragEvent) => void
}

export function readSidebarBlockDrag(
  e: DragEvent,
  fallback: SidebarBlockId | null,
): SidebarBlockId | null {
  const raw = e.dataTransfer.getData(SIDEBAR_BLOCK_MIME) || e.dataTransfer.getData('text/plain')
  if (raw === 'projects' || raw === 'tags') return raw
  return fallback
}
