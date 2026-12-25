export type RegulatorySourceType = 'act' | 'rule' | 'regulation' | 'guidance' | 'portal' | 'form' | 'other'
export type RegulatorySourceStatus = 'current' | 'superseded' | 'unavailable' | 'unknown'
export type VerificationStatus = 'unverified' | 'verified' | 'unavailable'
export type HumanReviewStatus = 'needs_research' | 'pending_review' | 'approved' | 'rejected'

export interface RegulatoryAuthority {
  id: string
  code: string
  name: string
  jurisdiction: string
  official_website: string
}

export interface RegulatorySource {
  id: string
  title: string
  issuing_authority: string | null
  official_source_url: string | null
  jurisdiction: string | null
  publication_date: string | null
  effective_date: string | null
  version: string | null
  last_verified_at: string | null
  verification_status: VerificationStatus
  authority_id: string | null
  source_type: RegulatorySourceType
  source_status: RegulatorySourceStatus
  human_review_status: HumanReviewStatus
  source_notes: string | null
  created_at: string
  updated_at: string
}

export interface RegulatorySourceCreate {
  title: string
  issuing_authority?: string
  official_source_url: string
  jurisdiction: string
  source_type: RegulatorySourceType
  authority_id?: string
  version?: string
  source_notes?: string
}

export type RegulatorySourceUpdate = Partial<
  Pick<
    RegulatorySource,
    | 'title'
    | 'issuing_authority'
    | 'official_source_url'
    | 'jurisdiction'
    | 'source_type'
    | 'authority_id'
    | 'version'
    | 'source_status'
    | 'verification_status'
    | 'human_review_status'
    | 'last_verified_at'
    | 'source_notes'
  >
>

export interface RegulatoryRequirement {
  requirement_id: string
  title: string
  description: string
  jurisdiction: string
  applicable_facility_types: string[]
  applicable_conditions: Record<string, unknown>
  issuing_authority_id: string | null
  regulatory_basis: string | null
  source_id: string | null
  provision_reference: string | null
  required_supporting_documents: string[]
  official_application_url: string | null
  official_proforma_url: string | null
  verification_url: string | null
  effective_from: string | null
  effective_until: string | null
  last_verified_at: string | null
  source_status: RegulatorySourceStatus
  human_review_status: HumanReviewStatus
  created_by: string | null
  last_reviewed_by: string | null
  created_at: string
  updated_at: string
}

export interface RegulatoryRequirementCreate {
  requirement_id: string
  title: string
  description?: string
  jurisdiction: string
  applicable_facility_types: string[]
  applicable_conditions: Record<string, unknown>
  source_id?: string
  provision_reference?: string
  required_supporting_documents: string[]
  official_application_url?: string
  official_proforma_url?: string
  verification_url?: string
  effective_from?: string
  effective_until?: string
}

export type RegulatoryRequirementUpdate = Partial<
  Pick<
    RegulatoryRequirement,
    | 'title'
    | 'description'
    | 'jurisdiction'
    | 'applicable_facility_types'
    | 'applicable_conditions'
    | 'source_id'
    | 'provision_reference'
    | 'required_supporting_documents'
    | 'official_application_url'
    | 'official_proforma_url'
    | 'verification_url'
    | 'effective_from'
    | 'effective_until'
    | 'source_status'
    | 'human_review_status'
  >
>

export interface RegulatoryRuleVersion {
  id: string
  requirement_id: string
  version: number
  rule_definition: Record<string, unknown>
  source_id: string | null
  effective_from: string | null
  effective_until: string | null
  human_review_status: HumanReviewStatus
  reviewed_by: string | null
  reviewed_at: string | null
  created_by: string | null
  created_at: string
}

export interface RegulatoryRuleVersionCreate {
  version: number
  rule_definition: Record<string, unknown>
  source_id?: string
  effective_from?: string
  effective_until?: string
}

export interface ReviewerAccess {
  role: string
  is_active: boolean
}

export interface RegulatoryAuditLog {
  id: string
  actor_id: string | null
  action: 'INSERT' | 'UPDATE' | 'DELETE'
  entity_name: string
  entity_id: string
  before_data: Record<string, unknown> | null
  after_data: Record<string, unknown> | null
  created_at: string
}
