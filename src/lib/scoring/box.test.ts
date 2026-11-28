import { describe, expect, it } from 'vitest'
import { boxScore } from './box'
import type { BoxAtBat } from './types'

const pa = (result: BoxAtBat['result'], rbi = 0): BoxAtBat => ({
  batterId: 'p1',
  result,
  rbi,
})

describe('boxScore', () => {
  it('does not count a sacrifice fly as an at-bat', () => {
    const [line] = boxScore([pa('sacrifice_fly', 1)])
    expect(line.pa).toBe(1)
    expect(line.ab).toBe(0)
    expect(line.sf).toBe(1)
    expect(line.rbi).toBe(1)
    expect(line.avg).toBeNull()
  })

  it('does not count a walk as an at-bat', () => {
    const [line] = boxScore([pa('walk')])
    expect(line.pa).toBe(1)
    expect(line.ab).toBe(0)
    expect(line.bb).toBe(1)
    expect(line.h).toBe(0)
  })

  it('computes AVG, OBP, and SLG on a mixed line', () => {
    const [line] = boxScore([
      pa('single'),
      pa('walk'),
      pa('sacrifice_fly', 1),
    ])
    expect(line.ab).toBe(1)
    expect(line.h).toBe(1)
    expect(line.avg).toBe(1)
    expect(line.obp).toBeCloseTo(2 / 3)
    expect(line.slg).toBe(1)
  })
})