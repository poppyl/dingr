import { describe, expect, it } from 'vitest'
import { applyPitch, applyPlay } from './state'
import { mapUiPitch } from './codes'
import { emptyGameState, type Runner } from './types'

const batter: Runner = { id: 'b1', name: 'Casey', isOpponent: true }

describe('mapUiPitch', () => {
  it('maps strike_looking to strike_called', () => {
    expect(mapUiPitch('strike_looking')).toBe('strike_called')
  })
})

describe('applyPitch count', () => {
  it('increments balls on a ball', () => {
    const { state, completed } = applyPitch(emptyGameState(), 'ball', batter)
    expect(state.balls).toBe(1)
    expect(completed).toBeUndefined()
  })

  it('increments strikes on a called strike', () => {
    const { state } = applyPitch(emptyGameState(), 'strike_called', batter)
    expect(state.strikes).toBe(1)
  })

  it('leaves strikes at 2 on a foul', () => {
    const start = { ...emptyGameState(), strikes: 2 }
    const { state, completed } = applyPitch(start, 'strike_foul', batter)
    expect(state.strikes).toBe(2)
    expect(completed).toBeUndefined()
  })

  it('throws on an unknown pitch', () => {
    expect(() =>
      applyPitch(emptyGameState(), 'balk' as 'ball', batter),
    ).toThrow()
  })
})

describe('applyPlay walk force', () => {
  it('does not move a runner on second when first is empty', () => {
    const r2: Runner = { id: 'r2', name: 'Jordan', isOpponent: true }
    const start = { ...emptyGameState(), runnerSecond: r2 }
    const { state, runs, rbi } = applyPlay(start, 'walk', batter)
    expect(state.runnerFirst).toEqual(batter)
    expect(state.runnerSecond).toEqual(r2)
    expect(state.runnerThird).toBeNull()
    expect(runs).toBe(0)
    expect(rbi).toBe(0)
  })

  it('scores one on a bases-loaded walk', () => {
    const r1: Runner = { id: 'r1', name: 'A', isOpponent: true }
    const r2: Runner = { id: 'r2', name: 'B', isOpponent: true }
    const r3: Runner = { id: 'r3', name: 'C', isOpponent: true }
    const start = {
      ...emptyGameState(),
      runnerFirst: r1,
      runnerSecond: r2,
      runnerThird: r3,
    }
    const { state, runs, rbi } = applyPlay(start, 'walk', batter)
    expect(runs).toBe(1)
    expect(rbi).toBe(1)
    expect(state.awayScore).toBe(1)
    expect(state.runnerFirst).toEqual(batter)
    expect(state.runnerSecond).toEqual(r1)
    expect(state.runnerThird).toEqual(r2)
    expect(state.balls).toBe(0)
    expect(state.strikes).toBe(0)
    expect(state.awayBatterIndex).toBe(1)
  })
})

describe('applyPitch completions', () => {
  it('completes a walk on ball four', () => {
    const start = { ...emptyGameState(), balls: 3 }
    const { state, completed } = applyPitch(start, 'ball', batter)
    expect(completed).toBe('walk')
    expect(state.runnerFirst).toEqual(batter)
    expect(state.balls).toBe(0)
  })

  it('completes strikeout_looking on a called third strike', () => {
    const start = { ...emptyGameState(), strikes: 2 }
    const { state, completed } = applyPitch(start, 'strike_called', batter)
    expect(completed).toBe('strikeout_looking')
    expect(state.outs).toBe(1)
    expect(state.runnerFirst).toBeNull()
  })

  it('completes hit_by_pitch', () => {
    const { completed, state } = applyPitch(emptyGameState(), 'hit_by_pitch', batter)
    expect(completed).toBe('hit_by_pitch')
    expect(state.runnerFirst).toEqual(batter)
  })
})

describe('applyPlay hits and outs', () => {
  it('scores 3 on a home run with two on', () => {
    const r1: Runner = { id: 'r1', name: 'A', isOpponent: true }
    const r2: Runner = { id: 'r2', name: 'B', isOpponent: true }
    const start = { ...emptyGameState(), runnerFirst: r1, runnerSecond: r2 }
    const { state, runs, rbi } = applyPlay(start, 'home_run', batter)
    expect(runs).toBe(3)
    expect(rbi).toBe(3)
    expect(state.awayScore).toBe(3)
    expect(state.runnerFirst).toBeNull()
    expect(state.runnerSecond).toBeNull()
    expect(state.runnerThird).toBeNull()
  })

  it('clears runners and flips to the bottom on the third out', () => {
    const start = { ...emptyGameState(), outs: 2, runnerFirst: batter }
    const { state } = applyPlay(start, 'groundout', batter)
    expect(state.outs).toBe(0)
    expect(state.isTopInning).toBe(false)
    expect(state.inning).toBe(1)
    expect(state.runnerFirst).toBeNull()
  })

  it('increments inning on a third out in the bottom', () => {
    const start = { ...emptyGameState(), isTopInning: false, outs: 2 }
    const { state } = applyPlay(start, 'flyout', batter)
    expect(state.inning).toBe(2)
    expect(state.isTopInning).toBe(true)
    expect(state.outs).toBe(0)
  })

  it('scores the runner from third on a sacrifice fly', () => {
    const r1: Runner = { id: 'r1', name: 'A', isOpponent: true }
    const r3: Runner = { id: 'r3', name: 'C', isOpponent: true }
    const start = { ...emptyGameState(), runnerFirst: r1, runnerThird: r3 }
    const { state, runs, rbi } = applyPlay(start, 'sacrifice_fly', batter)
    expect(runs).toBe(1)
    expect(rbi).toBe(1)
    expect(state.outs).toBe(1)
    expect(state.runnerThird).toBeNull()
    expect(state.runnerFirst).toEqual(r1)
  })

  it('puts the batter on first on an error and awards no RBI', () => {
    const r2: Runner = { id: 'r2', name: 'B', isOpponent: true }
    const start = { ...emptyGameState(), runnerSecond: r2 }
    const { state, runs, rbi } = applyPlay(start, 'error', batter)
    expect(state.runnerFirst).toEqual(batter)
    expect(state.runnerSecond).toEqual(r2)
    expect(runs).toBe(0)
    expect(rbi).toBe(0)
  })

  it('throws on an unknown play result', () => {
    expect(() =>
      applyPlay(emptyGameState(), 'bunt' as 'single', batter),
    ).toThrow()
  })

  it('wraps an eight-batter side after eight PAs, not a ghost ninth', () => {
    let state = emptyGameState()
    for (let i = 0; i < 8; i++) {
      state = applyPlay(state, 'walk', batter, { home: 9, away: 8 }).state
    }
    expect(state.awayBatterIndex).toBe(0)
    expect(state.isTopInning).toBe(true)
    const ninth = applyPlay(emptyGameState(), 'walk', batter)
    expect(ninth.state.awayBatterIndex).toBe(1)
  })
})