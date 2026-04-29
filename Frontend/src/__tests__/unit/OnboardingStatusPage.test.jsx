// Feature: meta-onboarding-dashboard
// Unit tests for OnboardingStatusPage component (Task 7.2)
// Property test: Pipeline failure reason displayed (Task 7.3, Property 13)
// Validates: Requirements 7.1–7.9, 8.1, 10.4

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import * as fc from 'fast-check'

// ─── Mock localStorage ────────────────────────────────────────────────────────
// Must be stubbed before any module imports that touch localStorage.
const localStorageMock = (() => {
  let store = {}
  return {
    getItem: (key) => store[key] ?? null,
    setItem: (key, value) => { store[key] = String(value) },
    removeItem: (key) => { delete store[key] },
    clear: () => { store = {} },
  }
})()

vi.stubGlobal('localStorage', localStorageMock)

// ─── Mock react-router-dom ────────────────────────────────────────────────────
const mockNavigate = vi.fn()

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}))

// ─── Mock onboardingStore ─────────────────────────────────────────────────────
// OnboardingStatusPage calls useOnboardingStore() (without selector) to get the
// full state slice.

vi.mock('../../store/onboardingStore', () => {
  const mockStore = vi.fn()
  return { default: mockStore }
})

// Import after mocking
import useOnboardingStore from '../../store/onboardingStore'
import OnboardingStatusPage from '../../pages/OnboardingStatusPage'

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Configures the mocked store to return the given state slice.
 * OnboardingStatusPage calls useOnboardingStore() without a selector,
 * so the mock must return the full state object.
 */
function mockStoreState({
  onboardingStatus = 'INITIATED',
  error = null,
  isLoading = false,
  fetchOnboardingStatus = vi.fn(),
  resetError = vi.fn(),
} = {}) {
  useOnboardingStore.mockReturnValue({
    onboardingStatus,
    error,
    isLoading,
    fetchOnboardingStatus,
    resetError,
  })
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks()
  // Seed localStorage with a waba id so the component can read it
  localStorageMock.clear()
  localStorageMock.setItem('smartx_waba_id', 'test-waba-id')
  // Default store state: in-progress (INITIATED)
  mockStoreState()
})

afterEach(() => {
  vi.clearAllMocks()
  localStorageMock.clear()
})

// ─── Task 7.2: Unit Tests ─────────────────────────────────────────────────────

describe('OnboardingStatusPage — stage names (Requirement 7.1)', () => {
  it('renders "Token Exchange" stage name', () => {
    render(<OnboardingStatusPage />)
    expect(screen.getByText('Token Exchange')).toBeInTheDocument()
  })

  it('renders "Phone Registration" stage name', () => {
    render(<OnboardingStatusPage />)
    expect(screen.getByText('Phone Registration')).toBeInTheDocument()
  })

  it('renders "Webhook Subscription" stage name', () => {
    render(<OnboardingStatusPage />)
    expect(screen.getByText('Webhook Subscription')).toBeInTheDocument()
  })

  it('renders all three stage names together', () => {
    render(<OnboardingStatusPage />)
    expect(screen.getByText('Token Exchange')).toBeInTheDocument()
    expect(screen.getByText('Phone Registration')).toBeInTheDocument()
    expect(screen.getByText('Webhook Subscription')).toBeInTheDocument()
  })
})

describe('OnboardingStatusPage — in-progress stage icon (Requirement 7.2)', () => {
  it('shows spinner (role="status") for in-progress stage when status is INITIATED', () => {
    mockStoreState({ onboardingStatus: 'INITIATED' })
    render(<OnboardingStatusPage />)
    // INITIATED → stage 1 in-progress, stages 2–3 pending
    const spinners = screen.getAllByRole('status')
    expect(spinners.length).toBeGreaterThanOrEqual(1)
  })

  it('shows spinner for stage 2 when status is TOKEN_EXCHANGED', () => {
    mockStoreState({ onboardingStatus: 'TOKEN_EXCHANGED' })
    render(<OnboardingStatusPage />)
    // TOKEN_EXCHANGED → stage 1 completed, stage 2 in-progress, stage 3 pending
    const spinners = screen.getAllByRole('status')
    expect(spinners.length).toBeGreaterThanOrEqual(1)
  })

  it('shows spinner for stage 3 when status is PHONE_REGISTERED', () => {
    mockStoreState({ onboardingStatus: 'PHONE_REGISTERED' })
    render(<OnboardingStatusPage />)
    // PHONE_REGISTERED → stages 1–2 completed, stage 3 in-progress
    const spinners = screen.getAllByRole('status')
    expect(spinners.length).toBeGreaterThanOrEqual(1)
  })
})

