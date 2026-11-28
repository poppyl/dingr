'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

interface GameSignupButtonsProps {
  eventId: string
  eventDate: string
  currentStatus: string | null
  signupId: string | null
  hasBlackoutDate: boolean
  blackoutDateId: string | null
}

const answers = [
  { label: 'In', status: 'confirmed', selected: 'bg-green-600 text-white', idle: 'bg-green-50 text-green-700 hover:bg-green-100 border border-green-200' },
  { label: 'Maybe', status: 'interested', selected: 'bg-yellow-500 text-white', idle: 'bg-yellow-50 text-yellow-700 hover:bg-yellow-100 border border-yellow-200' },
  { label: 'Out', status: 'declined', selected: 'bg-red-600 text-white', idle: 'bg-red-50 text-red-700 hover:bg-red-100 border border-red-200' },
] as const

export default function GameSignupButtons({
  eventId,
  currentStatus,
  signupId,
  hasBlackoutDate,
}: GameSignupButtonsProps) {
  const [loading, setLoading] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [pendingAction, setPendingAction] = useState<'confirmed' | 'interested' | null>(null)

  const router = useRouter()
  const supabase = createClient()

  const handleSignup = async (status: 'confirmed' | 'interested' | 'declined') => {
    if ((status === 'confirmed' || status === 'interested') && hasBlackoutDate && !showConfirmation) {
      setPendingAction(status)
      setShowConfirmation(true)
      return
    }

    setLoading(true)
    setShowConfirmation(false)
    setPendingAction(null)

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setLoading(false)
      return
    }

    if (signupId) {
      await supabase.from('event_signups').update({ status }).eq('id', signupId)
    } else {
      await supabase.from('event_signups').insert({
        event_id: eventId,
        profile_id: user.id,
        status,
      })
    }

    router.refresh()
    setLoading(false)
  }

  const handleCancel = async () => {
    if (!signupId) return

    setLoading(true)
    await supabase.from('event_signups').delete().eq('id', signupId)
    router.refresh()
    setLoading(false)
  }

  if (showConfirmation) {
    const pendingLabel = pendingAction === 'confirmed' ? 'In' : 'Maybe'
    return (
      <div className="space-y-4">
        <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <p className="text-sm text-yellow-800">
            <strong>Heads up!</strong> You previously marked this date as unavailable.
            Are you sure you want to change your availability?
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => pendingAction && handleSignup(pendingAction)}
            disabled={loading}
            className="flex-1 px-4 py-2 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            {loading ? 'Updating...' : `Yes, ${pendingLabel}`}
          </button>
          <button
            onClick={() => {
              setShowConfirmation(false)
              setPendingAction(null)
            }}
            className="flex-1 px-4 py-2 bg-gray-100 text-gray-700 font-medium rounded-lg hover:bg-gray-200"
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">Are you available for this game?</p>

      <div className="flex gap-2">
        {answers.map((answer) => {
          const selected = currentStatus === answer.status
          return (
            <button
              key={answer.status}
              onClick={() => handleSignup(answer.status)}
              disabled={loading}
              aria-pressed={selected}
              className={`flex-1 px-4 py-2 font-medium rounded-lg transition-colors disabled:opacity-50 ${
                selected ? answer.selected : answer.idle
              }`}
            >
              {answer.label}
            </button>
          )
        })}
      </div>

      {currentStatus && (
        <button
          onClick={handleCancel}
          disabled={loading}
          className="w-full text-sm text-gray-500 hover:text-gray-700"
        >
          Clear my response
        </button>
      )}
    </div>
  )
}
