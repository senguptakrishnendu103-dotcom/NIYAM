import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Facility } from '../types/database.types'

export interface AuthContextValue {
  session: Session | null
  loading: boolean
  facility: Facility | null
  facilityLoading: boolean
  refreshFacility: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
