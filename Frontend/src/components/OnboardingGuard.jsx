import { useEffect } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import useOnboardingStore from '../store/onboardingStore'
import LoadingSpinner from './LoadingSpinner'

/**
 * OnboardingGuard
 *
 * Router guard that enforces onboarding-status-based access control.
 * On mount, fetches the current onboarding status from the backend using
 * the wabaId stored in localStorage. While loading, renders a spinner and
 * blocks the outlet. Once resolved, redirects based on status:
 *   - NOT_STARTED → /onboarding
 *   - IN_PROGRESS → /onboarding/status
 *   - COMPLETED   → renders the protected <Outlet />
 *
 * On API error the store resets status to NOT_STARTED, so the redirect
 * to /onboarding is handled automatically.
 *
 * Requirements: 1.1–1.7
 */
function OnboardingGuard() {
  const onboardingStatus = useOnboardingStore((state) => state.onboardingStatus)
  const isLoading = useOnboardingStore((state) => state.isLoading)
  const fetchOnboardingStatus = useOnboardingStore((state) => state.fetchOnboardingStatus)

  useEffect(() => {
    const wabaId = localStorage.getItem('smartx_waba_id')
    const cachedStatus = localStorage.getItem('smartx_onboarding_status')

    // If no wabaId but we have a cached COMPLETED status, trust it and skip the API call.
    // This covers admin accounts that are already onboarded without a local wabaId.
    if (!wabaId && cachedStatus === 'COMPLETED') {
      useOnboardingStore.setState({ onboardingStatus: 'COMPLETED', isLoading: false })
      return
    }

    fetchOnboardingStatus(wabaId)
  }, [fetchOnboardingStatus])

  // Requirement 1.6: show loading indicator while fetching; block outlet
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LoadingSpinner message="Checking onboarding status..." />
      </div>
    )
  }

  // Requirement 1.1: NOT_STARTED → redirect to /onboarding
  if (onboardingStatus === 'NOT_STARTED') {
    return <Navigate to="/onboarding" replace />
  }

  // Requirement 1.2: IN_PROGRESS → redirect to /onboarding/status
  if (onboardingStatus === 'IN_PROGRESS') {
    return <Navigate to="/onboarding/status" replace />
  }

  // Requirement 1.3: COMPLETED → allow access to the requested route
  return <Outlet />
}

export default OnboardingGuard
