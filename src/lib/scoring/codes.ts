import type { PlayResult } from './types'
import type { EnginePitch } from './types'

export const RETROSHEET_ALIAS: Record<PlayResult, string> = {
  single: 'S',
  double: 'D',
  triple: 'T',
  home_run: 'HR',
  strikeout_swinging: 'K',
  strikeout_looking: 'K',
  groundout: 'GO',
  flyout: 'FO',
  lineout: 'LO',
  popout: 'PO',
  walk: 'BB',
  hit_by_pitch: 'HP',
  error: 'E',
  fielders_choice: 'FC',
  sacrifice_fly: 'SF',
  sacrifice_bunt: 'SH',
  double_play: 'DP',
}

export function mapUiPitch(ui: string): EnginePitch {
  if (ui === 'strike_looking') return 'strike_called'
  if (
    ui === 'ball' ||
    ui === 'strike_called' ||
    ui === 'strike_swinging' ||
    ui === 'strike_foul' ||
    ui === 'hit_by_pitch'
  ) {
    return ui
  }
  throw new Error(`unknown pitch: ${ui}`)
}