export type Batter = {
  id: string
  name: string
  kind: 'ours' | 'opponent'
  jersey?: number
}

export function opponentBattingOrder(
  players: { id: string; name: string; jersey_number?: number | null }[],
  lineup: { opponent_player_id: string }[],
): Batter[] {
  const byId = new Map(players.map((player) => [player.id, player]))
  const picked = lineup
    .map((row) => byId.get(row.opponent_player_id))
    .filter((player): player is NonNullable<typeof player> => Boolean(player))
  const source = picked.length > 0 ? picked : players
  return source.map((player) => ({
    id: player.id,
    name: player.name,
    kind: 'opponent' as const,
    jersey: player.jersey_number ?? undefined,
  }))
}

export function assignBattingOrders(input: {
  isHome: boolean
  ours: Batter[]
  theirs: Batter[]
}) {
  if (input.isHome) return { home: input.ours, away: input.theirs }
  return { home: input.theirs, away: input.ours }
}
