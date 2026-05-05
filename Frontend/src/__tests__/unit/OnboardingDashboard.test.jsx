// Feature: meta-onboarding-dashboard
// Unit tests for OnboardingDashboard component (Task 6.2)
// Property test: Error messages displayed in banner (Task 6.3, Property 12)
// Validates: Requirements 2.1–2.6, 9.4, 10.1, 10.6

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import * as fc from 'fast-check'

// ─── Mock onboardingStore ─────────────────────────────────────────────────────
// OnboardingDashboard calls useOnboardingStore() (without selector) to get the
// full state slice, and also calls useOnboardingStore.getState().storeMetaResponse
// directly from the message event handler.

vi.mock('../../store/onboardingStore', () => {
  const mockStore = vi.fn()
  // Attach getState so the component's direct call doesn't throw
  mockStore.getState = vi.fn(() => ({
    storeMetaResponse: vi.fn(),
  }))
  return { default: mockStore }
})

// Import after mocking
import useOnboardingStore from '../../store/onboardingStore'
import OnboardingDashboard from '../../pages/OnboardingDashboard'

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Configures the mocked store to return the given state slice.
 * OnboardingDashboard calls useOnboardingStore() without a selector,
 * so the mock must return the full state object.
 */
function mockStoreState({
  isLoading = false,
  error = null,
  startSignup = vi.fn(),
  submitOnboardingPayload = vi.fn(),
} = {}) {
  useOnboardingStore.mockReturnValue({
    isLoading,
    error,
    startSignup,
    submitOnboardingPayload,
  })
  // Keep getState in sync so the message handler works
  useOnboardingStore.getState.mockReturnValue({
    storeMetaResponse: vi.fn(),
  })
}

/**
 * Stubs window.FB so the component can call FB.login without throwing.
 * Returns the stub so tests can inspect calls.
 */
function stubWindowFB() {
  const fbLoginStub = vi.fn()
  const fbInitStub = vi.fn()
  vi.stubGlobal('FB', { login: fbLoginStub, init: fbInitStub })
  return { fbLoginStub, fbInitStub }
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks()
  // Default: env vars are present so the component doesn't show config error
  vi.stubEnv('VITE_META_APP_ID', 'test-app-id')
  vi.stubEnv('VITE_META_CONFIG_ID', 'test-config-id')
  // Default store state: idle, no error
  mockStoreState()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  // Remove any injected SDK script to keep DOM clean between tests
  const script = document.getElementById('facebook-jssdk')
  if (script) script.remove()
})

// ─── Task 6.2: Unit Tests ─────────────────────────────────────────────────────

describe('OnboardingDashboard — page title (Requirement 2.1)', () => {
  it('renders the title "Connect WhatsApp Business"', () => {
    render(<OnboardingDashboard />)
    expect(screen.getByText('Connect WhatsApp Business')).toBeInTheDocument()
  })
})

describe('OnboardingDashboard — Connect button (Requirement 2.3)', () => {
  it('renders the "Connect with Meta" button', () => {
    render(<OnboardingDashboard />)
    expect(screen.getByRole('button', { name: /connect with meta/i })).toBeInTheDocument()
  })

  it('button has aria-label "Connect with Meta"', () => {
    render(<OnboardingDashboard />)
    expect(screen.getByLabelText('Connect with Meta')).toBeInTheDocument()
  })
})

describe('OnboardingDashboard — SDK loading state (Requirement 2.5)', () => {
  it('button is disabled while SDK is loading', () => {
    // The component sets sdkLoading=true when it injects the script tag.
    // We can observe this by rendering before the script's onload fires.
    // Since jsdom doesn't execute external scripts, the onload never fires,
    // so sdkLoading stays true after the script is injected.
    render(<OnboardingDashboard />)

    const button = screen.getByRole('button', { name: /connect with meta/i })
    // The script was injected (sdkLoading=true) so the button should be disabled
    expect(button).toBeDisabled()
  })

  it('shows "Loading SDK…" text while SDK is loading', () => {
    render(<OnboardingDashboard />)
    expect(screen.getByText(/loading sdk/i)).toBeInTheDocument()
  })
})

