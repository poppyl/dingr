import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  accessFromSingleRole,
  addClubRole,
  addTeamRole,
  copyStackedRoles,
  emptyPerson,
  screenAccess,
} from './stacked-roles'

describe('stacked roles copy', () => {
  it('keeps admin and coach together when the person also has a team role', () => {
    const person = addTeamRole(
      addClubRole(addClubRole(emptyPerson('player'), 'admin'), 'coach'),
      'firsts',
      'Firsts',
      'player',
    )
    expect(person.clubRoles).toEqual(['admin', 'coach'])
    expect(person.memberships).toEqual([
      { teamId: 'firsts', teamName: 'Firsts', roles: ['player'] },
    ])
    expect(person.singleRole).toBe('player')
  })

  it('lets one team hold player and coach, and names the team', () => {
    const person = addTeamRole(
      addTeamRole(emptyPerson(null), 'firsts', 'Firsts', 'player'),
      'firsts',
      'Firsts',
      'coach',
    )
    expect(person.memberships[0]).toEqual({
      teamId: 'firsts',
      teamName: 'Firsts',
      roles: ['player', 'coach'],
    })
  })

  it('holds roles on two teams', () => {
    const person = addTeamRole(
      addTeamRole(emptyPerson('player'), 'firsts', 'Firsts', 'player'),
      'seconds',
      'Seconds',
      'coach',
    )
    expect(person.memberships.map((membership) => membership.teamName)).toEqual(['Firsts', 'Seconds'])
  })

  it('copies an admin to the admin club role and does not give them a player role', () => {
    const person = copyStackedRoles({
      singleRole: 'admin',
      memberships: [{ teamId: 'firsts', teamName: 'Firsts' }],
    })
    expect(person.clubRoles).toEqual(['admin'])
    expect(person.memberships[0].roles).toEqual([])
    expect(person.singleRole).toBe('admin')
  })

  it('copies a coach to the coach club role and does not give them a team coach role', () => {
    const person = copyStackedRoles({
      singleRole: 'coach',
      memberships: [{ teamId: 'firsts', teamName: 'Firsts' }],
    })
    expect(person.clubRoles).toEqual(['coach'])
    expect(person.memberships[0].roles).toEqual([])
  })

  it('copies a player onto each team they already belong to', () => {
    const person = copyStackedRoles({
      singleRole: 'player',
      memberships: [
        { teamId: 'firsts', teamName: 'Firsts' },
        { teamId: 'seconds', teamName: 'Seconds' },
      ],
    })
    expect(person.clubRoles).toEqual([])
    expect(person.memberships).toEqual([
      { teamId: 'firsts', teamName: 'Firsts', roles: ['player'] },
      { teamId: 'seconds', teamName: 'Seconds', roles: ['player'] },
    ])
  })

  it('copies a person onto the same actions the single role had', () => {
    const admin = copyStackedRoles({
      singleRole: 'admin',
      memberships: [{ teamId: 'firsts', teamName: 'Firsts' }],
    })
    const coach = copyStackedRoles({
      singleRole: 'coach',
      memberships: [{ teamId: 'firsts', teamName: 'Firsts' }],
    })
    const player = copyStackedRoles({
      singleRole: 'player',
      memberships: [{ teamId: 'firsts', teamName: 'Firsts' }],
    })
    expect(screenAccess(admin).canCreateFixtures).toBe(accessFromSingleRole('admin').canCreateFixtures)
    expect(screenAccess(admin).canScoreFixture('seconds')).toBe(accessFromSingleRole('admin').canCoach)
    expect(screenAccess(coach).canCreateFixtures).toBe(false)
    expect(screenAccess(coach).canScoreFixture('seconds')).toBe(accessFromSingleRole('coach').canCoach)
    expect(screenAccess(player).canScoreFixture('firsts')).toBe(false)
    expect(screenAccess(player).canOpenInvites).toBe(false)
  })

  it('leaves the single role column in place', () => {
    const sql = readFileSync('supabase/migrations/20261128120000_stacked_roles.sql', 'utf8')
    expect(sql.toLowerCase()).not.toContain('drop column')
    expect(sql).toContain('profile_club_roles')
    expect(sql).toContain('team_roles')
  })
})
