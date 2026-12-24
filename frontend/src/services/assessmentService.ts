import { api } from './api'
import type { FacilityAssessment } from '../types/database.types'

export type { FacilityAssessment } from '../types/database.types'

export const assessmentService = {
  async list(facilityId: string): Promise<FacilityAssessment[]> {
    return api.listAssessments(facilityId)
  },

  async create(facilityId: string, assessmentName: string): Promise<FacilityAssessment> {
    return api.createAssessment(facilityId, assessmentName)
  },
}
