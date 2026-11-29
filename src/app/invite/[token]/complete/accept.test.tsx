import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import CompleteInvitePage from './page'

type Row = Record<string, unknown>

const db = {
  tables: {} as Record<string, Row[]>,
  failMembership: false,
  failRole: false,
  failAccepted: false,
  userEmail: 'ada@club.test',
}

function reset(invite: Row, failMembership = false, failRole = false, failAccepted = false) {
  db.failMembership = failMembership
  db.failRole = failRole
  db.failAccepted = failAccepted
  db.userEmail = 'ada@club.test'
  db.tables = {
    invites: [invite],
    profile_club_roles: [],
    team_roles: [],
    team_members: [],
  }
}

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', email: db.userEmail } } }) },
    async rpc(name: string) {
      if (name !== 'accept_invite') return { data: null, error: { message: 'unknown' } }
      const invite = db.tables.invites[0]
      if (db.failMembership) return { data: null, error: { message: 'Failed to add you to the team. Please contact an admin.' } }
      if (db.failRole) return { data: null, error: { message: 'Failed to add the job. Please contact an admin.' } }
      if (db.failAccepted) return { data: null, error: { message: 'Failed to mark the invite as used. Please contact an admin.' } }
      if (invite.role === 'coach' && !invite.team_id) {
        db.tables.profile_club_roles.push({ profile_id: 'user-1', role: 'coach' })
      } else if (invite.team_id) {
        db.tables.team_members.push({ team_id: invite.team_id, profile_id: 'user-1' })
        db.tables.team_roles.push({ profile_id: 'user-1', team_id: invite.team_id, role: invite.role })
      }
      invite.status = 'accepted'
      return { data: null, error: null }
    },
    from(table: string) {
      const filters: [string, unknown][] = []
      let op = ''
      let row: Row | null = null
      const query = {
        select() { return query },
        insert(next: Row) { op = 'insert'; row = next; return query },
        update(next: Row) { op = 'update'; row = next; return query },
        delete() { op = 'delete'; return query },
        eq(column: string, value: unknown) { filters.push([column, value]); return query },
        single: async () => {
          const found = (db.tables[table] || []).find((existing) =>
            filters.every(([column, value]) => existing[column] === value),
          )
          return { data: found ?? null, error: found ? null : { message: 'missing' } }
        },
        then(resolve: (value: unknown) => unknown) {
          return Promise.resolve(run()).then(resolve)
        },
      }
      function run() {
        const rows = db.tables[table] || (db.tables[table] = [])
        const matches = (existing: Row) => filters.every(([column, value]) => existing[column] === value)
        if (op === 'insert') {
          if (table === 'team_members' && db.failMembership) return { data: null, error: { code: 'XX000' } }
          if (table === 'team_roles' && db.failRole) return { data: null, error: { code: 'XX000' } }
          rows.push({ ...(row || {}) })
          return { data: null, error: null }
        }
        if (op === 'delete') {
          db.tables[table] = rows.filter((existing) => !matches(existing))
          return { data: null, error: null }
        }
        if (op === 'update' && row) {
          if (db.failAccepted) return { data: null, error: { message: 'status failed' } }
          for (const existing of rows) if (matches(existing)) Object.assign(existing, row)
        }
        return { data: null, error: null }
      }
      return query
    },
  }),
}))

vi.mock('next/navigation', () => ({
  useParams: () => ({ token: 'tok-1' }),
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}))

afterEach(() => cleanup())

describe('accepting an invite on the screen', () => {
  it('names the club job and does not welcome them to a team', async () => {
    reset({
      id: 'inv-1',
      token: 'tok-1',
      email: 'ada@club.test',
      role: 'coach',
      team_id: null,
      status: 'pending',
      team: null,
    })
    render(<CompleteInvitePage />)
    expect(await screen.findByRole('heading', { name: 'coach for the club' })).toBeTruthy()
    expect(screen.queryByText(/welcome to the team/i)).toBeNull()
    expect(db.tables.profile_club_roles).toEqual([{ profile_id: 'user-1', role: 'coach' }])
    expect(db.tables.team_members).toEqual([])
  })

  it('adds no team role when joining the team fails', async () => {
    reset({
      id: 'inv-1',
      token: 'tok-1',
      email: 'ada@club.test',
      role: 'player',
      team_id: 'firsts',
      status: 'pending',
      team: { name: 'Firsts' },
    }, true)
    render(<CompleteInvitePage />)
    expect(await screen.findByText(/failed to add you to the team/i)).toBeTruthy()
    await waitFor(() => expect(db.tables.team_roles).toEqual([]))
    expect(db.tables.team_members).toEqual([])
    expect(db.tables.invites[0].status).toBe('pending')
  })

  it('removes the new membership when the team role cannot be saved', async () => {
    reset({
      id: 'inv-1',
      token: 'tok-1',
      email: 'ada@club.test',
      role: 'player',
      team_id: 'firsts',
      status: 'pending',
      team: { name: 'Firsts' },
    }, false, true)
    render(<CompleteInvitePage />)
    expect(await screen.findByText(/failed to add the job/i)).toBeTruthy()
    await waitFor(() => expect(db.tables.team_members).toEqual([]))
    expect(db.tables.team_roles).toEqual([])
    expect(db.tables.invites[0].status).toBe('pending')
  })

  it('adds no role when the signed-in email does not match the invite', async () => {
    reset({
      id: 'inv-1',
      token: 'tok-1',
      email: 'ada@club.test',
      role: 'coach',
      team_id: null,
      status: 'pending',
      team: null,
    })
    db.userEmail = 'other@club.test'
    render(<CompleteInvitePage />)
    expect(await screen.findByText(/sent to a different email/i)).toBeTruthy()
    expect(db.tables.profile_club_roles).toEqual([])
    expect(db.tables.invites[0].status).toBe('pending')
  })

  it('does not show success when marking the invite used fails', async () => {
    reset({
      id: 'inv-1',
      token: 'tok-1',
      email: 'ada@club.test',
      role: 'coach',
      team_id: null,
      status: 'pending',
      team: null,
    }, false, false, true)
    render(<CompleteInvitePage />)
    expect(await screen.findByText(/failed to mark the invite as used/i)).toBeTruthy()
    expect(db.tables.profile_club_roles).toEqual([])
    expect(db.tables.invites[0].status).toBe('pending')
  })
})
