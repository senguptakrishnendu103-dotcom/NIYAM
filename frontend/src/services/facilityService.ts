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

    const existing = await this.getCurrentFacility()
    const result = existing
      ? await client.from('facilities').update(input).eq('id', existing.id).select().single()
      : await client.from('facilities').upsert({ ...input, owner_id: user.id }, { onConflict: 'owner_id' }).select().single()
    if (result.error) throw result.error
    return result.data as Facility
  },
}
