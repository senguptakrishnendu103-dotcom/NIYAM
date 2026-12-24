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

  async createOrUpdate(input: FacilityInput, userId: string): Promise<Facility> {
    const client = requireSupabase()
    const existing = await this.getCurrentFacility()
    const result = existing
      ? await client.from('facilities').update(input).eq('id', existing.id).select().single()
      : await client.from('facilities').upsert({ ...input, owner_id: userId }, { onConflict: 'owner_id' }).select().single()
    if (result.error) throw result.error
    return result.data as Facility
  },
}
