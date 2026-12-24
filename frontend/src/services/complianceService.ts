import { api } from './api'
import type { FacilityRequirement } from '../types/compliance.types'

export type { FacilityRequirement } from '../types/compliance.types'

export const complianceService = {
  async listFacilityRequirements(facilityId: string): Promise<FacilityRequirement[]> {
    return api.listFacilityRequirements(facilityId)
  },
}
