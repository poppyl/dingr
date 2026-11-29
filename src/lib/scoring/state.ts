import type {
  ApplyPitchResult,
  ApplyPlayResult,
  EnginePitch,
  GameState,
  PlayResult,
  Runner,
} from './types'

const OUT_RESULTS: PlayResult[] = [
  'strikeout_swinging',
  'strikeout_looking',
  'groundout',
  'flyout',
  'lineout',
  'popout',
  'double_play',
  'sacrifice_fly',
  'sacrifice_bunt',
]

function outsFrom(result: PlayResult): number {
  if (result === 'double_play') return 2
  return OUT_RESULTS.includes(result) ? 1 : 0
}

function addRuns(state: GameState, runs: number): GameState {
  if (runs === 0) return state
  if (state.isTopInning) return { ...state, awayScore: state.awayScore + runs }
  return { ...state, homeScore: state.homeScore + runs }
}

function forceWalk(state: GameState, batter: Runner): { bases: Pick<GameState, 'runnerFirst' | 'runnerSecond' | 'runnerThird'>; runs: number } {
  const r1 = state.runnerFirst
  const r2 = state.runnerSecond
  const r3 = state.runnerThird
  if (!r1) {
    return { bases: { runnerFirst: batter, runnerSecond: r2, runnerThird: r3 }, runs: 0 }
  }
  if (!r2) {
    return { bases: { runnerFirst: batter, runnerSecond: r1, runnerThird: r3 }, runs: 0 }
  }
  if (!r3) {
    return { bases: { runnerFirst: batter, runnerSecond: r1, runnerThird: r2 }, runs: 0 }
  }
  return { bases: { runnerFirst: batter, runnerSecond: r1, runnerThird: r2 }, runs: 1 }
}

export type OrderLengths = { home: number; away: number }

function wrapLen(length: number) {
  return length > 0 ? length : 1
}

function advanceSlot(state: GameState, lengths: OrderLengths = { home: 9, away: 9 }): GameState {
  if (state.isTopInning) {
    return { ...state, awayBatterIndex: (state.awayBatterIndex + 1) % wrapLen(lengths.away) }
  }
  return { ...state, homeBatterIndex: (state.homeBatterIndex + 1) % wrapLen(lengths.home) }
}

function endHalfIfNeeded(state: GameState, playOuts: number): GameState {
  const outs = state.outs + playOuts
  if (outs < 3) return { ...state, outs }
  const flipped = state.isTopInning
    ? { ...state, isTopInning: false, inning: state.inning, outs: 0 }
    : { ...state, isTopInning: true, inning: state.inning + 1, outs: 0 }
  return {
    ...flipped,
    runnerFirst: null,
    runnerSecond: null,
    runnerThird: null,
    balls: 0,
    strikes: 0,
  }
}

export function applyPlay(
  state: GameState,
  result: PlayResult,
  batter: Runner,
  lengths: OrderLengths = { home: 9, away: 9 },
): ApplyPlayResult {
  let bases = {
    runnerFirst: state.runnerFirst,
    runnerSecond: state.runnerSecond,
    runnerThird: state.runnerThird,
  }
  let runs = 0

  switch (result) {
    case 'walk':
    case 'hit_by_pitch': {
      const forced = forceWalk(state, batter)
      bases = forced.bases
      runs = forced.runs
      break
    }
    case 'strikeout_swinging':
    case 'strikeout_looking':
    case 'groundout':
    case 'flyout':
    case 'lineout':
    case 'popout':
    case 'double_play':
    case 'sacrifice_bunt':
      break
    case 'single': {
      runs = state.runnerThird ? 1 : 0
      bases = {
        runnerFirst: batter,
        runnerSecond: state.runnerFirst,
        runnerThird: state.runnerSecond,
      }
      break
    }
    case 'double': {
      runs = (state.runnerThird ? 1 : 0) + (state.runnerSecond ? 1 : 0)
      bases = {
        runnerFirst: null,
        runnerSecond: batter,
        runnerThird: state.runnerFirst,
      }
      break
    }
    case 'triple': {
      runs =
        (state.runnerThird ? 1 : 0) +
        (state.runnerSecond ? 1 : 0) +
        (state.runnerFirst ? 1 : 0)
      bases = {
        runnerFirst: null,
        runnerSecond: null,
        runnerThird: batter,
      }
      break
    }
    case 'home_run': {
      runs =
        1 +
        (state.runnerThird ? 1 : 0) +
        (state.runnerSecond ? 1 : 0) +
        (state.runnerFirst ? 1 : 0)
      bases = { runnerFirst: null, runnerSecond: null, runnerThird: null }
      break
    }
    case 'error':
    case 'fielders_choice': {
      // shortcut: FC/error do not put another runner out or advance trailing runners; upgrade when the advancement modal is wired.
      bases = {
        runnerFirst: batter,
        runnerSecond: state.runnerSecond,
        runnerThird: state.runnerThird,
      }
      break
    }
    case 'sacrifice_fly': {
      runs = state.runnerThird ? 1 : 0
      bases = {
        runnerFirst: state.runnerFirst,
        runnerSecond: state.runnerSecond,
        runnerThird: null,
      }
      break
    }
    default: {
      const _exhaustive: never = result
      throw new Error(`unknown play: ${_exhaustive}`)
    }
  }

  const rbi = result === 'error' || result === 'fielders_choice' ? 0 : runs
  let next: GameState = {
    ...addRuns({ ...state, ...bases }, runs),
    balls: 0,
    strikes: 0,
  }
  next = endHalfIfNeeded(next, outsFrom(result))
  const slotted = advanceSlot({ ...next, isTopInning: state.isTopInning }, lengths)
  next = {
    ...next,
    homeBatterIndex: slotted.homeBatterIndex,
    awayBatterIndex: slotted.awayBatterIndex,
  }
  return { state: next, runs, rbi }
}

export function applyPitch(
  state: GameState,
  pitch: EnginePitch,
  batter: Runner,
  lengths: OrderLengths = { home: 9, away: 9 },
): ApplyPitchResult {
  const complete = (result: PlayResult): ApplyPitchResult => {
    const play = applyPlay(state, result, batter, lengths)
    return { state: play.state, completed: result, runs: play.runs, rbi: play.rbi }
  }

  switch (pitch) {
    case 'ball':
      if (state.balls >= 3) return complete('walk')
      return { state: { ...state, balls: state.balls + 1 }, runs: 0, rbi: 0 }
    case 'strike_called':
      if (state.strikes >= 2) return complete('strikeout_looking')
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'strike_swinging':
      if (state.strikes >= 2) return complete('strikeout_swinging')
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'strike_foul':
      if (state.strikes >= 2) return { state, runs: 0, rbi: 0 }
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'hit_by_pitch':
      return complete('hit_by_pitch')
    default: {
      const _exhaustive: never = pitch
      throw new Error(`unknown pitch: ${_exhaustive}`)
    }
  }
}