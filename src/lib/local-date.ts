export function localYmd(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function londonYmd(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(iso))
}

export function londonHm(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

export function londonCivilIso(ymd: string, hm: string): string {
  const utc = new Date(`${ymd}T${hm}:00Z`)
  const london = new Date(utc.toLocaleString('en-US', { timeZone: 'Europe/London' }))
  return new Date(utc.getTime() + (utc.getTime() - london.getTime())).toISOString()
}
