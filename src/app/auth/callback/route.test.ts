import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession: async () => ({ error: null }) } }),
}))

import { safeNextPath, trustedForwardedHost } from './route'

describe('auth callback redirect', () => {
  it('keeps a single-origin path and rejects protocol-relative next', () => {
    expect(safeNextPath('/dashboard')).toBe('/dashboard')
    expect(safeNextPath('/schedule/abc')).toBe('/schedule/abc')
    expect(safeNextPath('https://evil.test')).toBe('/dashboard')
    expect(safeNextPath('//evil.test')).toBe('/dashboard')
    expect(safeNextPath(null)).toBe('/dashboard')
  })

  it('ignores x-forwarded-host unless it equals the request host', () => {
    expect(trustedForwardedHost('dingr.test', 'dingr.test')).toBe('dingr.test')
    expect(trustedForwardedHost('dingr.test', 'evil.test')).toBeNull()
    expect(trustedForwardedHost('dingr.test', null)).toBeNull()
  })
})
