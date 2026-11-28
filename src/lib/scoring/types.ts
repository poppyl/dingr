import type { AtBatResult } from '@/types/scoring'

export type Runner = {
  id: string
  name: string
  isOpponent: boolean
}

export type GameState = {
  inning: number
  isTopInning: boolean
  outs: number
  balls: number
  strikes: number
  homeScore: number
  awayScore: number
  runnerFirst: Runner | null
  runnerSecond: Runner | null
  runnerThird: Runner | null
  homeBatterIndex: number
  awayBatterIndex: number
}

export type EnginePitch =
  | 'ball'
  | 'strike_called'
  | 'strike_swinging'
  | 'strike_foul'
  | 'hit_by_pitch'

export type PlayResult = Exclude<AtBatResult, 'in_progress'>

export type BoxAtBat = {
  batterId: string
  result: AtBatResult
  rbi: number
}

export type BatterLine = {
  batterId: string
  pa: number
  ab: number
  h: number
  doubles: number
  triples: number
  hr: number
  bb: number
  hbp: number
  sf: number
  sh: number
  k: number
  rbi: number
  avg: number | null
  obp: number | null
  slg: number | null
}

export type ApplyPlayResult = {
  state: GameState
  runs: number
  rbi: number
}

export type ApplyPitchResult = {
  state: GameState
  completed?: PlayResult
  runs: number
  rbi: number
}

export function emptyGameState(): GameState {
  return {
    inning: 1,
    isTopInning: true,
    outs: 0,
    balls: 0,
    strikes: 0,
    homeScore: 0,
    awayScore: 0,
    runnerFirst: null,
    runnerSecond: null,
    runnerThird: null,
    homeBatterIndex: 0,
    awayBatterIndex: 0,
  }
}