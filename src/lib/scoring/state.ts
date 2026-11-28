import type {
  ApplyPitchResult,
  EnginePitch,
  GameState,
  Runner,
} from './types'

export function applyPitch(
  state: GameState,
  pitch: EnginePitch,
  _batter: Runner,
): ApplyPitchResult {
  switch (pitch) {
    case 'ball':
      return { state: { ...state, balls: state.balls + 1 }, runs: 0, rbi: 0 }
    case 'strike_called':
    case 'strike_swinging':
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'strike_foul':
      if (state.strikes >= 2) return { state, runs: 0, rbi: 0 }
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'hit_by_pitch':
      throw new Error('applyPitch completion not implemented')
    default: {
      const _exhaustive: never = pitch
      throw new Error(`unknown pitch: ${_exhaustive}`)
    }
  }
}