import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import { loadStackedPerson } from '@/lib/load-stacked-person'
import { screenAccess } from '@/lib/stacked-roles'
import ScoringInterface from './scoring-interface'
import { assignBattingOrders, opponentBattingOrder, type Batter } from '@/lib/batting-order'

export default async function ScoringSessionPage({ 
  params 
}: { 
  params: Promise<{ eventId: string; sessionId: string }> 
}) {
  const { eventId, sessionId } = await params
  const supabase = await createClient()
  
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Fetch session with game details
  const { data: session } = await supabase
    .from('scoring_sessions')
    .select(`
      id, status, event_id,
      event:events(
        id, title, team_id, opponent_team_id, is_home_game,
        home_team:teams!events_team_id_fkey(id, name),
        away_team:opponent_teams(id, name)
      )
    `)
    .eq('id', sessionId)
    .single()

  if (!session) notFound()

  // Normalize event - Supabase returns single relations as arrays sometimes
  const event = Array.isArray(session.event) ? session.event[0] : session.event
  const person = await loadStackedPerson(supabase, user.id)
  if (!event || !screenAccess(person).canScoreFixture(event.team_id)) {
    redirect(`/schedule/${eventId}`)
  }
  const opponentTeamId = event?.opponent_team_id

  // Fetch current base state (most recent)
  const { data: currentState } = await supabase
    .from('base_states')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  // Fetch home team lineup
  const { data: rawHomeLineup } = await supabase
    .from('game_lineups')
    .select(`
      id, batting_order, fielding_position,
      player:profiles(id, full_name)
    `)
    .eq('event_id', eventId)
    .order('batting_order')

  // Normalize lineup - player comes as array, convert to single object
  const homeLineup = (rawHomeLineup || []).map(item => ({
    id: item.id,
    batting_order: item.batting_order,
    fielding_position: item.fielding_position,
    player: Array.isArray(item.player) ? item.player[0] : item.player
  }))

  const { data: awayPlayers } = await supabase
    .from('opponent_players')
    .select('id, name, jersey_number')
    .eq('opponent_team_id', opponentTeamId)
    .order('jersey_number')

  const { data: opponentLineup } = await supabase
    .from('opponent_lineups')
    .select('batting_order, opponent_player_id')
    .eq('event_id', eventId)
    .order('batting_order')

  // Fetch current at-bat if one is in progress
  const { data: currentAtBat } = await supabase
    .from('at_bats')
    .select(`
      *,
      pitches(*)
    `)
    .eq('session_id', sessionId)
    .eq('result', 'in_progress')
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  const { data: recentPlays } = await supabase
    .from('at_bats')
    .select(`
      id, inning, is_home_team, result, rbi,
      batter:profiles!at_bats_batter_profile_id_fkey(full_name),
      opponent_batter:opponent_players!at_bats_batter_opponent_id_fkey(name)
    `)
    .eq('session_id', sessionId)
    .neq('result', 'in_progress')
    .order('created_at', { ascending: false })
    .limit(10)

  const halfInning = currentState?.inning ?? 1
  const halfIsHome = !(currentState?.is_top_inning ?? true)
  const { data: halfDone } = await supabase
    .from('at_bats')
    .select('id')
    .eq('session_id', sessionId)
    .eq('inning', halfInning)
    .eq('is_home_team', halfIsHome)
    .neq('result', 'in_progress')
  const completedPaThisHalf = halfDone?.length ?? 0

  // Normalize session.event for the component
  const normalizedSession = {
    ...session,
    event: event ? {
      ...event,
      home_team: Array.isArray(event.home_team) ? event.home_team[0] : event.home_team,
      away_team: Array.isArray(event.away_team) ? event.away_team[0] : event.away_team
    } : null
  }

  const ours: Batter[] = homeLineup
    .filter((item) => item.player?.id)
    .map((item) => ({
      id: item.player.id,
      name: item.player.full_name,
      kind: 'ours' as const,
    }))
  const theirs: Batter[] = opponentBattingOrder(awayPlayers || [], opponentLineup || [])
  const orders = assignBattingOrders({
    isHome: Boolean(event?.is_home_game),
    ours,
    theirs,
  })

  return (
    <ScoringInterface
      session={normalizedSession}
      currentState={currentState}
      homeOrder={orders.home}
      awayOrder={orders.away}
      currentAtBat={currentAtBat}
      recentPlays={recentPlays || []}
      userId={user.id}
      completedPaThisHalf={completedPaThisHalf}
    />
  )
}