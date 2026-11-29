'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { applyJob, jobFromStored, jobWords, prepareAccept } from '@/lib/invite-job'
import { emptyPerson } from '@/lib/stacked-roles'

export default function CompleteInvitePage() {
  const params = useParams()
  const router = useRouter()
  const token = params.token as string
  
  const [status, setStatus] = useState<'processing' | 'success' | 'error'>('processing')
  const [error, setError] = useState<string | null>(null)
  const [finishedJob, setFinishedJob] = useState<string | null>(null)
  
  const supabase = createClient()

  useEffect(() => {
    async function completeInvite() {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser()
      
      if (!user) {
        router.replace(`/invite/${token}`)
        return
      }

      const { data: invite, error: inviteError } = await supabase
        .from('invites')
        .select('id, email, team_id, role, status, team:teams(name)')
        .eq('token', token)
        .single()

      const decision = prepareAccept(
        true,
        inviteError || !invite ? null : invite.status,
        user.email,
        invite?.email,
      )
      if (decision.action === 'sign-in') {
        router.replace(`/invite/${token}`)
        return
      }
      if (decision.action === 'stop' || !invite) {
        setError(decision.action === 'stop' ? decision.message : 'This invite link is invalid or has expired.')
        setStatus('error')
        return
      }

      const team = Array.isArray(invite.team) ? invite.team[0] : invite.team
      const job = jobFromStored({
        role: invite.role,
        teamId: invite.team_id,
        teamName: team?.name ?? null,
      })
      if (!job) {
        setError('This invite link is invalid or has expired.')
        setStatus('error')
        return
      }

      const { membershipTeamId } = applyJob(emptyPerson(null), job)
      if (job.kind === 'club') {
        const { error: roleError } = await supabase
          .from('profile_club_roles')
          .insert({ profile_id: user.id, role: job.role })
        if (roleError && roleError.code !== '23505') {
          setError('Failed to add the job. Please contact an admin.')
          setStatus('error')
          return
        }
      } else {
        const { error: memberError } = await supabase
          .from('team_members')
          .insert({ team_id: membershipTeamId, profile_id: user.id })
        if (memberError && memberError.code !== '23505') {
          setError('Failed to add you to the team. Please contact an admin.')
          setStatus('error')
          return
        }
        const { error: roleError } = await supabase
          .from('team_roles')
          .insert({ profile_id: user.id, team_id: job.teamId, role: job.role })
        if (roleError && roleError.code !== '23505') {
          if (!memberError) {
            await supabase
              .from('team_members')
              .delete()
              .eq('profile_id', user.id)
              .eq('team_id', job.teamId)
          }
          setError('Failed to add the job. Please contact an admin.')
          setStatus('error')
          return
        }
      }

      const { error: acceptedError } = await supabase
        .from('invites')
        .update({ status: 'accepted' })
        .eq('id', invite.id)

      if (acceptedError) {
        setError('Failed to mark the invite as used. Please contact an admin.')
        setStatus('error')
        return
      }

      setFinishedJob(jobWords(job))
      setStatus('success')
      
      // Redirect to dashboard after a short delay
      setTimeout(() => {
        router.push('/dashboard')
      }, 2000)
    }

    completeInvite()
  }, [token, supabase, router])

  if (status === 'processing') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="text-gray-600">Setting up your account...</p>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full text-center space-y-4">
          <div className="text-red-600 font-medium">{error}</div>
          <button
            onClick={() => router.push('/dashboard')}
            className="text-blue-600 hover:underline"
          >
            Go to dashboard
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md w-full text-center space-y-4">
        <div className="text-green-600 text-5xl">✓</div>
        <h1 className="text-2xl font-bold text-gray-900">{finishedJob}</h1>
        <p className="text-gray-600">Redirecting you to the dashboard...</p>
      </div>
    </div>
  )
}
