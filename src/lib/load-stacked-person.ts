import {
  addClubRole,
  addTeamRole,
  emptyPerson,
  type ClubRole,
  type StackedPerson,
  type TeamRole,
} from './stacked-roles'

type Row = Record<string, any>

export async function loadStackedPerson(
  supabase: { from: (table: string) => any },
  profileId: string,
): Promise<StackedPerson> {
  const { data: clubRows } = await supabase
    .from('profile_club_roles')
    .select('role')
    .eq('profile_id', profileId)
  const { data: teamRows } = await supabase
    .from('team_roles')
    .select('role, team_id, team:teams(name)')
    .eq('profile_id', profileId)

  let person = emptyPerson(null)
  for (const row of (clubRows ?? []) as Row[]) {
    if (row.role === 'admin' || row.role === 'coach') {
      person = addClubRole(person, row.role as ClubRole)
    }
  }
  for (const row of (teamRows ?? []) as Row[]) {
    const team = Array.isArray(row.team) ? row.team[0] : row.team
    if (row.role === 'player' || row.role === 'coach') {
      person = addTeamRole(
        person,
        row.team_id,
        team?.name || 'Team',
        row.role as TeamRole,
      )
    }
  }
  return person
}
