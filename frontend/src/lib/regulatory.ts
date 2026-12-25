export function statusLabel(value: string): string {
  return value.replaceAll('_', ' ')
}

export function statusClass(value: string): string {
  if (value === 'approved' || value === 'verified' || value === 'current') return 'success'
  if (value === 'rejected' || value === 'unavailable' || value === 'superseded') return 'danger'
  if (value === 'pending_review') return 'warning'
  return 'neutral'
}

export function parseJsonObject(value: string, label: string): Record<string, unknown> {
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error(`${label} must be valid JSON.`)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} must be a JSON object.`)
  }
  return parsed as Record<string, unknown>
}

export function lineList(value: string): string[] {
  return value.split('\n').map(item => item.trim()).filter(Boolean)
}

export function commaList(value: string): string[] {
  return value.split(',').map(item => item.trim()).filter(Boolean)
}
