// Feature: meta-onboarding-dashboard, Integration Test: Onboarding Routing
// Validates: Requirements 1.1, 1.2, 1.3, 1.4

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route, Navigate } from 'react-router-dom'

// ─── Mock localStorage ────────────────────────────────────────────────────────
const localStorageMock = (() => {
  let store = {}
  return {
    getItem:    (key)        => store[key] ?? null,
    setItem:    (key, value) => { store[key] = String(value) },
    removeItem: (key)        => { delete store[key] },
    clear:      ()           => { store = {} },
  }
})()

vi.stubGlobal('localStorage', localStorageMock)

// ─── Mock onboardingStore ─────────────────────────────────────────────────────
// We mock the store so we can control onboardingStatus and fetchOnboardingStatus
// without making real API calls.

vi.mock('../../store/onboardingStore', () => {
  const mockStore = vi.fn()
  return { default: mockStore }
})

import useOnboardingStore from '../../store/onboardingStore'
import ProtectedRoute from '../../components/ProtectedRoute'
import OnboardingGuard from '../../components/OnboardingGuard'

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Configures the mocked onboarding store to return the given state.
 * OnboardingGuard calls useOnboardingStore with selector functions for:
 *   - onboardingStatus
 *   - isLoading
 *   - fetchOnboardingStatus
 */
function mockOnboardingStore({
  onboardingStatus = 'NOT_STARTED',
  isLoading = false,
  fetchOnboardingStatus = vi.fn(),
} = {}) {
  const state = { onboardingStatus, isLoading, fetchOnboardingStatus }
  useOnboardingStore.mockImplementation((selector) => selector(state))
}

/**
 * Renders the full routing tree (ProtectedRoute → OnboardingGuard) using
 * MemoryRouter with the given initial path. Stub pages are used so we can
 * assert which route was rendered without importing the real page components.
 */
function renderAppRoutes(initialPath = '/flows') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        {/* Public route */}
        <Route path="/login" element={<div>LOGIN_PAGE</div>} />

        {/* ProtectedRoute: checks JWT in localStorage['smartx_auth_token'] */}
        <Route element={<ProtectedRoute />}>
          <Route path="/onboarding" element={<div>ONBOARDING_PAGE</div>} />
          <Route path="/onboarding/status" element={<div>ONBOARDING_STATUS_PAGE</div>} />

          {/* OnboardingGuard: checks onboarding status via store */}
          <Route element={<OnboardingGuard />}>
            <Route path="/flows" element={<div>WORKFLOW_LIST_PAGE</div>} />
            <Route path="/flows/new" element={<div>FLOW_BUILDER_PAGE</div>} />
            <Route path="/flows/:id" element={<div>FLOW_BUILDER_PAGE</div>} />
          </Route>
        </Route>

        {/* Root redirect */}
        <Route path="/" element={<Navigate to="/flows" replace />} />
      </Routes>
    </MemoryRouter>
  )
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks()
  localStorageMock.clear()
})

afterEach(() => {
  vi.clearAllMocks()
  localStorageMock.clear()
})

// ─── Integration Tests ────────────────────────────────────────────────────────

