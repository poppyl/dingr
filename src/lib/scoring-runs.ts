const SCORED_ON_THE_BASES = ['single', 'double', 'triple', 'home_run', 'walk', 'hit_by_pitch']

export function runsOnPlay(
  result: string,
  bases: { runnerFirst: unknown; runnerSecond: unknown; runnerThird: unknown },
) {
  if (!SCORED_ON_THE_BASES.includes(result)) return 0
  let runs = 0
  if (bases.runnerThird) runs += 1
  if ((result === 'double' || result === 'triple' || result === 'home_run') && bases.runnerSecond) runs += 1
  if ((result === 'triple' || result === 'home_run') && bases.runnerFirst) runs += 1
  if (result === 'home_run') runs += 1
  return runs
}
