import { requireSupabase } from '../lib/supabase'
import type { Facility } from '../types/database.types'

export type FacilityInput = Omit<Facility, 'id' | 'owner_id' | 'created_at' | 'updated_at'>

export const facilityService = {
  async getCurrentFacility(): Promise<Facility | null> {
    const { data, error } = await requireSupabase()
      .from('facilities')
      .select('*')
      .limit(1)
      .maybeSingle()
    if (error) throw error
    return data as Facility | null
  },

  async createOrUpdate(input: FacilityInput): Promise<Facility> {
    const client = requireSupabase()
    const { data: { user }, error: authError } = await client.auth.getUser()
    if (authError) throw authError
    if (!user) throw new Error('Your Supabase session is not authenticated. Sign out and sign back in, then retry.')
    const { data: { session }, error: sessionError } = await client.auth.getSession()
    if (sessionError) throw sessionError
    if (!session || session.user.id !== user.id) {
      throw new Error('Your Supabase session is out of sync. Sign out and back in, then retry.')
    }

    const existing = await this.getCurrentFacility()
    if (existing) {
      const { data, error } = await client
        .from('facilities')
        .update(input)
        .eq('id', existing.id)
        .setHeader('Authorization', `Bearer ${session.access_token}`)
        .select()
        .single()
      if (error) throw error
      return data as Facility
    }

    const { data, error } = await client
      .rpc('create_facility_for_current_user', { p_facility: input })
      .setHeader('Authorization', `Bearer ${session.access_token}`)
      .single()
    if (error) throw error
    return data as Facility
  },
}
