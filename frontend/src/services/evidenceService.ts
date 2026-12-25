import { requireSupabase } from '../lib/supabase'

export interface ComplianceEvidenceLink {
  id: string
  facility_id: string
  requirement_id: string
  evidence_label: string
  uploaded_document_id: string
  linked_by: string
  review_status: 'pending_review' | 'reviewed' | 'needs_follow_up'
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export const evidenceService = {
  async list(facilityId: string): Promise<ComplianceEvidenceLink[]> {
    const { data, error } = await requireSupabase()
      .from('compliance_evidence_links')
      .select('*')
      .eq('facility_id', facilityId)
      .order('created_at', { ascending: false })
    if (error) throw error
    return data as ComplianceEvidenceLink[]
  },

  async link(input: {
    facilityId: string
    requirementId: string
    evidenceLabel: string
    documentId: string
    userId: string
  }): Promise<ComplianceEvidenceLink> {
    const { data, error } = await requireSupabase()
      .from('compliance_evidence_links')
      .insert({
        facility_id: input.facilityId,
        requirement_id: input.requirementId,
        evidence_label: input.evidenceLabel,
        uploaded_document_id: input.documentId,
        linked_by: input.userId,
      })
      .select('*')
      .single()
    if (error) throw error
    return data as ComplianceEvidenceLink
  },

  async unlink(linkId: string): Promise<void> {
    const { error } = await requireSupabase()
      .from('compliance_evidence_links')
      .delete()
      .eq('id', linkId)
    if (error) throw error
  },

  async review(linkId: string, status: 'reviewed' | 'needs_follow_up', userId: string): Promise<ComplianceEvidenceLink> {
    const { data, error } = await requireSupabase()
      .from('compliance_evidence_links')
      .update({ review_status: status, reviewed_by: userId, reviewed_at: new Date().toISOString() })
      .eq('id', linkId)
      .select('*')
      .single()
    if (error) throw error
    return data as ComplianceEvidenceLink
  },
}
