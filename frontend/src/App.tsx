import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './layouts/AppLayout'
import { AuthPage, LandingPage } from './pages/PublicPages'
import { OnboardingPage, DashboardPage, OrganisationPage, DocumentsPage } from './pages/AppPages'
import { ReviewerPage } from './pages/ReviewerPage'
import { AssessmentsPage, AssistantPage, ReportsPage, SettingsPage } from './pages/WorkspacePages'
import { AuthOnlyRoute, ProtectedRoute } from './components/ProtectedRoute'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'
import { AuthProvider } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route element={<AuthOnlyRoute />}>
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/signup" element={<AuthPage mode="signup" />} />
              <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route path="/reset-password" element={<AuthPage mode="reset" />} />
            </Route>
            <Route element={<ProtectedRoute requireFacility />}>
              <Route path="/app" element={<AppLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="organisation" element={<OrganisationPage />} />
                <Route path="documents" element={<DocumentsPage />} />
                <Route path="assessments" element={<RouteErrorBoundary><AssessmentsPage /></RouteErrorBoundary>} />
                <Route path="assistant" element={<AssistantPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="reviewer" element={<RouteErrorBoundary><ReviewerPage /></RouteErrorBoundary>} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}
