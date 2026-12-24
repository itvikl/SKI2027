import {describe, expect, it} from 'vitest'
import {balances, settle} from '../split'

describe('split', () => {
  it('balances sum to zero', () => {
    const net = balances([
      {by: 'a', amt: 90, w: ['a', 'b', 'c']},
      {by: 'b', amt: 30, w: ['a', 'b']},
    ])
    expect(Object.values(net).reduce((x, y) => x + y, 0)).toBeCloseTo(0)
    expect(net.a).toBeCloseTo(90 - 30 - 15)
  })

  it('settles with the fewest transfers', () => {
    const t = settle({a: 60, b: -20, c: -40})
    expect(t).toHaveLength(2)
    expect(t.reduce((s, x) => s + x.amt, 0)).toBeCloseTo(60)
    expect(t.every((x) => x.to === 'a')).toBe(true)
  })

  it('returns nothing when balanced', () => {
    expect(settle({a: 0, b: 0.001})).toEqual([])
  })
})
