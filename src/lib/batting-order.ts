export type Batter = {
  id: string
  name: string
  kind: 'ours' | 'opponent'
  jersey?: number
}

export function assignBattingOrders(input: {
  isHome: boolean
  ours: Batter[]
  theirs: Batter[]
}) {
  if (input.isHome) return { home: input.ours, away: input.theirs }
  return { home: input.theirs, away: input.ours }
}
