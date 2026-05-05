import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { isAdmin } from './utils/auth'
import ProtectedRoute from './components/ProtectedRoute'
import OnboardingGuard from './components/OnboardingGuard'
import AdminBlock from './components/AdminBlock'
import ImpersonationBanner from './components/ImpersonationBanner'
import WorkflowList from './pages/WorkflowList'
import FlowBuilder from './pages/FlowBuilder'
import LoginRedirect from './pages/LoginRedirect'
import OnboardingDashboard from './pages/OnboardingDashboard'
import OnboardingStatusPage from './pages/OnboardingStatusPage'
import AdminCustomers from './pages/AdminCustomers'
import SetPasswordPage from './pages/SetPasswordPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import TeamPage from './pages/TeamPage'
import InboxPage from './pages/InboxPage'
import CheckInsPage from './pages/CheckInsPage'
import TemplatesPage from './pages/TemplatesPage'
import GeofencesPage from './pages/GeofencesPage'
import ApiKeysPage from './pages/ApiKeysPage'
import ApiDocsPage from './pages/ApiDocsPage'
import ImpersonationLogPage from './pages/ImpersonationLogPage'
import AdminSettingsPage from './pages/AdminSettingsPage'
import FallbackPage from './pages/FallbackPage'

function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-800 mb-2">404</h1>
        <p className="text-gray-500">Page not found</p>
      </div>
    </div>
  )
}

/** Land users on a sensible page based on role: admins see customers, others see flows. */
function HomeRedirect() {
  return <Navigate to={isAdmin() ? '/admin/customers' : '/flows'} replace />
}

function App() {
  return (
    <BrowserRouter>
      <ImpersonationBanner />
      <Routes>
        <Route path="/login" element={<LoginRedirect />} />
        <Route path="/onboarding/set-password" element={<SetPasswordPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/onboarding" element={<OnboardingDashboard />} />
          <Route path="/onboarding/status" element={<OnboardingStatusPage />} />
          <Route path="/admin/customers" element={<AdminCustomers />} />
          <Route path="/admin/impersonations" element={<ImpersonationLogPage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route element={<AdminBlock />}>
            <Route element={<OnboardingGuard />}>
              <Route path="/flows" element={<WorkflowList />} />
              <Route path="/flows/new" element={<FlowBuilder />} />
              <Route path="/flows/:id" element={<FlowBuilder />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="/inbox" element={<InboxPage />} />
              <Route path="/checkins" element={<CheckInsPage />} />
              <Route path="/templates" element={<TemplatesPage />} />
              <Route path="/fallback" element={<FallbackPage />} />
              <Route path="/geofences" element={<GeofencesPage />} />
              <Route path="/api-keys" element={<ApiKeysPage />} />
              <Route path="/api-docs" element={<ApiDocsPage />} />
            </Route>
          </Route>
        </Route>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
