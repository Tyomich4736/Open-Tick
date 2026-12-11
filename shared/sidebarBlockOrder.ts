/** Collapsible sidebar blocks below smart lists (Lists = projects, Tags). */
export type SidebarBlockId = 'projects' | 'tags'

export const SIDEBAR_BLOCK_ORDER_KEY = 'sidebar_block_order'

export const DEFAULT_SIDEBAR_BLOCK_ORDER: SidebarBlockId[] = ['projects', 'tags']

const ALL_BLOCKS = new Set<SidebarBlockId>(DEFAULT_SIDEBAR_BLOCK_ORDER)

export function parseSidebarBlockOrder(value: unknown): SidebarBlockId[] | null {
  if (!Array.isArray(value)) return null
  const seen = new Set<SidebarBlockId>()
  const ordered: SidebarBlockId[] = []
  for (const item of value) {
    if (typeof item !== 'string' || !ALL_BLOCKS.has(item as SidebarBlockId)) continue
    const id = item as SidebarBlockId
    if (seen.has(id)) continue
    seen.add(id)
    ordered.push(id)
  }
  for (const id of DEFAULT_SIDEBAR_BLOCK_ORDER) {
    if (!seen.has(id)) ordered.push(id)
  }
  return ordered.length > 0 ? ordered : null
}

export function moveSidebarBlock(
  order: SidebarBlockId[],
  fromIndex: number,
  toIndex: number,
): SidebarBlockId[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= order.length ||
    toIndex >= order.length ||
    fromIndex === toIndex
  ) {
    return order
  }
  const next = [...order]
  const [item] = next.splice(fromIndex, 1)
  if (!item) return order
  next.splice(toIndex, 0, item)
  return next
}
