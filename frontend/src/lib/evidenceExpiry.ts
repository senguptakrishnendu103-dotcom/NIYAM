export interface EvidenceExpiryState {
  label: string
  className: 'danger' | 'warning' | 'success'
  daysRemaining: number
}

export function evidenceExpiryState(expiryDate: string | null | undefined, today = new Date()): EvidenceExpiryState | null {
  if (!expiryDate) return null
  const expiry = new Date(`${expiryDate}T00:00:00`)
  if (Number.isNaN(expiry.getTime())) return null
  const startOfToday = new Date(today)
  startOfToday.setHours(0, 0, 0, 0)
  const days = Math.round((expiry.getTime() - startOfToday.getTime()) / 86_400_000)
  if (days < 0) return { label: `Expired ${expiry.toLocaleDateString()}`, className: 'danger', daysRemaining: days }
  if (days === 0) return { label: 'Expires today', className: 'warning', daysRemaining: days }
  if (days <= 30) return { label: `Expires in ${days} day${days === 1 ? '' : 's'}`, className: 'warning', daysRemaining: days }
  return { label: `Expires ${expiry.toLocaleDateString()}`, className: 'success', daysRemaining: days }
}
