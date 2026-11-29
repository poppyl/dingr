import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assignBattingOrders, opponentBattingOrder, type Batter } from '@/lib/batting-order'
import type { BaseState } from '@/types/scoring'
import { createMemoryDb, type MemoryDb } from '@/test/memory-db'
import ScoringInterface from './scoring-interface'

const { db } = vi.hoisted(() => ({ db: { current: null as MemoryDb | null } }))

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => db.current,
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
}))

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}))

afterEach(() => cleanup())

const ours: Batter[] = [
  { id: 'ours-1', name: 'Casey Club', kind: 'ours' },
  { id: 'ours-2', name: 'Jordan Club', kind: 'ours' },
  { id: 'ours-3', name: 'Alex Club', kind: 'ours' },
  { id: 'ours-4', name: 'Sam Club', kind: 'ours' },
]
const theirs: Batter[] = [
  { id: 'opp-1', name: 'Pat Guest', kind: 'opponent' },
  { id: 'opp-2', name: 'Kelly Guest', kind: 'opponent' },
  { id: 'opp-3', name: 'Quinn Guest', kind: 'opponent' },
  { id: 'opp-4', name: 'Blake Guest', kind: 'opponent' },
]

function sessionFor(isHome: boolean) {
  return {
    id: 'session-1',
    event_id: 'event-1',
    event: {
      is_home_game: isHome,
      home_team: { name: 'Edinburgh' },
      away_team: { name: 'Glasgow' },
    },
  }
}

function saved(partial: Partial<BaseState> = {}): BaseState {
  return {
    id: 'state-1',
    session_id: 'session-1',
    inning: 1,
    is_top_inning: true,
    outs: 0,
    home_score: 0,
    away_score: 0,
    runner_first_profile_id: null,
    runner_first_opponent_id: null,
    runner_second_profile_id: null,
    runner_second_opponent_id: null,
    runner_third_profile_id: null,
    runner_third_opponent_id: null,
    ...partial,
  }
}

function renderScore(isHome: boolean, currentState: BaseState | null = null) {
  const orders = assignBattingOrders({ isHome, ours, theirs })
  return render(
    <ScoringInterface
      session={sessionFor(isHome)}
      currentState={currentState}
      homeOrder={orders.home}
      awayOrder={orders.away}
      currentAtBat={null}
      recentPlays={[]}
      userId="user-1"
    />,
  )
}

function sideScore(team: string) {
  const label = screen.getAllByText(team)[0]
  return label.parentElement?.querySelector('.text-2xl')?.textContent
}

function lineScore(team: string) {
  const cell = screen.getAllByText(team).find((element) => element.tagName === 'TD')
  return [...(cell?.parentElement?.querySelectorAll('td') ?? [])].map((td) => td.textContent)
}

async function enterScoring(user: ReturnType<typeof userEvent.setup>) {
  const button = await screen.findByRole('button', { name: /scoring mode/i })
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false))
  await user.click(button)
}

async function calledStrike(user: ReturnType<typeof userEvent.setup>) {
  const button = screen.getByRole('button', { name: /called\s*strike/i })
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false))
  await user.click(button)
  await waitFor(() => expect(screen.queryByText('Processing...')).toBeNull())
}

async function strikeout(user: ReturnType<typeof userEvent.setup>) {
  await calledStrike(user)
  await calledStrike(user)
  await calledStrike(user)
}

async function flyOut(user: ReturnType<typeof userEvent.setup>) {
  const play = screen.getByRole('button', { name: /ball in\s*play/i })
  await waitFor(() => expect((play as HTMLButtonElement).disabled).toBe(false))
  await user.click(play)
  await user.click(await screen.findByRole('button', { name: /fly ball/i }))
  await user.click(await screen.findByRole('button', { name: /^Out/ }))
  await waitFor(() => expect(screen.queryByText('Processing...')).toBeNull())
}