describe('OnboardingStatusPage — completed stage icon (Requirement 7.3)', () => {
  it('shows green checkmark (aria-label="completed") for completed stage when status is COMPLETED', () => {
    mockStoreState({ onboardingStatus: 'COMPLETED' })
    render(<OnboardingStatusPage />)
    // All three stages completed
    const checkmarks = screen.getAllByLabelText('completed')
    expect(checkmarks.length).toBe(3)
  })

  it('shows checkmark for stage 1 when status is TOKEN_EXCHANGED', () => {
    mockStoreState({ onboardingStatus: 'TOKEN_EXCHANGED' })
    render(<OnboardingStatusPage />)
    // Stage 1 completed
    const checkmarks = screen.getAllByLabelText('completed')
    expect(checkmarks.length).toBeGreaterThanOrEqual(1)
  })

  it('shows checkmarks for stages 1 and 2 when status is PHONE_REGISTERED', () => {
    mockStoreState({ onboardingStatus: 'PHONE_REGISTERED' })
    render(<OnboardingStatusPage />)
    // Stages 1 and 2 completed
    const checkmarks = screen.getAllByLabelText('completed')
    expect(checkmarks.length).toBeGreaterThanOrEqual(2)
  })
})

describe('OnboardingStatusPage — failed stage icon (Requirement 7.4)', () => {
  it('shows red error icon (aria-label="failed") for TOKEN_EXCHANGE_FAILED', () => {
    mockStoreState({ onboardingStatus: 'TOKEN_EXCHANGE_FAILED', error: 'Token exchange failed' })
    render(<OnboardingStatusPage />)
    const errorIcons = screen.getAllByLabelText('failed')
    expect(errorIcons.length).toBeGreaterThanOrEqual(1)
  })

  it('shows red error icon for PHONE_REGISTRATION_FAILED', () => {
    mockStoreState({ onboardingStatus: 'PHONE_REGISTRATION_FAILED', error: 'Phone registration failed' })
    render(<OnboardingStatusPage />)
    const errorIcons = screen.getAllByLabelText('failed')
    expect(errorIcons.length).toBeGreaterThanOrEqual(1)
  })

  it('shows red error icon for WEBHOOK_SUBSCRIPTION_FAILED', () => {
    mockStoreState({ onboardingStatus: 'WEBHOOK_SUBSCRIPTION_FAILED', error: 'Webhook subscription failed' })
    render(<OnboardingStatusPage />)
    const errorIcons = screen.getAllByLabelText('failed')
    expect(errorIcons.length).toBeGreaterThanOrEqual(1)
  })
})

describe('OnboardingStatusPage — polling (Requirement 7.5)', () => {
  it('polls every 3 seconds using fake timers', () => {
    vi.useFakeTimers()
    const fetchOnboardingStatus = vi.fn()
    mockStoreState({ onboardingStatus: 'INITIATED', fetchOnboardingStatus })

    render(<OnboardingStatusPage />)

    // Initial call on mount
    const initialCallCount = fetchOnboardingStatus.mock.calls.length
    expect(initialCallCount).toBeGreaterThanOrEqual(1)

    // Advance 3 seconds — should trigger one more poll
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(fetchOnboardingStatus.mock.calls.length).toBeGreaterThan(initialCallCount)

    // Advance another 3 seconds — should trigger another poll
    const countAfterFirst = fetchOnboardingStatus.mock.calls.length
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(fetchOnboardingStatus.mock.calls.length).toBeGreaterThan(countAfterFirst)

    vi.useRealTimers()
  })

  it('calls fetchOnboardingStatus with the wabaId from localStorage', () => {
    vi.useFakeTimers()
    const fetchOnboardingStatus = vi.fn()
    mockStoreState({ onboardingStatus: 'INITIATED', fetchOnboardingStatus })

    render(<OnboardingStatusPage />)

    // The component reads smartx_waba_id from localStorage
    expect(fetchOnboardingStatus).toHaveBeenCalledWith('test-waba-id')

    vi.useRealTimers()
  })
})

