import { requireSupabase } from '../lib/supabase'

export interface Profile {
  id: string
  full_name: string | null
  email: string
  avatar_url: string | null
}

export const profileService = {
  async get(userId: string): Promise<Profile> {
    const { data, error } = await requireSupabase()
      .from('profiles')
      .select('id,full_name,email,avatar_url')
      .eq('id', userId)
      .single()
    if (error) throw error
    return data as Profile
  },

  async updateName(userId: string, fullName: string): Promise<Profile> {
    const client = requireSupabase()
    const { error: authError } = await client.auth.updateUser({ data: { full_name: fullName } })
    if (authError) throw authError
    const { data, error } = await client
      .from('profiles')
      .update({ full_name: fullName })
      .eq('id', userId)
      .select('id,full_name,email,avatar_url')
      .single()
    if (error) throw error
    return data as Profile
  },
}
