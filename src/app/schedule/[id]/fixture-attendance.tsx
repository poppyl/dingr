export function showsFixtureChoices(event: { type: string; status: string }) {
  return event.type === 'game' && event.status !== 'cancelled'
}

const groups = [
  { label: 'In', status: 'confirmed' },
  { label: 'Maybe', status: 'interested' },
  { label: 'Out', status: 'declined' },
] as const

export function FixtureAttendance({
  signups,
}: {
  signups: { id: string; status: string; name: string }[]
}) {
  return (
    <div className="space-y-6">
      {groups.map((group) => {
        const people = signups.filter((signup) => signup.status === group.status)
        return (
          <section key={group.status}>
            <h4 className="text-sm font-medium text-gray-700 mb-2">
              {group.label} ({people.length})
            </h4>
            {people.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {people.map((signup) => (
                  <span key={signup.id} className="px-3 py-1 bg-gray-50 text-gray-700 text-sm rounded-full">
                    {signup.name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">No one</p>
            )}
          </section>
        )
      })}
    </div>
  )
}
