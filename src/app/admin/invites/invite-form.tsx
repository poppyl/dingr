'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { jobWords, sendableJobs, type InviteJob } from '@/lib/invite-job'
import type { StackedPerson } from '@/lib/stacked-roles'

interface Team {
  id: string
  name: string
}

export default function InviteForm({
  teams,
  person,
  userId,
}: {
  teams: Team[]
  person: StackedPerson
  userId: string
}) {
  const jobs = sendableJobs(person, teams)
  const [email, setEmail] = useState('')
  const [jobKey, setJobKey] = useState(jobs[0] ? jobKeyOf(jobs[0]) : '')
  const [teamId, setTeamId] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const supabase = createClient()
  const selected = jobs.find((job) => jobKeyOf(job) === jobKey) ?? jobs[0]
  const teamJobs = jobs.filter((job) => job.kind === 'team')
  const teamsForJob = selected?.kind === 'team'
    ? teams.filter((team) => teamJobs.some((job) => job.teamId === team.id && job.role === selected.role))
    : []

  if (!selected) return null

  const chosenTeamId = teamsForJob.some((team) => team.id === teamId)
    ? teamId
    : teamsForJob[0]?.id || ''
  const chosenTeamName = teamsForJob.find((team) => team.id === chosenTeamId)?.name || ''

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setMessage(null)
    const job = selected.kind === 'team' ? { ...selected, teamId: chosenTeamId, teamName: chosenTeamName } : selected
    const { data: invite, error } = await supabase
      .from('invites')
      .insert({
        email,
        team_id: job.kind === 'team' ? job.teamId : null,
        role: job.role,
        invited_by: userId,
      })
      .select('token')
      .single()

    if (error) {
      setMessage({ type: 'error', text: error.message })
      setLoading(false)
      return
    }

    const inviteLink = `${window.location.origin}/invite/${invite.token}`
    setMessage({ type: 'success', text: inviteLink })
    setEmail('')
    setLoading(false)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {message?.type === 'error' && (
        <div className="p-3 rounded-lg text-sm bg-red-50 text-red-700 border border-red-200">{message.text}</div>
      )}
      {message?.type === 'success' && (
        <div className="p-3 rounded-lg text-sm bg-green-50 text-green-700 border border-green-200">
          <p>Invite created successfully!</p>
          <input type="text" readOnly value={message.text} className="mt-2 w-full p-2 bg-white border rounded text-xs" />
        </div>
      )}

      <div>
        <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email address</label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>

      <div>
        <label htmlFor="job" className="block text-sm font-medium text-gray-700 mb-1">Job</label>
        <select
          id="job"
          value={jobKeyOf(selected)}
          onChange={(e) => setJobKey(e.target.value)}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        >
          {jobs
            .filter((job, index) => jobs.findIndex((other) => jobKeyOf(other) === jobKeyOf(job)) === index)
            .map((job) => (
              <option key={jobKeyOf(job)} value={jobKeyOf(job)}>
                {job.kind === 'club' ? jobWords(job) : job.role === 'coach' ? 'coach for a named team' : 'player for a named team'}
              </option>
            ))}
        </select>
      </div>

      <p>{jobWords(selected.kind === 'team'
        ? { ...selected, teamId: chosenTeamId, teamName: chosenTeamName }
        : selected)}</p>

      {selected.kind === 'team' && (
        <div>
          <label htmlFor="team" className="block text-sm font-medium text-gray-700 mb-1">Team</label>
          <select
            id="team"
            value={chosenTeamId}
            onChange={(e) => setTeamId(e.target.value)}
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          >
            {teamsForJob.map((team) => (
              <option key={team.id} value={team.id}>{team.name}</option>
            ))}
          </select>
        </div>
      )}

      <button
        type="submit"
        disabled={loading || !email || (selected.kind === 'team' && !chosenTeamId)}
        className="px-4 py-2 bg-blue-600 text-white font-medium rounded-lg disabled:opacity-50"
      >
        {loading ? 'Creating...' : 'Create Invite'}
      </button>
    </form>
  )
}

function jobKeyOf(job: InviteJob) {
  return job.kind === 'club' ? `club-${job.role}` : `team-${job.role}`
}