async function homeRun(user: ReturnType<typeof userEvent.setup>) {
  const play = screen.getByRole('button', { name: /ball in\s*play/i })
  await waitFor(() => expect((play as HTMLButtonElement).disabled).toBe(false))
  await user.click(play)
  await user.click(await screen.findByRole('button', { name: /fly ball/i }))
  await user.click(await screen.findByRole('button', { name: /home run/i }))
  const svg = document.querySelector('svg[viewBox="0 0 1690 1380"]')
  fireEvent.click(svg as Element, { clientX: 845, clientY: 200 })
  await user.click(await screen.findByRole('button', { name: /confirm location/i }))
  await waitFor(() => expect(screen.queryByText('Processing...')).toBeNull())
}

async function overview(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /back to overview/i }))
}

describe('home team bats in the bottom', () => {
  let memory: MemoryDb

  beforeEach(() => {
    memory = createMemoryDb()
    db.current = memory
    Element.prototype.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 1690,
        bottom: 1380,
        width: 1690,
        height: 1380,
        toJSON() {
          return {}
        },
      }) as DOMRect
  })

  it('assigns our order to the home team only on a home fixture', () => {
    expect(assignBattingOrders({ isHome: true, ours, theirs })).toEqual({
      home: ours,
      away: theirs,
    })
    expect(opponentBattingOrder(
      [
        { id: 'opp-ziggy', name: 'Ziggy Extra', jersey_number: 1 },
        { id: 'opp-1', name: 'Pat Guest', jersey_number: 9 },
        { id: 'opp-2', name: 'Kelly Guest', jersey_number: 4 },
      ],
      [
        { opponent_player_id: 'opp-1' },
        { opponent_player_id: 'opp-2' },
      ],
    ).map((batter) => batter.name)).toEqual(['Pat Guest', 'Kelly Guest'])
    expect(opponentBattingOrder(
      [{ id: 'opp-ziggy', name: 'Ziggy Extra', jersey_number: 1 }],
      [],
    )).toEqual([])

    expect(assignBattingOrders({ isHome: false, ours, theirs })).toEqual({
      home: theirs,
      away: ours,
    })
    const page = readFileSync(
      path.join(process.cwd(), 'src/app/score/[eventId]/[sessionId]/page.tsx'),
      'utf8',
    )
    expect(page).toContain('assignBattingOrders')
    expect(page).toContain('homeOrder={orders.home}')
    expect(page).toContain('awayOrder={orders.away}')
    expect(page).not.toContain('homeLineup={')
  })

  it('on a home fixture announces the away batter in the top and our batter in the bottom', async () => {
    const user = userEvent.setup()
    renderScore(true)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    expect(screen.getAllByText('Glasgow').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Edinburgh').length).toBeGreaterThan(0)
    expect(screen.getByText('Top')).toBeTruthy()

    await enterScoring(user)
    await homeRun(user)
    expect(await screen.findByText('Kelly Guest')).toBeTruthy()
    expect(screen.queryByText('Casey Club')).toBeNull()
    await overview(user)
    expect(sideScore('Glasgow')).toBe('1')
    expect(sideScore('Edinburgh')).toBe('0')
    expect(lineScore('Glasgow')).toEqual(['Glasgow', '1', '1'])
    expect(lineScore('Edinburgh')).toEqual(['Edinburgh', '0', '0'])
    expect(screen.getByText(/Top 1/)).toBeTruthy()

    await enterScoring(user)
    await strikeout(user)
    expect(await screen.findByText('Quinn Guest')).toBeTruthy()
    await strikeout(user)
    expect(await screen.findByText('Blake Guest')).toBeTruthy()
    await strikeout(user)
    expect(await screen.findByText('Casey Club')).toBeTruthy()
    await overview(user)
    expect(screen.getByText('Bot')).toBeTruthy()
    await enterScoring(user)

    await homeRun(user)
    expect(await screen.findByText('Jordan Club')).toBeTruthy()
    await overview(user)
    expect(sideScore('Edinburgh')).toBe('1')
    expect(sideScore('Glasgow')).toBe('1')
    expect(lineScore('Edinburgh')).toEqual(['Edinburgh', '1', '1'])
    expect(lineScore('Glasgow')).toEqual(['Glasgow', '1', '1'])
    expect(screen.getAllByText(/Bot 1/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Top 1/).length).toBeGreaterThan(0)

    const saved = memory.tables.at_bats
    const top = saved.find((row) => row.batter_opponent_id === 'opp-1')
    const bottom = saved.find((row) => row.batter_profile_id === 'ours-1')
    expect(top?.is_home_team).toBe(false)
    expect(top?.result).toBe('home_run')
    expect(bottom?.is_home_team).toBe(true)
    expect(bottom?.result).toBe('home_run')
    expect(saved.some((row) => row.is_home_team === true && row.batter_opponent_id)).toBe(false)
  }, 30000)

  it('on an away fixture our runs in the top count for the away team', async () => {
    const user = userEvent.setup()
    renderScore(false)
    expect(await screen.findByText('Casey Club')).toBeTruthy()
    expect(screen.getByText('Top')).toBeTruthy()
    expect(screen.getAllByText('Glasgow').length).toBeGreaterThan(0)

    await enterScoring(user)
    await homeRun(user)
    await overview(user)
    expect(sideScore('Edinburgh')).toBe('1')
    expect(sideScore('Glasgow')).toBe('0')
    expect(lineScore('Edinburgh')).toEqual(['Edinburgh', '1', '1'])
    expect(lineScore('Glasgow')).toEqual(['Glasgow', '0', '0'])

    await enterScoring(user)
    await strikeout(user)
    await strikeout(user)
    await strikeout(user)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    await overview(user)
    expect(screen.getByText('Bot')).toBeTruthy()
    await enterScoring(user)
    await homeRun(user)
    await overview(user)
    expect(sideScore('Glasgow')).toBe('1')
    expect(sideScore('Edinburgh')).toBe('1')
    expect(lineScore('Glasgow')).toEqual(['Glasgow', '1', '1'])

    const oursTop = memory.tables.at_bats.find((row) => row.batter_profile_id === 'ours-1')
    expect(oursTop?.is_home_team).toBe(false)
    const theirBottom = memory.tables.at_bats.find((row) => row.batter_opponent_id === 'opp-1')
    expect(theirBottom?.is_home_team).toBe(true)
  }, 30000)

  it('three fly-ball outs in the top bring the home team up', async () => {
    const user = userEvent.setup()
    renderScore(true)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    await enterScoring(user)
    await flyOut(user)
    await flyOut(user)
    await flyOut(user)
    expect(await screen.findByText('Casey Club')).toBeTruthy()
    await overview(user)
    expect(screen.getByText('Bot')).toBeTruthy()
    const outs = memory.tables.at_bats.filter((row) => row.result === 'flyout')
    expect(outs).toHaveLength(3)
    expect(outs.every((row) => row.is_home_team === false)).toBe(true)
  }, 30000)

  it('three outs in the bottom start the next inning with the away team', async () => {
    const user = userEvent.setup()
    renderScore(true, saved({ is_top_inning: false }))
    expect(await screen.findByText('Casey Club')).toBeTruthy()
    expect(screen.getByText('Bot')).toBeTruthy()
    await enterScoring(user)
    await strikeout(user)
    expect(await screen.findByText('Jordan Club')).toBeTruthy()
    await strikeout(user)
    await strikeout(user)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    expect(screen.queryByText('Sam Club')).toBeNull()
    await overview(user)
    expect(screen.getByText('Top')).toBeTruthy()
    expect(screen.getByText('Top').parentElement?.textContent).toContain('2')
  }, 30000)

  it('uses the practice lineup with the home side in the bottom', async () => {
    const user = userEvent.setup()
    render(
      <ScoringInterface
        session={sessionFor(true)}
        currentState={null}
        homeOrder={[]}
        awayOrder={[]}
        currentAtBat={null}
        recentPlays={[]}
        userId="user-1"
      />,
    )
    await user.click(await screen.findByRole('button', { name: /try demo mode/i }))
    expect(await screen.findByText('Chris Anderson')).toBeTruthy()
    expect(screen.getByText('Top')).toBeTruthy()
    await enterScoring(user)
    await strikeout(user)
    expect(await screen.findByText("Pat O'Brien")).toBeTruthy()
    expect(screen.queryByText('Casey Mitchell')).toBeNull()
    await strikeout(user)
    await strikeout(user)
    expect(await screen.findByText('Casey Mitchell')).toBeTruthy()
    await overview(user)
    expect(screen.getByText('Bot')).toBeTruthy()
  }, 30000)

  it('keeps the home team batting in the bottom after a reload', async () => {
    memory.tables.at_bats = [
      { id: 'kept', result: 'single', is_home_team: true, batter_profile_id: 'ours-9', rbi: 1 },
    ]
    renderScore(false, saved({ inning: 4, is_top_inning: false, outs: 1, home_score: 3, away_score: 2 }))
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    expect(screen.getByText('Bot')).toBeTruthy()
    expect(screen.getByText('Bot').parentElement?.textContent).toContain('4')
    expect(sideScore('Glasgow')).toBe('3')
    expect(sideScore('Edinburgh')).toBe('2')
    expect(screen.queryByText('Casey Club')).toBeNull()
    expect(memory.tables.at_bats.find((row) => row.id === 'kept')?.result).toBe('single')
  })

  it('counts one home run in the inning after it is undone', async () => {
    const user = userEvent.setup()
    renderScore(true)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    await enterScoring(user)
    await homeRun(user)
    await overview(user)
    await user.click(screen.getByRole('button', { name: 'Options' }))
    await user.click(screen.getByRole('button', { name: /undo/i }))
    await waitFor(() => expect(lineScore('Glasgow')).toEqual(['Glasgow', '0', '0']))
    await enterScoring(user)
    await homeRun(user)
    await overview(user)
    expect(lineScore('Glasgow')).toEqual(['Glasgow', '1', '1'])
    expect(sideScore('Glasgow')).toBe('1')
  }, 30000)

  it('reloads the score from before an undone home run', async () => {
    const user = userEvent.setup()
    renderScore(true)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    await enterScoring(user)
    await homeRun(user)
    await overview(user)
    await user.click(screen.getByRole('button', { name: 'Options' }))
    await user.click(screen.getByRole('button', { name: /undo/i }))
    await waitFor(() => expect(lineScore('Glasgow')).toEqual(['Glasgow', '0', '0']))
    const restored = memory.tables.base_states.at(-1)
    expect(restored?.away_score).toBe(0)
    cleanup()
    renderScore(true, saved({
      inning: restored?.inning as number,
      is_top_inning: restored?.is_top_inning as boolean,
      outs: restored?.outs as number,
      home_score: restored?.home_score as number,
      away_score: restored?.away_score as number,
    }))
    expect(sideScore('Glasgow')).toBe('0')
    await enterScoring(user)
    await homeRun(user)
    await overview(user)
    expect(sideScore('Glasgow')).toBe('1')
    expect(lineScore('Glasgow')).toEqual(['Glasgow', '1', '1'])
  }, 30000)

  it('puts an undone out back on the away batter', async () => {
    const user = userEvent.setup()
    renderScore(true)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    await enterScoring(user)
    await strikeout(user)
    await strikeout(user)
    await strikeout(user)
    expect(await screen.findByText('Casey Club')).toBeTruthy()
    await overview(user)
    await user.click(screen.getByRole('button', { name: 'Options' }))
    await user.click(await screen.findByRole('button', { name: /undo/i }))
    expect(await screen.findByText('Quinn Guest')).toBeTruthy()
    expect(screen.getByText('Top')).toBeTruthy()
    await enterScoring(user)
    await calledStrike(user)
    expect(await screen.findByText('Casey Club')).toBeTruthy()
    const quinn = memory.tables.at_bats.find((row) => row.batter_opponent_id === 'opp-3')
    expect(quinn?.is_home_team).toBe(false)
    expect(quinn?.result).toBe('strikeout_looking')
  }, 30000)

  it('scores a reloaded bottom at-bat for the home team', async () => {
    const user = userEvent.setup()
    const orders = assignBattingOrders({ isHome: true, ours, theirs })
    render(
      <ScoringInterface
        session={sessionFor(true)}
        currentState={saved({ is_top_inning: true })}
        homeOrder={orders.home}
        awayOrder={orders.away}
        currentAtBat={{ id: 'open-1', result: 'in_progress', is_home_team: true }}
        recentPlays={[]}
        userId="user-1"
      />,
    )
    expect(await screen.findByText('Casey Club')).toBeTruthy()
    expect(screen.getByText('Bot')).toBeTruthy()
    await enterScoring(user)
    await homeRun(user)
    await overview(user)
    expect(sideScore('Edinburgh')).toBe('1')
    expect(sideScore('Glasgow')).toBe('0')
    expect(screen.getAllByText(/Bot 1/).length).toBeGreaterThan(0)
  }, 30000)

  it('keeps a 2-1 count and a runner after remount', async () => {
    const orders = assignBattingOrders({ isHome: true, ours, theirs })
    const props = {
      session: sessionFor(true),
      currentState: saved({ runner_first_opponent_id: 'opp-1' }),
      homeOrder: orders.home,
      awayOrder: orders.away,
      currentAtBat: {
        id: 'open-count',
        result: 'in_progress',
        is_home_team: false,
        pitches: [{ result: 'ball' }, { result: 'strike_called' }, { result: 'ball' }],
      },
      recentPlays: [] as never[],
      userId: 'user-1',
      completedPaThisHalf: 0,
    }
    const { unmount } = render(<ScoringInterface {...props} />)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    expect(document.querySelectorAll('.bg-green-500')).toHaveLength(2)
    expect(document.querySelectorAll('.bg-yellow-400')).toHaveLength(1)
    const firstBase = document.querySelector('svg path:nth-of-type(3)')
    expect(firstBase?.getAttribute('fill')).toBe('#F5B335')
    unmount()
    render(<ScoringInterface {...props} />)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    expect(document.querySelectorAll('.bg-green-500')).toHaveLength(2)
    expect(document.querySelectorAll('.bg-yellow-400')).toHaveLength(1)
    expect(document.querySelector('svg path:nth-of-type(3)')?.getAttribute('fill')).toBe('#F5B335')
  })

  it('keeps the open at-bat when saving it fails', async () => {
    const memory = createMemoryDb()
    const innerFrom = memory.from.bind(memory)
    memory.from = (table: string) => {
      const query = innerFrom(table)
      if (table !== 'at_bats') return query
      const originalUpdate = query.update.bind(query)
      query.update = (patch) => {
        originalUpdate(patch)
        const originalThen = query.then.bind(query)
        query.then = (resolve, reject) =>
          Promise.resolve({ data: null, error: { message: 'fail', code: 'XX000' } }).then(resolve, reject)
        return query
      }
      return query
    }
    db.current = memory
    const user = userEvent.setup()
    renderScore(true)
    expect(await screen.findByText('Pat Guest')).toBeTruthy()
    await enterScoring(user)
    await calledStrike(user)
    await calledStrike(user)
    await calledStrike(user)
    expect(await screen.findByText(/failed to complete at-bat/i)).toBeTruthy()
    expect(screen.getByText('Pat Guest')).toBeTruthy()
    expect(screen.queryByText('Kelly Guest')).toBeNull()
  }, 30000)
})
