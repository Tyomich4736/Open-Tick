import {
  DEFAULT_SIDEBAR_BLOCK_ORDER,
  SIDEBAR_BLOCK_ORDER_KEY,
  moveSidebarBlock,
  parseSidebarBlockOrder,
  type SidebarBlockId,
} from '@shared/sidebarBlockOrder'
import { createPersistedSettingHook } from '@/hooks/createPersistedSettingHook'

const setting = createPersistedSettingHook<SidebarBlockId[]>({
  key: SIDEBAR_BLOCK_ORDER_KEY,
  defaultValue: DEFAULT_SIDEBAR_BLOCK_ORDER,
  parse: parseSidebarBlockOrder,
})

export function useSidebarBlockOrder() {
  const [order, setOrder] = setting.useSetting()

  return {
    order,
    setOrder,
    moveBlock: (fromIndex: number, toIndex: number) => {
      setOrder(moveSidebarBlock(order, fromIndex, toIndex))
    },
  }
}
