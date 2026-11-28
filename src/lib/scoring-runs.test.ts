import { describe, expect, it } from 'vitest'
import { runsOnPlay } from './scoring-runs'

const empty = { runnerFirst: null, runnerSecond: null, runnerThird: null }
const loaded = { runnerFirst: 'a', runnerSecond: 'b', runnerThird: 'c' }

describe('runs on a play', () => {
  it('scores a runner from third on a walk once', () => {
    expect(runsOnPlay('walk', { ...empty, runnerThird: 'c' })).toBe(1)
    expect(runsOnPlay('walk', empty)).toBe(0)
  })

  it('scores everyone including the batter on a home run', () => {
    expect(runsOnPlay('home_run', loaded)).toBe(4)
    expect(runsOnPlay('home_run', empty)).toBe(1)
  })

  it('does not score an out', () => {
    expect(runsOnPlay('strikeout_looking', loaded)).toBe(0)
  })
})
