import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DashboardActions, FixtureActionLinks } from './role-actions'
import {
  addClubRole,
  addTeamRole,
  copyStackedRoles,
  emptyPerson,
  type StackedPerson,
} from '@/lib/stacked-roles'

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}))

afterEach(() => cleanup())

const firsts = { teamId: 'firsts', teamName: 'Firsts' }
const seconds = { teamId: 'seconds', teamName: 'Seconds' }

function renderFixture(person: StackedPerson, teamId: string) {
  render(<FixtureActionLinks person={person} eventId="game-1" teamId={teamId} isGame />)
}

function renderDashboard(person: StackedPerson) {
  render(<DashboardActions person={person} />)
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return filesUnder(full)
    return full.endsWith('.ts') || full.endsWith('.tsx') ? [full] : []
  })
}

describe('screens follow stacked roles', () => {
  it('lets an admin create, edit, score any fixture, and open invites', () => {
    const person = copyStackedRoles({ singleRole: 'admin', memberships: [firsts] })
    renderFixture(person, 'seconds')
    renderDashboard(person)
    expect(screen.getByRole('link', { name: /create event/i }).getAttribute('href')).toBe('/admin/events/new')
    expect(screen.getByRole('link', { name: /edit event/i }).getAttribute('href')).toBe('/admin/events/game-1/edit')
    expect(screen.getByRole('link', { name: /score game/i }).getAttribute('href')).toBe('/score/game-1')
    expect(screen.getByRole('link', { name: /set lineup/i }).getAttribute('href')).toBe('/admin/events/game-1/lineup')
    expect(screen.getByRole('link', { name: /invitations/i }).getAttribute('href')).toBe('/admin/invites')
  })

  it('lets a coach of the club score any fixture and open invites, not create or edit', () => {
    const person = copyStackedRoles({ singleRole: 'coach', memberships: [firsts] })
    renderFixture(person, 'seconds')
    renderDashboard(person)
    expect(screen.getByRole('link', { name: /score game/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /set lineup/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /invitations/i })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /create event/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /edit event/i })).toBeNull()
  })

  it('shows a team coach the actions only on that team', () => {
    const person = addTeamRole(emptyPerson(null), 'firsts', 'Firsts', 'coach')
    const { unmount } = render(
      <FixtureActionLinks person={person} eventId="game-1" teamId="firsts" isGame />,
    )
    expect(screen.getByRole('link', { name: /score game/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /set lineup/i })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /edit event/i })).toBeNull()
    unmount()
    render(<FixtureActionLinks person={person} eventId="game-2" teamId="seconds" isGame />)
    expect(screen.queryByRole('link', { name: /score game/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /set lineup/i })).toBeNull()
    renderDashboard(person)
    expect(screen.getByRole('link', { name: /invitations/i })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /create event/i })).toBeNull()
  })

  it('shows a player no scoring, lineup, or invite actions', () => {
    const person = addTeamRole(emptyPerson('player'), 'firsts', 'Firsts', 'player')
    renderFixture(person, 'firsts')
    renderDashboard(person)
    expect(screen.queryByRole('link', { name: /score game/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /set lineup/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /edit event/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /create event/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /invitations/i })).toBeNull()
  })

  it('keeps admin actions for someone who is also a player', () => {
    const person = addTeamRole(addClubRole(emptyPerson(null), 'admin'), 'firsts', 'Firsts', 'player')
    renderFixture(person, seconds.teamId)
    renderDashboard(person)
    expect(screen.getByRole('link', { name: /create event/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /score game/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /invitations/i })).toBeTruthy()
  })

  it('does not let a screen decide access from the single role', () => {
    const offenders = filesUnder('src/app').filter((file) =>
      /profile\??\.role/.test(readFileSync(file, 'utf8')),
    )
    expect(offenders).toEqual([])
    const inviteForm = readFileSync('src/app/admin/invites/invite-form.tsx', 'utf8')
    expect(inviteForm).toContain('role:')
  })
})