describe('Integration: Onboarding Routing', () => {

  // Requirement 1.4: unauthenticated user → /login
  describe('Unauthenticated user (no JWT)', () => {
    it('is redirected to /login when navigating to /flows', () => {
      // No token in localStorage — ProtectedRoute should redirect to /login
      renderAppRoutes('/flows')

      expect(screen.getByText('LOGIN_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('WORKFLOW_LIST_PAGE')).not.toBeInTheDocument()
    })

    it('is redirected to /login when navigating to /flows/new', () => {
      renderAppRoutes('/flows/new')

      expect(screen.getByText('LOGIN_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('FLOW_BUILDER_PAGE')).not.toBeInTheDocument()
    })

    it('is redirected to /login when navigating to /flows/:id', () => {
      renderAppRoutes('/flows/some-id')

      expect(screen.getByText('LOGIN_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('FLOW_BUILDER_PAGE')).not.toBeInTheDocument()
    })
  })

  // Requirement 1.1: authenticated + NOT_STARTED → /onboarding
  describe('Authenticated user with NOT_STARTED status', () => {
    beforeEach(() => {
      localStorageMock.setItem('smartx_auth_token', 'test-jwt-token')
      mockOnboardingStore({ onboardingStatus: 'NOT_STARTED', isLoading: false })
    })

    it('is redirected from /flows to /onboarding', () => {
      renderAppRoutes('/flows')

      expect(screen.getByText('ONBOARDING_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('WORKFLOW_LIST_PAGE')).not.toBeInTheDocument()
      expect(screen.queryByText('LOGIN_PAGE')).not.toBeInTheDocument()
    })

    it('is redirected from /flows/new to /onboarding', () => {
      renderAppRoutes('/flows/new')

      expect(screen.getByText('ONBOARDING_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('FLOW_BUILDER_PAGE')).not.toBeInTheDocument()
    })

    it('is redirected from /flows/:id to /onboarding', () => {
      renderAppRoutes('/flows/some-id')

      expect(screen.getByText('ONBOARDING_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('FLOW_BUILDER_PAGE')).not.toBeInTheDocument()
    })
  })

  // Requirement 1.2: authenticated + IN_PROGRESS → /onboarding/status
  describe('Authenticated user with IN_PROGRESS status', () => {
    beforeEach(() => {
      localStorageMock.setItem('smartx_auth_token', 'test-jwt-token')
      mockOnboardingStore({ onboardingStatus: 'IN_PROGRESS', isLoading: false })
    })

    it('is redirected from /flows to /onboarding/status', () => {
      renderAppRoutes('/flows')

      expect(screen.getByText('ONBOARDING_STATUS_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('WORKFLOW_LIST_PAGE')).not.toBeInTheDocument()
      expect(screen.queryByText('LOGIN_PAGE')).not.toBeInTheDocument()
    })

    it('is redirected from /flows/new to /onboarding/status', () => {
      renderAppRoutes('/flows/new')

      expect(screen.getByText('ONBOARDING_STATUS_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('FLOW_BUILDER_PAGE')).not.toBeInTheDocument()
    })

    it('is redirected from /flows/:id to /onboarding/status', () => {
      renderAppRoutes('/flows/some-id')

      expect(screen.getByText('ONBOARDING_STATUS_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('FLOW_BUILDER_PAGE')).not.toBeInTheDocument()
    })
  })

  // Requirement 1.3: authenticated + COMPLETED → access granted
  describe('Authenticated user with COMPLETED status', () => {
    beforeEach(() => {
      localStorageMock.setItem('smartx_auth_token', 'test-jwt-token')
      mockOnboardingStore({ onboardingStatus: 'COMPLETED', isLoading: false })
    })

    it('can access /flows', () => {
      renderAppRoutes('/flows')

      expect(screen.getByText('WORKFLOW_LIST_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('ONBOARDING_PAGE')).not.toBeInTheDocument()
      expect(screen.queryByText('ONBOARDING_STATUS_PAGE')).not.toBeInTheDocument()
      expect(screen.queryByText('LOGIN_PAGE')).not.toBeInTheDocument()
    })

    it('can access /flows/new', () => {
      renderAppRoutes('/flows/new')

      expect(screen.getByText('FLOW_BUILDER_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('ONBOARDING_PAGE')).not.toBeInTheDocument()
      expect(screen.queryByText('ONBOARDING_STATUS_PAGE')).not.toBeInTheDocument()
    })

    it('can access /flows/:id', () => {
      renderAppRoutes('/flows/some-id')

      expect(screen.getByText('FLOW_BUILDER_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('ONBOARDING_PAGE')).not.toBeInTheDocument()
      expect(screen.queryByText('ONBOARDING_STATUS_PAGE')).not.toBeInTheDocument()
    })
  })

  // Requirement 1.6: loading state blocks outlet
  describe('Loading state', () => {
    it('shows loading spinner and does not render outlet while fetching status', () => {
      localStorageMock.setItem('smartx_auth_token', 'test-jwt-token')
      mockOnboardingStore({ onboardingStatus: 'NOT_STARTED', isLoading: true })

      renderAppRoutes('/flows')

      expect(screen.getByRole('status')).toBeInTheDocument()
      expect(screen.queryByText('WORKFLOW_LIST_PAGE')).not.toBeInTheDocument()
      expect(screen.queryByText('ONBOARDING_PAGE')).not.toBeInTheDocument()
    })
  })

  // Requirement 1.7: API error → treat as NOT_STARTED → /onboarding
  describe('API error handling', () => {
    it('redirects to /onboarding when store resets status to NOT_STARTED on API error', () => {
      localStorageMock.setItem('smartx_auth_token', 'test-jwt-token')
      // The store resets to NOT_STARTED on API error (per store implementation)
      mockOnboardingStore({ onboardingStatus: 'NOT_STARTED', isLoading: false })

      renderAppRoutes('/flows')

      expect(screen.getByText('ONBOARDING_PAGE')).toBeInTheDocument()
      expect(screen.queryByText('WORKFLOW_LIST_PAGE')).not.toBeInTheDocument()
    })
  })

  // Verify fetchOnboardingStatus is called on mount (integration concern)
  describe('OnboardingGuard side effects', () => {
    it('calls fetchOnboardingStatus on mount when authenticated', () => {
      const fetchOnboardingStatus = vi.fn()
      localStorageMock.setItem('smartx_auth_token', 'test-jwt-token')
      mockOnboardingStore({ onboardingStatus: 'COMPLETED', isLoading: false, fetchOnboardingStatus })

      renderAppRoutes('/flows')

      expect(fetchOnboardingStatus).toHaveBeenCalledTimes(1)
    })

    it('does not call fetchOnboardingStatus when unauthenticated (ProtectedRoute blocks first)', () => {
      // No token — ProtectedRoute redirects before OnboardingGuard mounts
      const fetchOnboardingStatus = vi.fn()
      mockOnboardingStore({ onboardingStatus: 'NOT_STARTED', isLoading: false, fetchOnboardingStatus })

      renderAppRoutes('/flows')

      // OnboardingGuard never mounts, so fetchOnboardingStatus is never called
      expect(fetchOnboardingStatus).not.toHaveBeenCalled()
    })
  })
})