describe('OnboardingDashboard — error banner (Requirement 10.6)', () => {
  it('shows error banner when store has a non-null error', () => {
    mockStoreState({ error: 'Something went wrong. Please try again.' })

    render(<OnboardingDashboard />)

    const banner = screen.getByRole('alert')
    expect(banner).toBeInTheDocument()
    expect(banner).toHaveTextContent('Something went wrong. Please try again.')
  })

  it('does not show error banner when store error is null', () => {
    mockStoreState({ error: null })

    render(<OnboardingDashboard />)

    // No store error banner — there may be no alert at all (env vars are set)
    // The config error banner also uses role="alert", so we check text content
    expect(screen.queryByText('Something went wrong. Please try again.')).not.toBeInTheDocument()
  })
})

describe('OnboardingDashboard — cancellation message (Requirement 10.1)', () => {
  it('shows cancellation message after popup is closed without completing', () => {
    // Stub window.FB so FB.login can be called; invoke callback without authResponse.code
    const { fbLoginStub } = stubWindowFB()
    fbLoginStub.mockImplementation((callback) => {
      // Simulate user closing the popup without completing signup
      callback({ authResponse: null })
    })

    // SDK is already "loaded" — we need sdkLoading=false so the button is enabled.
    // We achieve this by pre-injecting a script element so the component skips injection.
    const existingScript = document.createElement('script')
    existingScript.id = 'facebook-jssdk'
    document.body.appendChild(existingScript)

    render(<OnboardingDashboard />)

    const button = screen.getByRole('button', { name: /connect with meta/i })
    fireEvent.click(button)

    expect(
      screen.getByText(/signup was cancelled/i)
    ).toBeInTheDocument()
  })
})

describe('OnboardingDashboard — config error (Requirement 9.4)', () => {
  it('shows config error message when env vars are missing', () => {
    vi.stubEnv('VITE_META_APP_ID', '')
    vi.stubEnv('VITE_META_CONFIG_ID', '')

    render(<OnboardingDashboard />)

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText(/configuration error/i)).toBeInTheDocument()
  })

  it('disables the button when env vars are missing', () => {
    vi.stubEnv('VITE_META_APP_ID', '')
    vi.stubEnv('VITE_META_CONFIG_ID', '')

    render(<OnboardingDashboard />)

    const button = screen.getByRole('button', { name: /connect with meta/i })
    expect(button).toBeDisabled()
  })

  it('shows VITE_META_APP_ID in config error when only app ID is missing', () => {
    vi.stubEnv('VITE_META_APP_ID', '')
    vi.stubEnv('VITE_META_CONFIG_ID', 'test-config-id')

    render(<OnboardingDashboard />)

    expect(screen.getByText(/VITE_META_APP_ID/)).toBeInTheDocument()
  })

  it('shows VITE_META_CONFIG_ID in config error when only config ID is missing', () => {
    vi.stubEnv('VITE_META_APP_ID', 'test-app-id')
    vi.stubEnv('VITE_META_CONFIG_ID', '')

    render(<OnboardingDashboard />)

    expect(screen.getByText(/VITE_META_CONFIG_ID/)).toBeInTheDocument()
  })
})

// ─── Task 6.3: Property Test — Property 12 ───────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 12: Error messages displayed in banner
// Validates: Requirements 10.6

describe('OnboardingDashboard — Property 12: Error messages are displayed in the error banner', () => {
  /**
   * For any non-empty error string in the Onboarding_Store, the OnboardingDashboard
   * SHALL render an element containing that exact string in a visually distinct error banner.
   *
   * Validates: Requirements 10.6
   */
  it('renders any non-empty error string from the store in the error banner', () => {
    // Feature: meta-onboarding-dashboard, Property 12: Error messages displayed in banner
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        (errorMessage) => {
          mockStoreState({ error: errorMessage })

          const { unmount } = render(<OnboardingDashboard />)

          // There may be multiple role="alert" elements (e.g. store error + config error).
          // Assert that at least one banner contains the exact error message.
          const banners = screen.getAllByRole('alert')
          expect(banners.length).toBeGreaterThanOrEqual(1)
          const found = banners.some((b) => b.textContent.includes(errorMessage))
          expect(found).toBe(true)

          unmount()
        }
      ),
      { numRuns: 100 }
    )
  })

  it('error banner contains the exact error string (no truncation or transformation)', () => {
    // Feature: meta-onboarding-dashboard, Property 12: Error messages displayed in banner
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        (errorMessage) => {
          mockStoreState({ error: errorMessage })

          const { unmount } = render(<OnboardingDashboard />)

          // Find all alert banners and check at least one contains the exact error string
          const banners = screen.getAllByRole('alert')
          const allText = banners.map((b) => b.textContent).join(' ')
          expect(allText).toContain(errorMessage)

          unmount()
        }
      ),
      { numRuns: 100 }
    )
  })
})
