import type { AtBatResult } from '@/types/scoring'
import type { BatterLine, BoxAtBat } from './types'

const HITS: AtBatResult[] = ['single', 'double', 'triple', 'home_run']
const NOT_AB: AtBatResult[] = ['walk', 'hit_by_pitch', 'sacrifice_fly', 'sacrifice_bunt']

function emptyLine(batterId: string): BatterLine {
  return {
    batterId,
    pa: 0,
    ab: 0,
    h: 0,
    doubles: 0,
    triples: 0,
    hr: 0,
    bb: 0,
    hbp: 0,
    sf: 0,
    sh: 0,
    k: 0,
    rbi: 0,
    avg: null,
    obp: null,
    slg: null,
  }
}

export function boxScore(atBats: BoxAtBat[]): BatterLine[] {
  const byId = new Map<string, BatterLine>()
  for (const row of atBats) {
    if (row.result === 'in_progress') continue
    const line = byId.get(row.batterId) ?? emptyLine(row.batterId)
    line.pa += 1
    line.rbi += row.rbi
    if (row.result === 'walk') line.bb += 1
    if (row.result === 'hit_by_pitch') line.hbp += 1
    if (row.result === 'sacrifice_fly') line.sf += 1
    if (row.result === 'sacrifice_bunt') line.sh += 1
    if (row.result === 'strikeout_swinging' || row.result === 'strikeout_looking') line.k += 1
    if (row.result === 'double') line.doubles += 1
    if (row.result === 'triple') line.triples += 1
    if (row.result === 'home_run') line.hr += 1
    if (HITS.includes(row.result)) line.h += 1
    if (!NOT_AB.includes(row.result)) line.ab += 1
    byId.set(row.batterId, line)
  }

  return [...byId.values()].map((line) => {
    const singles = line.h - line.doubles - line.triples - line.hr
    const tb = singles + 2 * line.doubles + 3 * line.triples + 4 * line.hr
    const obpDen = line.ab + line.bb + line.hbp + line.sf
    return {
      ...line,
      avg: line.ab === 0 ? null : line.h / line.ab,
      obp: obpDen === 0 ? null : (line.h + line.bb + line.hbp) / obpDen,
      slg: line.ab === 0 ? null : tb / line.ab,
    }
  })
}