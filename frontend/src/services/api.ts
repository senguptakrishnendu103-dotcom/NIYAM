import { requireSupabase } from '../lib/supabase'
import type { FacilityRequirement, WorkspaceAssistantResponse } from '../types/compliance.types'
import type {
  RegulatoryAuthority,
  RegulatoryRequirement,
  RegulatoryRequirementCreate,
  RegulatoryRequirementUpdate,
  RegulatoryRuleVersion,
  RegulatoryRuleVersionCreate,
  RegulatorySource,
  RegulatorySourceCreate,
  RegulatorySourceUpdate,
} from '../types/regulatory.types'
import type { ExtractedPdfText } from '../types/document.types'
import type { FacilityAssessment, UploadedDocument } from '../types/database.types'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers)
  headers.set('Content-Type', 'application/json')
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })
  if (!response.ok) {
    let detail = `NIYAM API request failed (${response.status})`
    try {
      const body: unknown = await response.json()
      if (typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string') {
        detail = body.detail
      }
    } catch (caught) {
      if (!(caught instanceof SyntaxError)) throw caught
    }
    throw new Error(detail)
  }
  return response.json()
}

async function authenticatedRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const { data, error } = await requireSupabase().auth.getSession()
  if (error) throw error
  if (!data.session) throw new Error('Sign in to access facility data.')
  const headers = new Headers(options?.headers)
  headers.set('Authorization', `Bearer ${data.session.access_token}`)
  return request<T>(path, { ...options, headers })
}

export const api = {
  health: () => request<{ status: string; service: string; supabase_configured: boolean }>('/health'),
  me: (accessToken: string) => request<{ data: { id: string; email: string | null } }>('/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  }),
  listAssessments: (facilityId: string) =>
    authenticatedRequest<FacilityAssessment[]>(`/assessments?facility_id=${encodeURIComponent(facilityId)}`),
  createAssessment: (facilityId: string, assessmentName: string) =>
    authenticatedRequest<FacilityAssessment>('/assessments', {
      method: 'POST',
      body: JSON.stringify({ facility_id: facilityId, assessment_name: assessmentName }),
    }),
  listFacilityRequirements: (facilityId: string) =>
    authenticatedRequest<FacilityRequirement[]>(
      `/facilities/${encodeURIComponent(facilityId)}/requirements`,
    ),
  queryWorkspaceAssistant: (facilityId: string, question: string) =>
    authenticatedRequest<WorkspaceAssistantResponse>(
      `/facilities/${encodeURIComponent(facilityId)}/assistant/query`,
      {
        method: 'POST',
        body: JSON.stringify({ question }),
      },
    ),
  listDocuments: (facilityId: string) =>
    authenticatedRequest<UploadedDocument[]>(`/documents?facility_id=${encodeURIComponent(facilityId)}`),
  createDocument: (document: {
    facility_id: string
    file_name: string
    storage_path: string
    file_size: number
    document_category: string
  }) =>
    authenticatedRequest<UploadedDocument>('/documents', {
      method: 'POST',
      body: JSON.stringify(document),
    }),
  extractDocumentText: (documentId: string) =>
    authenticatedRequest<ExtractedPdfText>(
      `/documents/${encodeURIComponent(documentId)}/extract-text`,
    ),
  listRegulatoryAuthorities: () =>
    authenticatedRequest<RegulatoryAuthority[]>('/regulatory/authorities'),
  listRegulatorySources: () =>
    authenticatedRequest<RegulatorySource[]>('/regulatory/sources'),
  createRegulatorySource: (payload: RegulatorySourceCreate) =>
    authenticatedRequest<RegulatorySource>('/regulatory/sources', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateRegulatorySource: (sourceId: string, payload: RegulatorySourceUpdate) =>
    authenticatedRequest<RegulatorySource>(`/regulatory/sources/${encodeURIComponent(sourceId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  listRegulatoryRequirements: () =>
    authenticatedRequest<RegulatoryRequirement[]>('/regulatory/requirements'),
  createRegulatoryRequirement: (payload: RegulatoryRequirementCreate) =>
    authenticatedRequest<RegulatoryRequirement>('/regulatory/requirements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateRegulatoryRequirement: (requirementId: string, payload: RegulatoryRequirementUpdate) =>
    authenticatedRequest<RegulatoryRequirement>(
      `/regulatory/requirements/${encodeURIComponent(requirementId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),
  listRegulatoryRuleVersions: (requirementId: string) =>
    authenticatedRequest<RegulatoryRuleVersion[]>(
      `/regulatory/requirements/${encodeURIComponent(requirementId)}/versions`,
    ),
  createRegulatoryRuleVersion: (requirementId: string, payload: RegulatoryRuleVersionCreate) =>
    authenticatedRequest<RegulatoryRuleVersion>(
      `/regulatory/requirements/${encodeURIComponent(requirementId)}/versions`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  reviewRegulatoryRuleVersion: (
    requirementId: string,
    versionId: string,
    humanReviewStatus: 'approved' | 'needs_research' | 'rejected',
  ) =>
    authenticatedRequest<RegulatoryRuleVersion>(
      `/regulatory/requirements/${encodeURIComponent(requirementId)}/versions/${encodeURIComponent(versionId)}`,
      { method: 'PATCH', body: JSON.stringify({ human_review_status: humanReviewStatus }) },
    ),
}
