import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SIDEBAR_BLOCK_ORDER,
  moveSidebarBlock,
  parseSidebarBlockOrder,
} from '../../shared/sidebarBlockOrder'

describe('sidebarBlockOrder', () => {
  it('parses a valid order and fills missing blocks', () => {
    expect(parseSidebarBlockOrder(['tags', 'projects'])).toEqual(['tags', 'projects'])
    expect(parseSidebarBlockOrder(['tags'])).toEqual(['tags', 'projects'])
    expect(parseSidebarBlockOrder(['tags', 'tags', 'nope'])).toEqual(['tags', 'projects'])
  })

  it('rejects non-arrays', () => {
    expect(parseSidebarBlockOrder(null)).toBeNull()
    expect(parseSidebarBlockOrder('tags')).toBeNull()
  })

  it('moves blocks within the order', () => {
    expect(moveSidebarBlock(DEFAULT_SIDEBAR_BLOCK_ORDER, 0, 1)).toEqual(['tags', 'projects'])
    expect(moveSidebarBlock(['tags', 'projects'], 1, 0)).toEqual(['projects', 'tags'])
    expect(moveSidebarBlock(DEFAULT_SIDEBAR_BLOCK_ORDER, 0, 0)).toEqual(DEFAULT_SIDEBAR_BLOCK_ORDER)
  })
})
