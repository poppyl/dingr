import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import LineupEditor from './lineup-editor'

type Row = Record<string, unknown>

const db = {
  tables: {} as Record<string, Row[]>,
  failWrite: false,
}

function reset() {
  db.failWrite = false
  db.tables = {
    game_lineups: [
      { id: 'gl-1', event_id: 'event-1', profile_id: 'ours-1', batting_order: 1, fielding_position: 'P' },
    ],
    opponent_players: [],
    opponent_lineups: [],
  }
}

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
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
        maybeSingle: async () => {
          const found = (db.tables[table] || []).find((existing) =>
            filters.every(([column, value]) => existing[column] === value),
          )
          return { data: found ?? null, error: null }
        },
        single: async () => {
          if (op === 'insert') {
            const result = run()
            return result.error ? result : { data: (db.tables[table] || []).at(-1), error: null }
          }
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
          if (db.failWrite) return { data: null, error: { message: 'insert failed' } }
          rows.push({ id: `row-${rows.length + 1}`, ...(row || {}) })
          return { data: rows.at(-1), error: null }
        }
        if (op === 'update') {
          if (db.failWrite) return { data: null, error: { message: 'update failed' } }
          for (const existing of rows) if (matches(existing)) Object.assign(existing, row)
          return { data: null, error: null }
        }
        if (op === 'delete') {
          if (db.failWrite) return { data: null, error: { message: 'delete failed' } }
          db.tables[table] = rows.filter((existing) => !matches(existing))
          return { data: null, error: null }
        }
        return { data: rows.filter(matches), error: null }
      }
      return query
    },
  }),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}))

afterEach(() => cleanup())

const players = [{ id: 'ours-1', name: 'Casey Club', jerseyNumber: 7 }]

function renderEditor() {
  return render(
    <LineupEditor
      eventId="event-1"
      ourTeamName="Edinburgh"
      opponentTeamName="Glasgow"
      homeTeamName="Edinburgh"
      awayTeamName="Glasgow"
      isHomeGame
      teamPlayers={players}
      opponentPlayers={[]}
      initialOurLineup={[{ id: 'gl-1', batting_order: 1, fielding_position: 'P', profile_id: 'ours-1' }]}
      initialOpponentLineup={[]}
      opponentTeamId="opp-team-1"
    />,
  )
}

describe('lineup editor', () => {
  it('leaves existing game_lineups rows when save fails', async () => {
    reset()
    db.failWrite = true
    const user = userEvent.setup()
    renderEditor()
    await user.click(screen.getByRole('button', { name: 'Save Our Lineup' }))
    expect(await screen.findByText(/failed/i)).toBeTruthy()
    expect(db.tables.game_lineups).toEqual([
      { id: 'gl-1', event_id: 'event-1', profile_id: 'ours-1', batting_order: 1, fielding_position: 'P' },
    ])
  })

  it('writes nine opponent names into opponent_lineups', async () => {
    reset()
    const user = userEvent.setup()
    renderEditor()
    await user.click(screen.getByRole('button', { name: /Glasgow \(Them\)/ }))
    for (let i = 1; i <= 9; i++) {
      await user.type(screen.getByLabelText(`Opponent batter ${i}`), `Verify Opp ${i}`)
    }
    await user.click(screen.getByRole('button', { name: 'Save Our Lineup' }))
    await waitFor(() => expect(db.tables.opponent_players).toHaveLength(9))
    expect(db.tables.opponent_lineups.map((row) => row.batting_order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(db.tables.game_lineups).toHaveLength(1)
  })
})
