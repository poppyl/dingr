export type SingleRole = 'admin' | 'coach' | 'player' | null
export type ClubRole = 'admin' | 'coach'
export type TeamRole = 'player' | 'coach'

export type Membership = {
  teamId: string
  teamName: string
  roles: TeamRole[]
}

export type StackedPerson = {
  singleRole: SingleRole
  clubRoles: ClubRole[]
  memberships: Membership[]
}

export function emptyPerson(singleRole: SingleRole): StackedPerson {
  return { singleRole, clubRoles: [], memberships: [] }
}

export function addClubRole(person: StackedPerson, role: ClubRole): StackedPerson {
  if (person.clubRoles.includes(role)) return person
  return { ...person, clubRoles: [...person.clubRoles, role] }
}

export function addTeamRole(
  person: StackedPerson,
  teamId: string,
  teamName: string,
  role: TeamRole,
): StackedPerson {
  const existing = person.memberships.find((membership) => membership.teamId === teamId)
  if (!existing) {
    return {
      ...person,
      memberships: [...person.memberships, { teamId, teamName, roles: [role] }],
    }
  }
  if (existing.roles.includes(role)) return person
  return {
    ...person,
    memberships: person.memberships.map((membership) =>
      membership.teamId === teamId
        ? { ...membership, roles: [...membership.roles, role] }
        : membership,
    ),
  }
}

export function copyStackedRoles(input: {
  singleRole: SingleRole
  memberships: { teamId: string; teamName: string }[]
}): StackedPerson {
  const clubRoles: ClubRole[] = []
  if (input.singleRole === 'admin') clubRoles.push('admin')
  if (input.singleRole === 'coach') clubRoles.push('coach')

  return {
    singleRole: input.singleRole,
    clubRoles,
    memberships: input.memberships.map((membership) => ({
      teamId: membership.teamId,
      teamName: membership.teamName,
      roles: input.singleRole === 'player' ? ['player'] : [],
    })),
  }
}

export function accessFromSingleRole(role: SingleRole) {
  return {
    canCreateFixtures: role === 'admin',
    canCoach: role === 'admin' || role === 'coach',
  }
}

export function screenAccess(person: StackedPerson) {
  const admin = person.clubRoles.includes('admin')
  const clubCoach = person.clubRoles.includes('coach')
  const coachedTeamIds = person.memberships
    .filter((membership) => membership.roles.includes('coach'))
    .map((membership) => membership.teamId)

  const canScoreFixture = (teamId: string) =>
    admin || clubCoach || coachedTeamIds.includes(teamId)

  return {
    canCreateFixtures: admin,
    canEditFixtures: admin,
    canOpenInvites: admin || clubCoach || coachedTeamIds.length > 0,
    canInviteAnyJob: admin,
    canAddActivity: admin || clubCoach,
    coachedTeamIds,
    canScoreFixture,
    canSetLineup: canScoreFixture,
  }
}

export function describeJobs(person: StackedPerson) {
  const jobs: string[] = []
  if (person.clubRoles.includes('admin')) jobs.push('Admin')
  if (person.clubRoles.includes('coach')) jobs.push('Coach')
  for (const membership of person.memberships) {
    for (const role of membership.roles) {
      jobs.push(`${role === 'coach' ? 'Coach' : 'Player'} · ${membership.teamName}`)
    }
  }
  return jobs.join(', ')
}
