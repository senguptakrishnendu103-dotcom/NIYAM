import { api } from './api'
import type { FacilityRequirement } from '../types/compliance.types'

export type { FacilityRequirement } from '../types/compliance.types'

export const complianceService = {
  async listFacilityRequirements(facilityId: string): Promise<FacilityRequirement[]> {
    const requirements = await api.listFacilityRequirements(facilityId)
    if (!Array.isArray(requirements)) {
      throw new Error('The compliance API returned an invalid checklist response.')
    }
    return requirements.map(requirement => ({
      ...requirement,
      required_supporting_documents: Array.isArray(requirement.required_supporting_documents)
        ? requirement.required_supporting_documents.filter((document): document is string => typeof document === 'string')
        : [],
      source: requirement.source ?? { title: null, url: null, last_verified_at: null },
    }))
  },
}
