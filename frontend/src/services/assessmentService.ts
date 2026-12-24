import { requireSupabase } from '../lib/supabase'

export interface FacilityAssessment {
  id: string
  facility_id: string
  assessment_name: string
  assessment_status: string
  overall_progress: number
  created_by: string
  created_at: string
  updated_at: string
}

export const assessmentService = {
  async list(facilityId: string): Promise<FacilityAssessment[]> {
    const { data, error } = await requireSupabase()
      .from('compliance_assessments')
      .select('*')
      .eq('facility_id', facilityId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return data as FacilityAssessment[]
  },

  async create(facilityId: string, userId: string, assessmentName: string): Promise<FacilityAssessment> {
    const { data, error } = await requireSupabase()
      .from('compliance_assessments')
      .insert({
        facility_id: facilityId,
        created_by: userId,
        assessment_name: assessmentName,
        assessment_status: 'Not yet assessed',
        overall_progress: 0,
      })
      .select()
      .single()
    if (error) throw error
    return data as FacilityAssessment
  },
}
