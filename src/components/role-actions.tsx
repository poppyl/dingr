import Link from 'next/link'
import { screenAccess, type StackedPerson } from '@/lib/stacked-roles'

const card =
  'bg-white rounded-xl p-6 border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all'

export function DashboardActions({ person }: { person: StackedPerson }) {
  const access = screenAccess(person)
  return (
    <>
      {access.canOpenInvites && (
        <Link href="/admin/invites" className={card}>
          <div className="text-2xl mb-2">✉️</div>
          <h2 className="font-semibold text-gray-900">Invitations</h2>
          <p className="text-sm text-gray-500 mt-1">Invite new members</p>
        </Link>
      )}
      {access.canCreateFixtures && (
        <Link href="/admin/events/new" className={card}>
          <div className="text-2xl mb-2">➕</div>
          <h2 className="font-semibold text-gray-900">Create Event</h2>
          <p className="text-sm text-gray-500 mt-1">Add games or training sessions</p>
        </Link>
      )}
    </>
  )
}

export function FixtureActionLinks({
  person,
  eventId,
  teamId,
  isGame,
  showEdit = true,
}: {
  person: StackedPerson
  eventId: string
  teamId: string
  isGame: boolean
  showEdit?: boolean
}) {
  const access = screenAccess(person)
  const canRun = isGame && access.canScoreFixture(teamId)
  return (
    <>
      {canRun && <Link href={`/admin/events/${eventId}/lineup`}>Set Lineup</Link>}
      {canRun && <Link href={`/score/${eventId}`}>Score Game</Link>}
      {showEdit && access.canEditFixtures && <Link href={`/admin/events/${eventId}/edit`}>Edit Event</Link>}
    </>
  )
}
