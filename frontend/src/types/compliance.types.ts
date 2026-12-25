export type RequirementApplicabilityStatus =
  | 'APPLICABLE'
  | 'NOT_APPLICABLE'
  | 'NEEDS_INFORMATION'
  | 'NEEDS_RESEARCH'

export interface FacilityRequirement {
  requirement_id: string | null
  title: string | null
  description: string | null
  required_supporting_documents: string[]
  status: RequirementApplicabilityStatus
  human_review_required: boolean
  reason: string
  jurisdiction: string | null
  issuing_authority: string | null
  provision_reference: string | null
  official_application_url: string | null
  official_proforma_url: string | null
  verification_url: string | null
  source: {
    title: string | null
    url: string | null
    last_verified_at: string | null
  }
}

export type WorkspaceAssistantIntent =
  | 'missing_evidence'
  | 'expiring_evidence'
  | 'review_preparation'
  | 'assessment_summary'
  | 'requirement_search'

export interface WorkspaceAssistantCitation {
  kind: 'regulatory_requirement' | 'facility_record'
  id: string | null
  title: string
  detail: string | null
  status: string | null
  source_title: string | null
  source_url: string | null
  last_verified_at: string | null
}

export interface WorkspaceAssistantResponse {
  intent: WorkspaceAssistantIntent
  answer: string
  citations: WorkspaceAssistantCitation[]
  disclaimer: string
  human_review_required: boolean
}
