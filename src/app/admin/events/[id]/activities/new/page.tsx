import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { loadStackedPerson } from '@/lib/load-stacked-person'
import { screenAccess } from '@/lib/stacked-roles'
import ActivityForm from './activity-form'

export default async function NewActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    redirect('/login')
  }

  const person = await loadStackedPerson(supabase, user.id)
  if (!screenAccess(person).canAddActivity) {
    redirect('/schedule')
  }

  // Get event to verify it exists and is a training
  const { data: event, error } = await supabase
    .from('events')
    .select('id, title, type, start_time, end_time')
    .eq('id', id)
    .single()

  if (error || !event || event.type !== 'training') {
    notFound()
  }

  // Get team members who could lead activities
  const { data: clubLeaders } = await supabase
    .from('profile_club_roles')
    .select('role, profile:profiles(id, full_name)')
  const leadersById = new Map<string, { id: string; full_name: string; role: string }>()
  for (const row of clubLeaders ?? []) {
    const leader = Array.isArray(row.profile) ? row.profile[0] : row.profile
    if (!leader?.id) continue
    const existing = leadersById.get(leader.id)
    leadersById.set(leader.id, {
      id: leader.id,
      full_name: leader.full_name,
      role: existing ? `${existing.role}, ${row.role}` : row.role,
    })
  }
  const teamMembers = [...leadersById.values()]

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center gap-4">
          <Link href={`/schedule/${id}`} className="text-gray-500 hover:text-gray-700">
            ← Back
          </Link>
          <h1 className="text-xl font-bold text-gray-900">Add Activity</h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        <div className="bg-white rounded-xl p-6 border border-gray-200">
          <p className="text-gray-600 mb-6">
            Add an activity to <strong>{event.title}</strong>
          </p>
          <ActivityForm 
            eventId={id} 
            leaders={teamMembers || []}
            eventStartTime={event.start_time}
            eventEndTime={event.end_time}
          />
        </div>
      </main>
    </div>
  )
}
