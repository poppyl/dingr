import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import InviteForm from '../app/admin/invites/invite-form'
import { DashboardActions, FixtureActionLinks } from '../components/role-actions'
import {
  applyJob,
  jobFromStored,
  jobWords,
  prepareAccept,
  sendableJobs,
  type InviteJob,
} from './invite-job'
import { addClubRole, addTeamRole, describeJobs, emptyPerson } from './stacked-roles'

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: { token: 'sent-token' }, error: null }),
        }),
      }),
    }),
  }),
}))

afterEach(() => cleanup())

const teams = [
  { id: 'firsts', name: 'Firsts' },
  { id: 'seconds', name: 'Seconds' },
]

const admin = addClubRole(emptyPerson('admin'), 'admin')
const clubCoach = addClubRole(emptyPerson('coach'), 'coach')
const firstsCoach = addTeamRole(emptyPerson('coach'), 'firsts', 'Firsts', 'coach')
const player = addTeamRole(emptyPerson('player'), 'firsts', 'Firsts', 'player')

function wordsOn(person: typeof admin) {
  return sendableJobs(person, teams).map(jobWords)
}

describe('an invite names one job', () => {
  it('lets an admin send an admin, a club coach, a team coach, or a team player', () => {
    expect(wordsOn(admin)).toEqual([
      'admin for the club',
      'coach for the club',
      'coach for the Firsts',
      'player for the Firsts',
      'coach for the Seconds',
      'player for the Seconds',
    ])
  })

  it('lets a club coach send a player or a coach of any named team, and not a club job', () => {
    expect(wordsOn(clubCoach)).toEqual([
      'coach for the Firsts',
      'player for the Firsts',
      'coach for the Seconds',
      'player for the Seconds',
    ])
  })

  it('lets a team coach send a player or a coach only for that team', () => {
    expect(wordsOn(firstsCoach)).toEqual(['coach for the Firsts', 'player for the Firsts'])
  })

  it('offers a team coach only their own team on the form', () => {
    render(<InviteForm teams={teams} person={firstsCoach} userId="user-1" />)
    const team = screen.getByLabelText('Team')
    expect(team.textContent).toContain('Firsts')
    expect(team.textContent).not.toContain('Seconds')
    expect(screen.queryByRole('option', { name: 'admin for the club' })).toBeNull()
  })

  it('gives a player no invite jobs', () => {
    expect(sendableJobs(player, teams)).toEqual([])
  })

  it('asks for a team only when the job is on a team', async () => {
    const user = userEvent.setup()
    render(<InviteForm teams={teams} person={admin} userId="user-1" />)
    expect(screen.getAllByText('admin for the club').length).toBeGreaterThan(0)
    expect(screen.queryByLabelText('Team')).toBeNull()
    await user.selectOptions(screen.getByLabelText('Job'), 'team-player')
    expect(screen.getByLabelText('Team')).toBeTruthy()
    expect(screen.getByText('player for the Firsts')).toBeTruthy()
  })

  it('shows a player no invite screen', () => {
    const { container } = render(<InviteForm teams={teams} person={player} userId="user-1" />)
    expect(container.textContent).toBe('')
  })

  it('reads a stored invite as one job and never as a replacement', () => {
    const stored: InviteJob[] = [
      jobFromStored({ role: 'admin', teamId: 'firsts', teamName: 'Firsts' })!,
      jobFromStored({ role: 'coach', teamId: null, teamName: null })!,
      jobFromStored({ role: 'coach', teamId: 'firsts', teamName: 'Firsts' })!,
      jobFromStored({ role: null, teamId: 'firsts', teamName: 'Firsts' })!,
    ]
    expect(stored.map(jobWords)).toEqual([
      'admin for the club',
      'coach for the club',
      'coach for the Firsts',
      'player for the Firsts',
    ])
    const pages = [
      'src/app/admin/invites/invite-form.tsx',
      'src/app/admin/invites/invite-list.tsx',
      'src/app/invite/[token]/page.tsx',
    ]
    for (const file of pages) {
      expect(readFileSync(path.join(process.cwd(), file), 'utf8').toLowerCase()).not.toContain('replace')
    }
  })
})

