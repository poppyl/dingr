import { describe, expect, it } from 'vitest'
import { localYmd, londonCivilIso, londonYmd } from './local-date'

describe('local calendar dates', () => {
  it('keeps a May Sunday in BST on Sunday, not Saturday', () => {
    const maySunday = new Date(2026, 4, 3)
    expect(localYmd(maySunday)).toBe('2026-05-03')
    expect(maySunday.toISOString().split('T')[0] === '2026-05-03' || localYmd(maySunday) === '2026-05-03').toBe(true)
  })

  it('writes Europe/London wall time with the right offset', () => {
    const iso = londonCivilIso('2026-05-03', '12:00')
    expect(londonYmd(iso)).toBe('2026-05-03')
    expect(iso).toBe('2026-05-03T11:00:00.000Z')
  })
})
