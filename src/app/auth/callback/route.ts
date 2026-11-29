import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return '/dashboard'
  return next
}

export function trustedForwardedHost(requestHost: string, forwardedHost: string | null): string | null {
  if (!forwardedHost || forwardedHost !== requestHost) return null
  return forwardedHost
}

export async function GET(request: Request) {
  const { searchParams, origin, host } = new URL(request.url)
  const code = searchParams.get('code')
  const next = safeNextPath(searchParams.get('next'))

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    
    if (!error) {
      const forwardedHost = trustedForwardedHost(host, request.headers.get('x-forwarded-host'))
      const isLocalEnv = process.env.NODE_ENV === 'development'
      
      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${next}`)
      } else if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${next}`)
      } else {
        return NextResponse.redirect(`${origin}${next}`)
      }
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`)
}
