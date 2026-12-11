import { useRef, useState, type DragEvent } from 'react'
import type { SidebarBlockId } from '@shared/sidebarBlockOrder'
import {
  SIDEBAR_BLOCK_MIME,
  type SidebarBlockDragProps,
} from '@/components/layout/sidebar/sidebarBlockDnD'

interface UseSidebarBlockDnDOptions {
  moveBlock: (fromIndex: number, toIndex: number) => void
}

export function useSidebarBlockDnD({ moveBlock }: UseSidebarBlockDnDOptions) {
  const dragFrom = useRef<number | null>(null)
  const [draggingId, setDraggingId] = useState<SidebarBlockId | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  function finishDrag(toIndex?: number) {
    const from = dragFrom.current
    dragFrom.current = null
    setDraggingId(null)
    setOverIndex(null)
    if (from == null || toIndex == null || from === toIndex) return
    moveBlock(from, toIndex)
  }

  function propsFor(blockId: SidebarBlockId, index: number): SidebarBlockDragProps {
    return {
      draggable: true,
      dropHighlight: overIndex === index && draggingId != null && draggingId !== blockId,
      onDragStart: (e: DragEvent) => {
        dragFrom.current = index
        setDraggingId(blockId)
        e.dataTransfer.setData(SIDEBAR_BLOCK_MIME, blockId)
        e.dataTransfer.setData('text/plain', blockId)
        e.dataTransfer.effectAllowed = 'move'
      },
      onDragOver: (e: DragEvent) => {
        const types = Array.from(e.dataTransfer.types)
        const isBlock =
          types.includes(SIDEBAR_BLOCK_MIME) ||
          draggingId != null ||
          dragFrom.current != null
        if (!isBlock) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'move'
        if (dragFrom.current == null || dragFrom.current === index) {
          setOverIndex(null)
          return
        }
        setOverIndex(index)
      },
      onDragLeave: (e: DragEvent) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setOverIndex((current) => (current === index ? null : current))
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault()
        e.stopPropagation()
        finishDrag(index)
      },
      onDragEnd: () => finishDrag(),
    }
  }

  return { propsFor, draggingId }
}
