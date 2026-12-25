import { requireSupabase } from '../lib/supabase'
import { api } from './api'
import type { RegulatoryAuditLog, ReviewerAccess } from '../types/regulatory.types'

export const regulatoryService = {
  async getOwnReviewerAccess(userId: string): Promise<ReviewerAccess | null> {
    const { data, error } = await requireSupabase()
      .from('regulatory_reviewers')
      .select('role, is_active')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) throw error
    return (data as ReviewerAccess | null) ?? null
  },

  async listAuditLogs(limit = 50): Promise<RegulatoryAuditLog[]> {
    const { data, error } = await requireSupabase()
      .from('regulatory_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) throw error
    return data as RegulatoryAuditLog[]
  },

  listAuthorities: () => api.listRegulatoryAuthorities(),
  listSources: () => api.listRegulatorySources(),
  createSource: api.createRegulatorySource,
  updateSource: api.updateRegulatorySource,
  listRequirements: () => api.listRegulatoryRequirements(),
  createRequirement: api.createRegulatoryRequirement,
  updateRequirement: api.updateRegulatoryRequirement,
  listRuleVersions: api.listRegulatoryRuleVersions,
  createRuleVersion: api.createRegulatoryRuleVersion,
  reviewRuleVersion: api.reviewRegulatoryRuleVersion,
}
