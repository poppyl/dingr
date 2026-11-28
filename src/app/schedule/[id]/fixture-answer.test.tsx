import type { ComponentProps } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryDb, type MemoryDb } from '@/test/memory-db'
import GameSignupButtons from './game-signup-buttons'
import ActivitySignup from './activity-signup'
import { FixtureAttendance, showsFixtureChoices } from './fixture-attendance'

const { db } = vi.hoisted(() => ({ db: { current: null as MemoryDb | null } }))

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => db.current,
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
}))

afterEach(() => cleanup())

function renderChoices(props: Partial<ComponentProps<typeof GameSignupButtons>> = {}) {
  return render(
    <GameSignupButtons
      eventId="game-1"
      eventDate="2026-06-01"
      currentStatus={null}
      signupId={null}
      hasBlackoutDate={false}
      blackoutDateId={null}
      {...props}
    />,
  )
}

describe('fixture availability', () => {
  let memory: MemoryDb

  beforeEach(() => {
    memory = createMemoryDb()
    db.current = memory
  })

  it('offers In, Maybe, and Out', () => {
    renderChoices()
    expect(screen.getByRole('button', { name: 'In' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Maybe' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Out' })).toBeTruthy()
  })

  it('saves In, Maybe, and Out for this fixture and shows the chosen answer', async () => {
    const user = userEvent.setup()
    const { rerender } = renderChoices()
    await user.click(screen.getByRole('button', { name: 'In' }))
    expect(memory.tables.event_signups).toEqual([
      expect.objectContaining({ event_id: 'game-1', profile_id: 'user-1', status: 'confirmed' }),
    ])
    rerender(
      <GameSignupButtons
        eventId="game-1"
        eventDate="2026-06-01"
        currentStatus="confirmed"
        signupId="signup-1"
        hasBlackoutDate={false}
        blackoutDateId={null}
      />,
    )
    expect(screen.getByRole('button', { name: 'In' }).getAttribute('aria-pressed')).toBe('true')

    memory.tables.event_signups = []
    rerender(
      <GameSignupButtons
        eventId="game-1"
        eventDate="2026-06-01"
        currentStatus={null}
        signupId={null}
        hasBlackoutDate={false}
        blackoutDateId={null}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Maybe' }))
    expect(memory.tables.event_signups[0]).toEqual(expect.objectContaining({ status: 'interested' }))

    memory.tables.event_signups = []
    rerender(
      <GameSignupButtons
        eventId="game-1"
        eventDate="2026-06-01"
        currentStatus={null}
        signupId={null}
        hasBlackoutDate={false}
        blackoutDateId={null}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Out' }))
    expect(memory.tables.event_signups[0]).toEqual(expect.objectContaining({ status: 'declined' }))
    rerender(
      <GameSignupButtons
        eventId="game-1"
        eventDate="2026-06-01"
        currentStatus="declined"
        signupId="signup-1"
        hasBlackoutDate={false}
        blackoutDateId={null}
      />,
    )
    expect(screen.getByRole('button', { name: 'Out' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('leaves a second fixture the same day unanswered', async () => {
    const user = userEvent.setup()
    render(
      <>
        <GameSignupButtons
          eventId="morning"
          eventDate="2026-06-01"
          currentStatus={null}
          signupId={null}
          hasBlackoutDate={false}
          blackoutDateId={null}
        />
        <GameSignupButtons
          eventId="afternoon"
          eventDate="2026-06-01"
          currentStatus={null}
          signupId={null}
          hasBlackoutDate={false}
          blackoutDateId={null}
        />
      </>,
    )
    const outButtons = screen.getAllByRole('button', { name: 'Out' })
    await user.click(outButtons[0])
    expect(memory.tables.event_signups.map((row) => row.event_id)).toEqual(['morning'])
    expect(screen.getAllByRole('button', { name: 'Out' })[1].getAttribute('aria-pressed')).not.toBe('true')
  })

  it('leaves a slot request that day unchanged', async () => {
    const user = userEvent.setup()
    memory.tables.event_signups.push({
      id: 'slot-1',
      event_id: 'training-1',
      activity_id: 'cage',
      profile_id: 'user-1',
      status: 'requested',
      requested_duration: '20 pitches',
    })
    renderChoices()
    await user.click(screen.getByRole('button', { name: 'Out' }))
    expect(memory.tables.event_signups.find((row) => row.id === 'slot-1')).toEqual({
      id: 'slot-1',
      event_id: 'training-1',
      activity_id: 'cage',
      profile_id: 'user-1',
      status: 'requested',
      requested_duration: '20 pitches',
    })
  })

  it('does not add or remove a day when answering Out, In, or clearing', async () => {
    const user = userEvent.setup()
    memory.tables.blackout_dates.push({ id: 'day-1', profile_id: 'user-1', date: '2026-06-01' })
    memory.tables.event_signups.push({
      id: 'signup-1',
      event_id: 'game-1',
      profile_id: 'user-1',
      status: 'confirmed',
    })
    const { rerender } = renderChoices({
      hasBlackoutDate: true,
      blackoutDateId: 'day-1',
      currentStatus: 'confirmed',
      signupId: 'signup-1',
    })

    await user.click(screen.getByRole('button', { name: 'Out' }))
    expect(memory.tables.blackout_dates).toEqual([
      { id: 'day-1', profile_id: 'user-1', date: '2026-06-01' },
    ])

    rerender(
      <GameSignupButtons
        eventId="game-1"
        eventDate="2026-06-01"
        currentStatus="declined"
        signupId="signup-1"
        hasBlackoutDate={true}
        blackoutDateId="day-1"
      />,
    )
    await user.click(screen.getByRole('button', { name: 'In' }))
    await user.click(screen.getByRole('button', { name: 'Yes, In' }))
    expect(memory.tables.blackout_dates).toEqual([
      { id: 'day-1', profile_id: 'user-1', date: '2026-06-01' },
    ])
    expect(memory.tables.event_signups.find((row) => row.id === 'signup-1')?.status).toBe('confirmed')

    rerender(
      <GameSignupButtons
        eventId="game-1"
        eventDate="2026-06-01"
        currentStatus="confirmed"
        signupId="signup-1"
        hasBlackoutDate={true}
        blackoutDateId="day-1"
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Clear my response' }))
    expect(memory.tables.event_signups.find((row) => row.id === 'signup-1')).toBeUndefined()
    expect(memory.tables.blackout_dates).toEqual([
      { id: 'day-1', profile_id: 'user-1', date: '2026-06-01' },
    ])
  })

  it('does not create a day when Out is the first answer', async () => {
    const user = userEvent.setup()
    renderChoices()
    await user.click(screen.getByRole('button', { name: 'Out' }))
    expect(memory.tables.blackout_dates).toEqual([])
    expect(memory.tables.event_signups[0]).toEqual(expect.objectContaining({ status: 'declined' }))
  })

  it('offers a slot request on a training and no fixture answers', () => {
    render(
      <ActivitySignup
        activityId="cage"
        eventId="training-1"
        currentStatus={null}
        signupId={null}
        isFull={false}
      />,
    )
    expect(screen.getByRole('button', { name: 'Request a Slot' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'In' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Maybe' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Out' })).toBeNull()
  })

  it('offers no availability choices on a cancelled fixture', () => {
    expect(showsFixtureChoices({ type: 'game', status: 'cancelled' })).toBe(false)
    expect(showsFixtureChoices({ type: 'game', status: 'published' })).toBe(true)
    expect(showsFixtureChoices({ type: 'training', status: 'published' })).toBe(false)
  })

  it('lists who is in, maybe, and out separately', () => {
    render(
      <FixtureAttendance
        signups={[
          { id: '1', status: 'confirmed', name: 'Ada' },
          { id: '2', status: 'interested', name: 'Bea' },
          { id: '3', status: 'declined', name: 'Cid' },
        ]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'In (1)' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Maybe (1)' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Out (1)' })).toBeTruthy()
    expect(screen.getByText('Ada')).toBeTruthy()
    expect(screen.getByText('Bea')).toBeTruthy()
    expect(screen.getByText('Cid')).toBeTruthy()
  })
})