describe('OnboardingStatusPage — stops polling on unmount (Requirement 7.9)', () => {
  it('stops polling when the component unmounts', () => {
    vi.useFakeTimers()
    const fetchOnboardingStatus = vi.fn()
    mockStoreState({ onboardingStatus: 'INITIATED', fetchOnboardingStatus })

    const { unmount } = render(<OnboardingStatusPage />)

    const callCountBeforeUnmount = fetchOnboardingStatus.mock.calls.length

    // Unmount the component — interval should be cleared
    unmount()

    // Advance time — no more calls should happen
    act(() => {
      vi.advanceTimersByTime(9000)
    })

    expect(fetchOnboardingStatus.mock.calls.length).toBe(callCountBeforeUnmount)

    vi.useRealTimers()
  })
})

describe('OnboardingStatusPage — navigates to /flows on COMPLETED (Requirements 7.6, 8.1)', () => {
  it('navigates to /flows when status is COMPLETED', () => {
    mockStoreState({ onboardingStatus: 'COMPLETED' })
    render(<OnboardingStatusPage />)
    expect(mockNavigate).toHaveBeenCalledWith('/flows')
  })
})

describe('OnboardingStatusPage — Retry button on failed state (Requirement 7.7)', () => {
  it('shows "Retry" button when status is TOKEN_EXCHANGE_FAILED', () => {
    mockStoreState({ onboardingStatus: 'TOKEN_EXCHANGE_FAILED', error: 'Token exchange failed' })
    render(<OnboardingStatusPage />)
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })

  it('shows "Retry" button when status is PHONE_REGISTRATION_FAILED', () => {
    mockStoreState({ onboardingStatus: 'PHONE_REGISTRATION_FAILED', error: 'Phone registration failed' })
    render(<OnboardingStatusPage />)
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })

  it('shows "Retry" button when status is WEBHOOK_SUBSCRIPTION_FAILED', () => {
    mockStoreState({ onboardingStatus: 'WEBHOOK_SUBSCRIPTION_FAILED', error: 'Webhook subscription failed' })
    render(<OnboardingStatusPage />)
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })

  it('does NOT show "Retry" button when status is INITIATED (in-progress)', () => {
    mockStoreState({ onboardingStatus: 'INITIATED' })
    render(<OnboardingStatusPage />)
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
  })

  it('does NOT show "Retry" button when status is COMPLETED', () => {
    mockStoreState({ onboardingStatus: 'COMPLETED' })
    render(<OnboardingStatusPage />)
    expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument()
  })
})

describe('OnboardingStatusPage — Retry action (Requirement 7.8)', () => {
  it('navigates to /onboarding when Retry is clicked', () => {
    const resetError = vi.fn()
    mockStoreState({ onboardingStatus: 'TOKEN_EXCHANGE_FAILED', error: 'Token exchange failed', resetError })
    render(<OnboardingStatusPage />)

    fireEvent.click(screen.getByRole('button', { name: /retry/i }))

    expect(mockNavigate).toHaveBeenCalledWith('/onboarding')
  })

  it('calls resetError when Retry is clicked', () => {
    const resetError = vi.fn()
    mockStoreState({ onboardingStatus: 'TOKEN_EXCHANGE_FAILED', error: 'Token exchange failed', resetError })
    render(<OnboardingStatusPage />)

    fireEvent.click(screen.getByRole('button', { name: /retry/i }))

    expect(resetError).toHaveBeenCalled()
  })

  it('calls resetError before navigating on Retry', () => {
    const callOrder = []
    const resetError = vi.fn(() => callOrder.push('resetError'))
    mockNavigate.mockImplementation(() => callOrder.push('navigate'))

    mockStoreState({ onboardingStatus: 'TOKEN_EXCHANGE_FAILED', error: 'Token exchange failed', resetError })
    render(<OnboardingStatusPage />)

    fireEvent.click(screen.getByRole('button', { name: /retry/i }))

    expect(callOrder).toEqual(['resetError', 'navigate'])
  })
})

