export type FacilityType =
  | 'Hospital'
  | 'Clinic'
  | 'Diagnostic laboratory'
  | 'Pathology laboratory'
  | 'Other healthcare facility'

export type FacilityOwnershipType =
  | 'government'
  | 'private'
  | 'trust_or_charitable'
  | 'cooperative'
  | 'other'

export type FacilityApplicabilityFlags = Record<string, boolean | null>
export type FacilityStaffingCounts = Record<string, number | null>

export interface Facility {
  id: string
  name: string
  facility_type: FacilityType
  state: string
  city: string
  district: string | null
  address: string
  registration_number: string | null
  organisation_size: string
  ownership_type: FacilityOwnershipType | null
  bed_capacity: number | null
  services: FacilityApplicabilityFlags
  equipment: FacilityApplicabilityFlags
  staffing: FacilityStaffingCounts
  relevant_compliance_areas: string[]
  contact_name: string
  contact_email: string
  owner_id: string
  created_at: string
  updated_at: string
}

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

export interface UploadedDocument {
  id: string
  facility_id: string
  uploaded_by: string
  file_name: string
  storage_path: string
  file_type: string
  file_size: number
  document_category: string
  processing_status: 'uploaded' | 'pending' | 'processing' | 'processed' | 'failed'
  review_status: string
  uploaded_at: string
  updated_at: string
}
