import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from '../lib/supabase'
import { facilityService } from '../services/facilityService'
import type { Facility } from '../types/database.types'
import { AuthContext } from './authContextValue'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(supabaseConfigured)
  const [facilityState, setFacilityState] = useState<{ userId: string; facility: Facility | null } | null>(null)

  useEffect(() => {
    if (!supabase) return
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession)
    })
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) console.error('Unable to restore Supabase session:', error.message)
      setSession(data.session)
      setLoading(false)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user.id ?? null
  useEffect(() => {
    if (!userId) return
    let active = true
    void facilityService.getCurrentFacility().then((result) => {
      if (active) setFacilityState({ userId, facility: result })
    }).catch((error: unknown) => {
      if (active) {
        console.error('Unable to load organisation:', error)
        setFacilityState({ userId, facility: null })
      }
    })
    return () => { active = false }
  }, [userId])

  const facility = userId && facilityState?.userId === userId ? facilityState.facility : null
  const facilityLoading = Boolean(userId && facilityState?.userId !== userId)
  const refreshFacility = async () => {
    if (!userId) return
    const result = await facilityService.getCurrentFacility()
    setFacilityState({ userId, facility: result })
  }

  return (
    <AuthContext.Provider value={{ session, loading, facility, facilityLoading, refreshFacility }}>
      {children}
    </AuthContext.Provider>
  )
}
