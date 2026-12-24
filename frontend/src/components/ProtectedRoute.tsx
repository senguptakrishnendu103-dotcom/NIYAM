import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

export function ProtectedRoute({ requireFacility = false }: { requireFacility?: boolean }) {
  const { session, loading, facility, facilityLoading } = useAuth()
  if (loading || (session && requireFacility && facilityLoading)) {
    return <div className="route-message">Loading your secure workspace…</div>
  }
  if (!session) return <Navigate to="/login" replace />
  if (requireFacility && !facility) return <Navigate to="/onboarding" replace />
  return <Outlet />
}

export function AuthOnlyRoute() {
  const { session, loading, facility, facilityLoading } = useAuth()
  if (loading || (session && facilityLoading)) return <div className="route-message">Loading your secure workspace…</div>
  if (session) return <Navigate to={facility ? '/app' : '/onboarding'} replace />
  return <Outlet />
}
