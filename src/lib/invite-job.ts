import { addClubRole, addTeamRole, screenAccess, type StackedPerson } from './stacked-roles'

export type InviteJob =
  | { kind: 'club'; role: 'admin' | 'coach' }
  | { kind: 'team'; role: 'player' | 'coach'; teamId: string; teamName: string }

export type StoredInvite = {
  role: string | null
  teamId: string | null
  teamName: string | null
  status?: string | null
}

export function jobWords(job: InviteJob) {
  if (job.kind === 'club') return `${job.role} for the club`
  return `${job.role} for the ${job.teamName}`
}

export function jobFromStored(row: StoredInvite): InviteJob | null {
  if (row.role === 'admin') return { kind: 'club', role: 'admin' }
  if (row.role === 'coach' && !row.teamId) return { kind: 'club', role: 'coach' }
  if (row.role === 'coach' && row.teamId) {
    return { kind: 'team', role: 'coach', teamId: row.teamId, teamName: row.teamName || 'Team' }
  }
  if ((row.role === 'player' || row.role == null) && row.teamId) {
    return { kind: 'team', role: 'player', teamId: row.teamId, teamName: row.teamName || 'Team' }
  }
  return null
}

export function sendableJobs(
  person: StackedPerson,
  teams: { id: string; name: string }[],
): InviteJob[] {
  const access = screenAccess(person)
  if (!access.canOpenInvites) return []
  const jobs: InviteJob[] = []
  if (access.canInviteAnyJob) {
    jobs.push({ kind: 'club', role: 'admin' }, { kind: 'club', role: 'coach' })
  }
  const allowed = access.canInviteAnyJob || person.clubRoles.includes('coach')
    ? teams
    : teams.filter((team) =>
        person.memberships.some(
          (membership) => membership.teamId === team.id && membership.roles.includes('coach'),
        ),
      )
  for (const team of allowed) {
    jobs.push(
      { kind: 'team', role: 'coach', teamId: team.id, teamName: team.name },
      { kind: 'team', role: 'player', teamId: team.id, teamName: team.name },
    )
  }
  return jobs
}

export function applyJob(person: StackedPerson, job: InviteJob) {
  if (job.kind === 'club') {
    return { person: addClubRole(person, job.role), membershipTeamId: null as string | null }
  }
  return {
    person: addTeamRole(person, job.teamId, job.teamName, job.role),
    membershipTeamId: job.teamId,
  }
}

function emailsMatch(userEmail?: string | null, inviteEmail?: string | null) {
  if (!userEmail || !inviteEmail) return false
  return userEmail.trim().toLowerCase() === inviteEmail.trim().toLowerCase()
}

export function prepareAccept(
  signedIn: boolean,
  status: string | null,
  userEmail?: string | null,
  inviteEmail?: string | null,
) {
  if (!signedIn) return { action: 'sign-in' as const }
  if (status === 'pending') {
    if (!emailsMatch(userEmail, inviteEmail)) {
      return { action: 'stop' as const, message: 'This invite was sent to a different email.' }
    }
    return { action: 'add' as const }
  }
  if (status === 'accepted') {
    return { action: 'stop' as const, message: 'This invite has already been used.' }
  }
  return { action: 'stop' as const, message: 'This invite link is invalid or has expired.' }
}