describe('accepting an invite adds the job', () => {
  it('keeps an admin who accepts a player invite as an admin and a player', () => {
    const next = applyJob(admin, { kind: 'team', role: 'player', teamId: 'firsts', teamName: 'Firsts' })
    expect(next.person.clubRoles).toEqual(['admin'])
    expect(next.person.memberships).toEqual([
      { teamId: 'firsts', teamName: 'Firsts', roles: ['player'] },
    ])
    expect(next.membershipTeamId).toBe('firsts')
    expect(next.person.singleRole).toBe(admin.singleRole)
  })

  it('keeps a player who accepts an admin invite as a player and an admin', () => {
    const next = applyJob(player, { kind: 'club', role: 'admin' })
    expect(next.person.clubRoles).toEqual(['admin'])
    expect(next.person.memberships[0].roles).toEqual(['player'])
    expect(next.membershipTeamId).toBeNull()
  })

  it('names both teams when a coach accepts a coach invite for the other team', () => {
    const next = applyJob(firstsCoach, { kind: 'team', role: 'coach', teamId: 'seconds', teamName: 'Seconds' })
    expect(describeJobs(next.person)).toBe('coach for the Firsts, coach for the Seconds')
  })

  it('keeps a player who accepts a club coach invite as a player and a club coach', () => {
    const next = applyJob(player, { kind: 'club', role: 'coach' })
    expect(describeJobs(next.person)).toBe('coach for the club, player for the Firsts')
  })

  it('keeps a club coach who accepts a player invite as a club coach and a player', () => {
    const next = applyJob(clubCoach, { kind: 'team', role: 'player', teamId: 'seconds', teamName: 'Seconds' })
    expect(describeJobs(next.person)).toBe('coach for the club, player for the Seconds')
  })

  it('leaves one copy when the job is already held and leaves the other team alone', () => {
    const again = applyJob(player, { kind: 'team', role: 'player', teamId: 'firsts', teamName: 'Firsts' })
    expect(again.person.memberships).toEqual([
      { teamId: 'firsts', teamName: 'Firsts', roles: ['player'] },
    ])
    const other = applyJob(player, { kind: 'team', role: 'coach', teamId: 'seconds', teamName: 'Seconds' })
    expect(other.person.memberships[0]).toEqual({ teamId: 'firsts', teamName: 'Firsts', roles: ['player'] })
  })

  it('lists every club role and every team role on the dashboard', () => {
    const person = applyJob(
      applyJob(addClubRole(player, 'coach'), { kind: 'club', role: 'admin' }).person,
      { kind: 'team', role: 'coach', teamId: 'seconds', teamName: 'Seconds' },
    ).person
    expect(describeJobs(person)).toBe(
      'admin for the club, coach for the club, player for the Firsts, coach for the Seconds',
    )
  })

  it('adds no job from a used invite, and adds none until the person is signed in', () => {
    expect(prepareAccept(true, 'accepted')).toEqual({
      action: 'stop',
      message: 'This invite has already been used.',
    })
    expect(prepareAccept(true, 'expired')).toEqual({
      action: 'stop',
      message: 'This invite link is invalid or has expired.',
    })
    expect(prepareAccept(false, 'pending')).toEqual({ action: 'sign-in' })
    expect(prepareAccept(true, 'pending', 'Ada@Club.test', 'ada@club.test')).toEqual({ action: 'add' })
    expect(prepareAccept(true, 'pending', 'other@club.test', 'ada@club.test')).toEqual({
      action: 'stop',
      message: 'This invite was sent to a different email.',
    })
    expect(prepareAccept(true, 'pending')).toEqual({
      action: 'stop',
      message: 'This invite was sent to a different email.',
    })
    const page = readFileSync(path.join(process.cwd(), 'src/app/invite/[token]/complete/page.tsx'), 'utf8')
    expect(page).not.toContain(".from('profiles')")
    expect(page).not.toContain('profiles.role')
    const migration = readFileSync(
      path.join(process.cwd(), 'supabase/migrations/20261128140000_invite_team_optional.sql'),
      'utf8',
    )
    expect(migration).toContain('alter table invites alter column team_id drop not null')
  })

  it('keeps the actions of the jobs the person already had', () => {
    const stacked = applyJob(admin, { kind: 'team', role: 'player', teamId: 'firsts', teamName: 'Firsts' }).person
    render(
      <>
        <DashboardActions person={stacked} />
        <FixtureActionLinks person={stacked} teamId="seconds" eventId="game-1" isGame showEdit={false} />
      </>,
    )
    expect(screen.getByRole('link', { name: /Invitations/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Score Game' })).toBeTruthy()
  })
})
