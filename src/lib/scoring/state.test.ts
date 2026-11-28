import { describe, expect, it } from 'vitest'
import { applyPitch } from './state'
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