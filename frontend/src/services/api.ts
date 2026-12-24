const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  })
  if (!response.ok) {
    throw new Error(`NIYAM API request failed (${response.status})`)
  }
  return response.json()
}

export const api = {
  health: () => request<{ status: string; service: string; supabase_configured: boolean }>('/health'),
  me: (accessToken: string) => request<{ data: { id: string; email: string | null } }>('/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  }),
}