// ─── Task 7.3: Property Test — Property 13 ───────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 13: Pipeline failure reason displayed
// Validates: Requirements 10.4

describe('OnboardingStatusPage — Property 13: Pipeline stage failure reason is displayed', () => {
  /**
   * For any non-empty errorDetail string returned by the API for a failed stage,
   * the OnboardingStatusPage SHALL display that exact string alongside the
   * corresponding failed stage indicator.
   *
   * Validates: Requirements 10.4
   */
  it('displays any non-empty failure reason string for TOKEN_EXCHANGE_FAILED', () => {
    // Feature: meta-onboarding-dashboard, Property 13: Pipeline failure reason displayed
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        (errorDetail) => {
          mockStoreState({
            onboardingStatus: 'TOKEN_EXCHANGE_FAILED',
            error: errorDetail,
          })

          const { unmount } = render(<OnboardingStatusPage />)

          // The failure reason is rendered in a role="alert" span alongside the failed stage
          const alerts = screen.getAllByRole('alert')
          const alertTexts = alerts.map((el) => el.textContent)
          const found = alertTexts.some((text) => text.includes(errorDetail))
          expect(found).toBe(true)

          unmount()
        }
      ),
      { numRuns: 100 }
    )
  })

  it('displays any non-empty failure reason string for PHONE_REGISTRATION_FAILED', () => {
    // Feature: meta-onboarding-dashboard, Property 13: Pipeline failure reason displayed
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        (errorDetail) => {
          mockStoreState({
            onboardingStatus: 'PHONE_REGISTRATION_FAILED',
            error: errorDetail,
          })

          const { unmount } = render(<OnboardingStatusPage />)

          const alerts = screen.getAllByRole('alert')
          const alertTexts = alerts.map((el) => el.textContent)
          const found = alertTexts.some((text) => text.includes(errorDetail))
          expect(found).toBe(true)

          unmount()
        }
      ),
      { numRuns: 100 }
    )
  })

  it('displays any non-empty failure reason string for WEBHOOK_SUBSCRIPTION_FAILED', () => {
    // Feature: meta-onboarding-dashboard, Property 13: Pipeline failure reason displayed
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        (errorDetail) => {
          mockStoreState({
            onboardingStatus: 'WEBHOOK_SUBSCRIPTION_FAILED',
            error: errorDetail,
          })

          const { unmount } = render(<OnboardingStatusPage />)

          const alerts = screen.getAllByRole('alert')
          const alertTexts = alerts.map((el) => el.textContent)
          const found = alertTexts.some((text) => text.includes(errorDetail))
          expect(found).toBe(true)

          unmount()
        }
      ),
      { numRuns: 100 }
    )
  })

  it('failure reason text is not truncated or transformed (exact string match)', () => {
    // Feature: meta-onboarding-dashboard, Property 13: Pipeline failure reason displayed
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        fc.constantFrom(
          'TOKEN_EXCHANGE_FAILED',
          'PHONE_REGISTRATION_FAILED',
          'WEBHOOK_SUBSCRIPTION_FAILED'
        ),
        (errorDetail, failedStatus) => {
          mockStoreState({
            onboardingStatus: failedStatus,
            error: errorDetail,
          })

          const { unmount } = render(<OnboardingStatusPage />)

          // The exact errorDetail string must appear somewhere in the rendered output
          const alerts = screen.getAllByRole('alert')
          const allText = alerts.map((el) => el.textContent).join(' ')
          expect(allText).toContain(errorDetail)

          unmount()
        }
      ),
      { numRuns: 100 }
    )
  })
})
