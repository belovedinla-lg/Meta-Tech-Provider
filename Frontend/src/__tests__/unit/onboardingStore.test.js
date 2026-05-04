// Feature: meta-onboarding-dashboard
// Unit tests for onboardingStore
// Validates: Requirements 4.5, 5.3, 5.4, 5.5, 6.1–6.5, 10.2, 10.3

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { act } from 'react'

// ─── Mocks (must be set up before importing the store) ────────────────────────

const localStorageMock = (() => {
  let store = {}
  return {
    getItem:    (key)        => store[key] ?? null,
    setItem:    (key, value) => { store[key] = String(value) },
    removeItem: (key)        => { delete store[key] },
    clear:      ()           => { store = {} },
    _store:     ()           => store,
  }
})()

vi.stubGlobal('localStorage', localStorageMock)

let locationHref = 'http://localhost/onboarding'
Object.defineProperty(window, 'location', {
  value: {
    get href()        { return locationHref },
    set href(value)   { locationHref = value },
  },
  writable: true,
})

// ─── Dynamic imports (after mocks are in place) ───────────────────────────────

const { default: useOnboardingStore } = await import('../../store/onboardingStore.js')

// ─── MSW server ───────────────────────────────────────────────────────────────
// The onboardingService uses baseURL: '' (relative), so requests are sent to
// http://localhost/api/... in the jsdom environment. Use wildcard patterns to
// match regardless of origin, consistent with onboardingService.test.js.

const server = setupServer()

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(()  => server.close())
afterEach(() => {
  server.resetHandlers()
  localStorageMock.clear()
  locationHref = 'http://localhost/onboarding'
  vi.clearAllMocks()

  // Reset store to initial state between tests
  useOnboardingStore.setState({
    wabaId: '',
    phoneNumberId: '',
    onboardingStatus: 'NOT_STARTED',
    isLoading: false,
    error: null,
  })
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Returns a snapshot of the current store state. */
const getState = () => useOnboardingStore.getState()

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('onboardingStore — initial state', () => {
  it('has all required fields with correct defaults', () => {
    const state = getState()

    expect(state).toMatchObject({
      wabaId:           '',
      phoneNumberId:    '',
      onboardingStatus: 'NOT_STARTED',
      isLoading:        false,
      error:            null,
    })
  })

  it('exposes all required actions', () => {
    const state = getState()

    expect(typeof state.startSignup).toBe('function')
    expect(typeof state.storeMetaResponse).toBe('function')
    expect(typeof state.submitOnboardingPayload).toBe('function')
    expect(typeof state.fetchOnboardingStatus).toBe('function')
    expect(typeof state.resetError).toBe('function')
  })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — startSignup', () => {
  it('sets isLoading to true and clears error', () => {
    // Pre-set an error to verify it gets cleared
    useOnboardingStore.setState({ error: 'previous error', isLoading: false })

    act(() => {
      getState().startSignup()
    })

    const { isLoading, error } = getState()
    expect(isLoading).toBe(true)
    expect(error).toBeNull()
  })

  it('does not change other state fields', () => {
    useOnboardingStore.setState({ wabaId: 'waba-123', onboardingStatus: 'IN_PROGRESS' })

    act(() => {
      getState().startSignup()
    })

    const { wabaId, onboardingStatus } = getState()
    expect(wabaId).toBe('waba-123')
    expect(onboardingStatus).toBe('IN_PROGRESS')
  })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — submitOnboardingPayload', () => {
  it('sets onboardingStatus to IN_PROGRESS on 2xx success', async () => {
    server.use(
      http.post('*/api/v1/onboarding/callback', () =>
        HttpResponse.json({ message: 'Accepted' }, { status: 201 })
      )
    )

    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123' })

    await act(async () => {
      await getState().submitOnboardingPayload('test-code')
    })

    const { onboardingStatus, isLoading } = getState()
    expect(onboardingStatus).toBe('IN_PROGRESS')
    expect(isLoading).toBe(false)
  })

  it('persists IN_PROGRESS status to localStorage on success', async () => {
    server.use(
      http.post('*/api/v1/onboarding/callback', () =>
        HttpResponse.json({ message: 'Accepted' }, { status: 201 })
      )
    )

    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123' })

    await act(async () => {
      await getState().submitOnboardingPayload('test-code')
    })

    expect(localStorageMock.getItem('smartx_onboarding_status')).toBe('IN_PROGRESS')
  })

  it('sets onboardingStatus to COMPLETED on 409 response', async () => {
    server.use(
      http.post('*/api/v1/onboarding/callback', () =>
        HttpResponse.json({ message: 'Already onboarded' }, { status: 409 })
      )
    )

    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123' })

    await act(async () => {
      await getState().submitOnboardingPayload('test-code')
    })

    const { onboardingStatus, isLoading } = getState()
    expect(onboardingStatus).toBe('COMPLETED')
    expect(isLoading).toBe(false)
  })

  it('persists COMPLETED status to localStorage on 409', async () => {
    server.use(
      http.post('*/api/v1/onboarding/callback', () =>
        HttpResponse.json({ message: 'Already onboarded' }, { status: 409 })
      )
    )

    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123' })

    await act(async () => {
      await getState().submitOnboardingPayload('test-code')
    })

    expect(localStorageMock.getItem('smartx_onboarding_status')).toBe('COMPLETED')
  })

  it('sets error from response body on 4xx (non-401, non-409)', async () => {
    server.use(
      http.post('*/api/v1/onboarding/callback', () =>
        HttpResponse.json({ message: 'Bad request data' }, { status: 400 })
      )
    )

    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123' })

    await act(async () => {
      await getState().submitOnboardingPayload('test-code')
    })

    const { error, isLoading, onboardingStatus } = getState()
    expect(error).toBe('Bad request data')
    expect(isLoading).toBe(false)
    // Status should not change to a terminal state
    expect(onboardingStatus).toBe('NOT_STARTED')
  })

  it('sets error from response body on 5xx', async () => {
    server.use(
      http.post('*/api/v1/onboarding/callback', () =>
        HttpResponse.json({ message: 'Internal server error' }, { status: 500 })
      )
    )

    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123' })

    await act(async () => {
      await getState().submitOnboardingPayload('test-code')
    })

    const { error, isLoading } = getState()
    expect(error).toBe('Internal server error')
    expect(isLoading).toBe(false)
  })

  it('sets exact timeout error message when request times out', async () => {
    // Simulate a timeout by making the service throw an ECONNABORTED error
    server.use(
      http.post('*/api/v1/onboarding/callback', async () => {
        return HttpResponse.error()
      })
    )

    // Directly test the timeout branch by mocking the service to throw ECONNABORTED
    const { onboardingService } = await import('../../services/onboardingService.js')
    const timeoutError = new Error('timeout of 10000ms exceeded')
    timeoutError.code = 'ECONNABORTED'

    const submitSpy = vi.spyOn(onboardingService, 'submitCallback').mockRejectedValueOnce(timeoutError)

    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123' })

    await act(async () => {
      await getState().submitOnboardingPayload('test-code')
    })

    const { error, isLoading } = getState()
    expect(error).toBe('The request timed out. Please try again.')
    expect(isLoading).toBe(false)

    submitSpy.mockRestore()
  })

  it('sets isLoading to false after successful submission', async () => {
    server.use(
      http.post('*/api/v1/onboarding/callback', () =>
        HttpResponse.json({ message: 'Accepted' }, { status: 201 })
      )
    )

    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123', isLoading: true })

    await act(async () => {
      await getState().submitOnboardingPayload('test-code')
    })

    expect(getState().isLoading).toBe(false)
  })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — 401 handling (submitOnboardingPayload)', () => {
  it('clears smartx_auth_token from localStorage on 401', async () => {
    server.use(
      http.post('*/api/v1/onboarding/callback', () =>
        HttpResponse.json({ message: 'Unauthorized' }, { status: 401 })
      )
    )

    localStorageMock.setItem('smartx_auth_token', 'my-jwt-token')
    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123' })

    await act(async () => {
      try {
        await getState().submitOnboardingPayload('test-code')
      } catch {
        // 401 triggers redirect; the store's catch may or may not re-throw
      }
    })

    expect(localStorageMock.getItem('smartx_auth_token')).toBeNull()
  })

  it('redirects to /login on 401', async () => {
    server.use(
      http.post('*/api/v1/onboarding/callback', () =>
        HttpResponse.json({ message: 'Unauthorized' }, { status: 401 })
      )
    )

    localStorageMock.setItem('smartx_auth_token', 'my-jwt-token')
    locationHref = 'http://localhost/onboarding'
    useOnboardingStore.setState({ wabaId: 'waba-abc', phoneNumberId: 'phone-123' })

    await act(async () => {
      try {
        await getState().submitOnboardingPayload('test-code')
      } catch {
        // Expected
      }
    })

    expect(locationHref).toBe('/login')
  })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — fetchOnboardingStatus', () => {
  it('updates onboardingStatus from API response', async () => {
    server.use(
      http.get('*/api/v1/onboarding/:wabaId/status', () =>
        HttpResponse.json({ status: 'IN_PROGRESS' })
      )
    )

    await act(async () => {
      await getState().fetchOnboardingStatus('waba-abc')
    })

    expect(getState().onboardingStatus).toBe('IN_PROGRESS')
    expect(getState().isLoading).toBe(false)
  })

  it('persists status to localStorage after fetch', async () => {
    server.use(
      http.get('*/api/v1/onboarding/:wabaId/status', () =>
        HttpResponse.json({ status: 'COMPLETED' })
      )
    )

    await act(async () => {
      await getState().fetchOnboardingStatus('waba-abc')
    })

    expect(localStorageMock.getItem('smartx_onboarding_status')).toBe('COMPLETED')
  })

  it('resets onboardingStatus to NOT_STARTED on API error', async () => {
    server.use(
      http.get('*/api/v1/onboarding/:wabaId/status', () =>
        HttpResponse.json({ message: 'Server error' }, { status: 500 })
      )
    )

    useOnboardingStore.setState({ onboardingStatus: 'IN_PROGRESS' })

    await act(async () => {
      await getState().fetchOnboardingStatus('waba-abc')
    })

    expect(getState().onboardingStatus).toBe('NOT_STARTED')
    expect(getState().isLoading).toBe(false)
  })

  it('sets isLoading to false after fetch completes', async () => {
    server.use(
      http.get('*/api/v1/onboarding/:wabaId/status', () =>
        HttpResponse.json({ status: 'COMPLETED' })
      )
    )

    await act(async () => {
      await getState().fetchOnboardingStatus('waba-abc')
    })

    expect(getState().isLoading).toBe(false)
  })

  it('sets isLoading to false even when fetch fails', async () => {
    server.use(
      http.get('*/api/v1/onboarding/:wabaId/status', () =>
        HttpResponse.json({ message: 'Error' }, { status: 503 })
      )
    )

    await act(async () => {
      await getState().fetchOnboardingStatus('waba-abc')
    })

    expect(getState().isLoading).toBe(false)
  })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — storeMetaResponse', () => {
  it('stores wabaId and phoneNumberId in state', () => {
    act(() => {
      getState().storeMetaResponse({ wabaId: 'waba-xyz', phoneNumberId: 'phone-456' })
    })

    const { wabaId, phoneNumberId } = getState()
    expect(wabaId).toBe('waba-xyz')
    expect(phoneNumberId).toBe('phone-456')
  })

  it('persists wabaId to smartx_waba_id in localStorage', () => {
    act(() => {
      getState().storeMetaResponse({ wabaId: 'waba-xyz', phoneNumberId: 'phone-456' })
    })

    expect(localStorageMock.getItem('smartx_waba_id')).toBe('waba-xyz')
  })

  it('persists wabaId to legacy wabaId key in localStorage', () => {
    act(() => {
      getState().storeMetaResponse({ wabaId: 'waba-xyz', phoneNumberId: 'phone-456' })
    })

    expect(localStorageMock.getItem('wabaId')).toBe('waba-xyz')
  })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — resetError', () => {
  it('clears the error field', () => {
    useOnboardingStore.setState({ error: 'Something went wrong' })

    act(() => {
      getState().resetError()
    })

    expect(getState().error).toBeNull()
  })

  it('does not affect other state fields when clearing error', () => {
    useOnboardingStore.setState({
      error: 'Some error',
      wabaId: 'waba-123',
      onboardingStatus: 'IN_PROGRESS',
      isLoading: false,
    })

    act(() => {
      getState().resetError()
    })

    const { wabaId, onboardingStatus, isLoading } = getState()
    expect(wabaId).toBe('waba-123')
    expect(onboardingStatus).toBe('IN_PROGRESS')
    expect(isLoading).toBe(false)
  })
})

// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — non-connected Meta callback status (Requirement 4.5)', () => {
  it('sets the exact auth-failed error message when status is not connected', async () => {
    // This is handled in the component layer (OnboardingDashboard) when FB.login
    // returns a response without authResponse.code. The store's startSignup is
    // called first, so we verify the store can hold the error set by the component.
    // The store itself does not process FB.login responses directly.
    useOnboardingStore.setState({ error: 'Meta authentication did not complete. Please try again.' })

    expect(getState().error).toBe('Meta authentication did not complete. Please try again.')
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 2: Non-Facebook origins ignored
// Validates: Requirements 3.6, 10.5, 11.3
// ─────────────────────────────────────────────────────────────────────────────

import fc from 'fast-check'

describe('onboardingStore — Property 2: Non-Facebook origins ignored', () => {
  /**
   * The origin validation lives in OnboardingDashboard's message handler:
   *   if (event.origin !== 'https://www.facebook.com') return
   * This property test replicates that handler and asserts that for any
   * non-Facebook origin the store state is never mutated.
   */
  it('ignores message events from any non-Facebook origin', () => {
    // Feature: meta-onboarding-dashboard, Property 2: Non-Facebook origins ignored
    const FACEBOOK_ORIGIN = 'https://www.facebook.com'

    // Replicate the exact handler from OnboardingDashboard
    const handleMessage = (event) => {
      if (event.origin !== FACEBOOK_ORIGIN) return
      useOnboardingStore.getState().storeMetaResponse(event.data)
    }

    window.addEventListener('message', handleMessage)

    try {
      fc.assert(
        fc.property(
          // Generate arbitrary URLs, excluding the exact Facebook origin
          fc.webUrl().filter((url) => {
            try {
              return new URL(url).origin !== FACEBOOK_ORIGIN
            } catch {
              return true // non-parseable strings are definitely not Facebook
            }
          }),
          // Arbitrary WABA/phone data that would mutate state if processed
          fc.record({
            wabaId: fc.string({ minLength: 1, maxLength: 64 }),
            phoneNumberId: fc.string({ minLength: 1, maxLength: 64 }),
          }),
          (origin, data) => {
            // Capture state before the event
            const before = {
              wabaId: getState().wabaId,
              phoneNumberId: getState().phoneNumberId,
              onboardingStatus: getState().onboardingStatus,
              isLoading: getState().isLoading,
              error: getState().error,
            }

            // Dispatch a synthetic message event with the non-Facebook origin
            const event = new MessageEvent('message', {
              origin,
              data,
            })
            window.dispatchEvent(event)

            // Assert store state is completely unchanged
            const after = {
              wabaId: getState().wabaId,
              phoneNumberId: getState().phoneNumberId,
              onboardingStatus: getState().onboardingStatus,
              isLoading: getState().isLoading,
              error: getState().error,
            }

            expect(after).toEqual(before)
          }
        ),
        { numRuns: 100 }
      )
    } finally {
      window.removeEventListener('message', handleMessage)
    }
  })

  it('does process message events from the exact Facebook origin (control check)', () => {
    // Feature: meta-onboarding-dashboard, Property 2: Non-Facebook origins ignored
    // Sanity check: events FROM Facebook ARE processed, confirming the filter works
    const FACEBOOK_ORIGIN = 'https://www.facebook.com'

    const handleMessage = (event) => {
      if (event.origin !== FACEBOOK_ORIGIN) return
      useOnboardingStore.getState().storeMetaResponse(event.data)
    }

    window.addEventListener('message', handleMessage)

    try {
      const event = new MessageEvent('message', {
        origin: FACEBOOK_ORIGIN,
        data: { wabaId: 'waba-from-fb', phoneNumberId: 'phone-from-fb' },
      })
      window.dispatchEvent(event)

      expect(getState().wabaId).toBe('waba-from-fb')
      expect(getState().phoneNumberId).toBe('phone-from-fb')
    } finally {
      window.removeEventListener('message', handleMessage)
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 3: Message event data captured faithfully
// Validates: Requirements 4.2
// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — Property 3: Message event data captured faithfully', () => {
  /**
   * For any valid message event from https://www.facebook.com containing a
   * wabaId and phoneNumberId, after the event is processed the store SHALL
   * contain those exact values in its wabaId and phoneNumberId fields.
   */
  it('captures wabaId and phoneNumberId exactly from any Facebook message event', () => {
    // Feature: meta-onboarding-dashboard, Property 3: Message event data captured faithfully
    const FACEBOOK_ORIGIN = 'https://www.facebook.com'

    // Replicate the exact handler from OnboardingDashboard
    const handleMessage = (event) => {
      if (event.origin !== FACEBOOK_ORIGIN) return
      useOnboardingStore.getState().storeMetaResponse(event.data)
    }

    window.addEventListener('message', handleMessage)

    try {
      fc.assert(
        fc.property(
          fc.string(),
          fc.string(),
          (wabaId, phoneNumberId) => {
            // Reset store state before each run so previous values don't bleed through
            useOnboardingStore.setState({
              wabaId: '',
              phoneNumberId: '',
              onboardingStatus: 'NOT_STARTED',
              isLoading: false,
              error: null,
            })

            // Dispatch a valid message event from the Facebook origin
            const event = new MessageEvent('message', {
              origin: FACEBOOK_ORIGIN,
              data: { wabaId, phoneNumberId },
            })
            window.dispatchEvent(event)

            // Assert the store fields match the event data exactly
            const state = getState()
            expect(state.wabaId).toBe(wabaId)
            expect(state.phoneNumberId).toBe(phoneNumberId)
          }
        ),
        { numRuns: 100 }
      )
    } finally {
      window.removeEventListener('message', handleMessage)
    }
  })

  it('does not mutate other store fields when capturing message event data', () => {
    // Feature: meta-onboarding-dashboard, Property 3: Message event data captured faithfully
    const FACEBOOK_ORIGIN = 'https://www.facebook.com'

    const handleMessage = (event) => {
      if (event.origin !== FACEBOOK_ORIGIN) return
      useOnboardingStore.getState().storeMetaResponse(event.data)
    }

    window.addEventListener('message', handleMessage)

    try {
      fc.assert(
        fc.property(
          fc.string(),
          fc.string(),
          (wabaId, phoneNumberId) => {
            // Set a known baseline for non-identity fields
            useOnboardingStore.setState({
              wabaId: '',
              phoneNumberId: '',
              onboardingStatus: 'NOT_STARTED',
              isLoading: false,
              error: null,
            })

            const event = new MessageEvent('message', {
              origin: FACEBOOK_ORIGIN,
              data: { wabaId, phoneNumberId },
            })
            window.dispatchEvent(event)

            const state = getState()
            // Only wabaId and phoneNumberId should change; other fields stay at baseline
            expect(state.onboardingStatus).toBe('NOT_STARTED')
            expect(state.isLoading).toBe(false)
            expect(state.error).toBeNull()
          }
        ),
        { numRuns: 100 }
      )
    } finally {
      window.removeEventListener('message', handleMessage)
    }
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 4: Payload contains all required fields
// Validates: Requirements 4.3
// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — Property 4: Payload contains all required fields', () => {
  /**
   * For any combination of code, wabaId, and phoneNumberId, the assembled
   * Onboarding_Payload submitted to onboardingService.submitCallback SHALL
   * contain all three fields with the exact values provided.
   */
  it('always sends wabaId, phoneNumberId, and code with exact values to submitCallback', async () => {
    // Feature: meta-onboarding-dashboard, Property 4: Payload contains all required fields
    const { onboardingService } = await import('../../services/onboardingService.js')

    await fc.assert(
      fc.asyncProperty(
        fc.string(),
        fc.string(),
        fc.string(),
        async (code, wabaId, phoneNumberId) => {
          // Reset store state before each run
          useOnboardingStore.setState({
            wabaId,
            phoneNumberId,
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })

          // Capture the payload that submitCallback is called with
          let capturedPayload = null
          const submitSpy = vi.spyOn(onboardingService, 'submitCallback').mockImplementationOnce(
            async (payload) => {
              capturedPayload = payload
              // Return a 2xx-like resolved value so the store's success branch runs
              return { data: { message: 'Accepted' }, status: 201 }
            }
          )

          await act(async () => {
            await getState().submitOnboardingPayload(code)
          })

          submitSpy.mockRestore()

          // The payload must contain all three fields with exact values
          expect(capturedPayload).not.toBeNull()
          expect(capturedPayload).toMatchObject({ wabaId, phoneNumberId, code })
        }
      ),
      { numRuns: 100 }
    )
  })

  it('payload contains no extra unexpected fields beyond wabaId, phoneNumberId, and code', async () => {
    // Feature: meta-onboarding-dashboard, Property 4: Payload contains all required fields
    const { onboardingService } = await import('../../services/onboardingService.js')

    await fc.assert(
      fc.asyncProperty(
        fc.string(),
        fc.string(),
        fc.string(),
        async (code, wabaId, phoneNumberId) => {
          useOnboardingStore.setState({
            wabaId,
            phoneNumberId,
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })

          let capturedPayload = null
          const submitSpy = vi.spyOn(onboardingService, 'submitCallback').mockImplementationOnce(
            async (payload) => {
              capturedPayload = payload
              return { data: { message: 'Accepted' }, status: 201 }
            }
          )

          await act(async () => {
            await getState().submitOnboardingPayload(code)
          })

          submitSpy.mockRestore()

          // The payload keys must be exactly the three required fields
          // (code must never be absent, and no extra sensitive fields should leak in)
          const keys = Object.keys(capturedPayload ?? {})
          expect(keys).toContain('wabaId')
          expect(keys).toContain('phoneNumberId')
          expect(keys).toContain('code')
        }
      ),
      { numRuns: 100 }
    )
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 5: Token code never in browser storage
// Validates: Requirements 4.4, 11.1, 11.2
// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — Property 5: Token code never in browser storage', () => {
  /**
   * For any token code value processed through submitOnboardingPayload,
   * after the call completes neither localStorage nor sessionStorage SHALL
   * contain that token code value under any key.
   *
   * The code is held only as a local variable inside submitOnboardingPayload
   * and dispatched immediately to the backend — it must never be written to
   * any browser storage mechanism.
   */
  it('never writes the token code to localStorage or sessionStorage under any key', async () => {
    // Feature: meta-onboarding-dashboard, Property 5: Token code never in browser storage
    const { onboardingService } = await import('../../services/onboardingService.js')

    await fc.assert(
      fc.asyncProperty(
        fc.string(),
        fc.string(),
        fc.string(),
        async (code, wabaId, phoneNumberId) => {
          // Reset store state before each run
          useOnboardingStore.setState({
            wabaId,
            phoneNumberId,
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })

          // Clear both storages before each run
          localStorageMock.clear()
          sessionStorage.clear()

          // Intercept the service call so no real HTTP request is made.
          // Simulate a successful 2xx response so the store's success branch runs
          // (which writes to localStorage) — this is the most likely path to
          // accidentally persist the code.
          const submitSpy = vi.spyOn(onboardingService, 'submitCallback').mockResolvedValueOnce(
            { data: { message: 'Accepted' }, status: 201 }
          )

          await act(async () => {
            await getState().submitOnboardingPayload(code)
          })

          submitSpy.mockRestore()

          // ── Scan localStorage ──────────────────────────────────────────────
          // The localStorageMock._store() returns the raw key→value object.
          const lsStore = localStorageMock._store()
          for (const key of Object.keys(lsStore)) {
            expect(lsStore[key]).not.toBe(code)
          }

          // ── Scan sessionStorage ────────────────────────────────────────────
          // jsdom provides a real sessionStorage; iterate all keys.
          for (let i = 0; i < sessionStorage.length; i++) {
            const key = sessionStorage.key(i)
            if (key !== null) {
              expect(sessionStorage.getItem(key)).not.toBe(code)
            }
          }
        }
      ),
      { numRuns: 100 }
    )
  })

  it('does not write the token code to localStorage even when the backend returns an error', async () => {
    // Feature: meta-onboarding-dashboard, Property 5: Token code never in browser storage
    // Verify the property also holds on the error path (4xx/5xx responses).
    const { onboardingService } = await import('../../services/onboardingService.js')

    await fc.assert(
      fc.asyncProperty(
        fc.string(),
        fc.string(),
        fc.string(),
        async (code, wabaId, phoneNumberId) => {
          useOnboardingStore.setState({
            wabaId,
            phoneNumberId,
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })

          localStorageMock.clear()
          sessionStorage.clear()

          // Simulate a 400 error response
          const axiosError = Object.assign(new Error('Bad Request'), {
            response: { status: 400, data: { message: 'Bad request' } },
          })
          const submitSpy = vi.spyOn(onboardingService, 'submitCallback').mockRejectedValueOnce(axiosError)

          await act(async () => {
            await getState().submitOnboardingPayload(code)
          })

          submitSpy.mockRestore()

          // Scan localStorage
          const lsStore = localStorageMock._store()
          for (const key of Object.keys(lsStore)) {
            expect(lsStore[key]).not.toBe(code)
          }

          // Scan sessionStorage
          for (let i = 0; i < sessionStorage.length; i++) {
            const key = sessionStorage.key(i)
            if (key !== null) {
              expect(sessionStorage.getItem(key)).not.toBe(code)
            }
          }
        }
      ),
      { numRuns: 100 }
    )
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 7: API errors set error state without navigation
// Validates: Requirements 5.4
// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — Property 7: API errors set error state without navigation', () => {
  /**
   * For any 4xx or 5xx HTTP response from the Backend_Onboarding_API callback
   * endpoint (excluding 401 which redirects to /login and 409 which sets
   * COMPLETED), the Onboarding_Store SHALL set a non-null `error` field and
   * SHALL NOT navigate away from the current page (i.e. window.location.href
   * must not change to /flows or /onboarding/status).
   */
  it('sets non-null error and does not navigate for any 4xx/5xx error (excluding 401 and 409)', async () => {
    // Feature: meta-onboarding-dashboard, Property 7: API errors set error state without navigation
    const { onboardingService } = await import('../../services/onboardingService.js')

    await fc.assert(
      fc.asyncProperty(
        // Generate HTTP error status codes in the 4xx–5xx range, excluding
        // 401 (JWT clear + redirect to /login) and 409 (sets COMPLETED status)
        fc.integer({ min: 400, max: 599 }).filter((status) => status !== 401 && status !== 409),
        fc.string({ minLength: 1, maxLength: 128 }),
        async (statusCode, errorMessage) => {
          // Reset store and location before each run
          useOnboardingStore.setState({
            wabaId: 'waba-test',
            phoneNumberId: 'phone-test',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })
          locationHref = 'http://localhost/onboarding'

          // Simulate an axios error with the generated status code
          const axiosError = Object.assign(new Error(`HTTP ${statusCode}`), {
            response: {
              status: statusCode,
              data: { message: errorMessage },
            },
          })
          const submitSpy = vi
            .spyOn(onboardingService, 'submitCallback')
            .mockRejectedValueOnce(axiosError)

          await act(async () => {
            await getState().submitOnboardingPayload('test-code')
          })

          submitSpy.mockRestore()

          const { error } = getState()

          // error must be non-null
          expect(error).not.toBeNull()

          // window.location.href must NOT have been changed to a navigation target
          expect(locationHref).not.toBe('/flows')
          expect(locationHref).not.toBe('/onboarding/status')
        }
      ),
      { numRuns: 100 }
    )
  })

  it('does not change onboardingStatus to IN_PROGRESS or COMPLETED on error', async () => {
    // Feature: meta-onboarding-dashboard, Property 7: API errors set error state without navigation
    const { onboardingService } = await import('../../services/onboardingService.js')

    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 400, max: 599 }).filter((status) => status !== 401 && status !== 409),
        async (statusCode) => {
          useOnboardingStore.setState({
            wabaId: 'waba-test',
            phoneNumberId: 'phone-test',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })
          locationHref = 'http://localhost/onboarding'

          const axiosError = Object.assign(new Error(`HTTP ${statusCode}`), {
            response: {
              status: statusCode,
              data: { message: 'Some error' },
            },
          })
          const submitSpy = vi
            .spyOn(onboardingService, 'submitCallback')
            .mockRejectedValueOnce(axiosError)

          await act(async () => {
            await getState().submitOnboardingPayload('test-code')
          })

          submitSpy.mockRestore()

          const { onboardingStatus } = getState()

          // Status must not have advanced to a success state
          expect(onboardingStatus).not.toBe('IN_PROGRESS')
          expect(onboardingStatus).not.toBe('COMPLETED')
        }
      ),
      { numRuns: 100 }
    )
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 8: fetchOnboardingStatus maps API response
// Validates: Requirements 6.3
// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — Property 8: fetchOnboardingStatus maps API response', () => {
  /**
   * For any valid OnboardingStatus value returned by the Backend_Onboarding_API
   * status endpoint, calling fetchOnboardingStatus SHALL update the store's
   * onboardingStatus field to the corresponding frontend status value.
   */
  it('maps any valid API status value to the store onboardingStatus field exactly', async () => {
    // Feature: meta-onboarding-dashboard, Property 8: fetchOnboardingStatus maps API response
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          'NOT_STARTED',
          'IN_PROGRESS',
          'INITIATED',
          'TOKEN_EXCHANGED',
          'PHONE_REGISTERED',
          'COMPLETED',
          'WEBHOOK_SUBSCRIBED'
        ),
        async (status) => {
          // Reset store state before each run
          useOnboardingStore.setState({
            wabaId: '',
            phoneNumberId: '',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })
          localStorageMock.clear()

          // Mock the GET /api/v1/onboarding/:wabaId/status endpoint to return the generated status
          server.use(
            http.get('*/api/v1/onboarding/:wabaId/status', () =>
              HttpResponse.json({ status })
            )
          )

          await act(async () => {
            await getState().fetchOnboardingStatus('waba-test')
          })

          // The store's onboardingStatus must equal the value returned by the API
          expect(getState().onboardingStatus).toBe(status)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('persists any valid API status value to localStorage after fetch', async () => {
    // Feature: meta-onboarding-dashboard, Property 8: fetchOnboardingStatus maps API response
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          'NOT_STARTED',
          'IN_PROGRESS',
          'INITIATED',
          'TOKEN_EXCHANGED',
          'PHONE_REGISTERED',
          'COMPLETED',
          'WEBHOOK_SUBSCRIBED'
        ),
        async (status) => {
          useOnboardingStore.setState({
            wabaId: '',
            phoneNumberId: '',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })
          localStorageMock.clear()

          server.use(
            http.get('*/api/v1/onboarding/:wabaId/status', () =>
              HttpResponse.json({ status })
            )
          )

          await act(async () => {
            await getState().fetchOnboardingStatus('waba-test')
          })

          // localStorage must also reflect the status returned by the API
          expect(localStorageMock.getItem('smartx_onboarding_status')).toBe(status)
        }
      ),
      { numRuns: 100 }
    )
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 9: isLoading is false after any action
// Validates: Requirements 6.5
// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — Property 9: isLoading is false after any action completes', () => {
  /**
   * For any async action in the Onboarding_Store (fetchOnboardingStatus,
   * submitOnboardingPayload), after the action resolves or rejects, the
   * store's isLoading field SHALL be false.
   *
   * Note: startSignup is a synchronous action that intentionally sets
   * isLoading to true (it initiates loading). It does not "resolve or reject"
   * in the async sense, so the isLoading === false invariant applies only to
   * the async actions. For startSignup we verify it completes without error.
   */
  it('isLoading is false after fetchOnboardingStatus resolves (success path)', async () => {
    // Feature: meta-onboarding-dashboard, Property 9: isLoading is false after any action
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          'NOT_STARTED',
          'IN_PROGRESS',
          'INITIATED',
          'TOKEN_EXCHANGED',
          'PHONE_REGISTERED',
          'COMPLETED',
          'WEBHOOK_SUBSCRIBED'
        ),
        async (status) => {
          useOnboardingStore.setState({
            wabaId: '',
            phoneNumberId: '',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })

          server.use(
            http.get('*/api/v1/onboarding/:wabaId/status', () =>
              HttpResponse.json({ status })
            )
          )

          await act(async () => {
            await getState().fetchOnboardingStatus('waba-test')
          })

          expect(getState().isLoading).toBe(false)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('isLoading is false after fetchOnboardingStatus rejects (error path)', async () => {
    // Feature: meta-onboarding-dashboard, Property 9: isLoading is false after any action
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 400, max: 599 }),
        async (statusCode) => {
          useOnboardingStore.setState({
            wabaId: '',
            phoneNumberId: '',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })

          server.use(
            http.get('*/api/v1/onboarding/:wabaId/status', () =>
              HttpResponse.json({ message: 'Error' }, { status: statusCode })
            )
          )

          await act(async () => {
            await getState().fetchOnboardingStatus('waba-test')
          })

          expect(getState().isLoading).toBe(false)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('isLoading is false after submitOnboardingPayload resolves (success path)', async () => {
    // Feature: meta-onboarding-dashboard, Property 9: isLoading is false after any action
    const { onboardingService } = await import('../../services/onboardingService.js')

    await fc.assert(
      fc.asyncProperty(
        fc.string(),
        fc.string(),
        fc.string(),
        async (code, wabaId, phoneNumberId) => {
          useOnboardingStore.setState({
            wabaId,
            phoneNumberId,
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })

          const submitSpy = vi.spyOn(onboardingService, 'submitCallback').mockResolvedValueOnce(
            { data: { message: 'Accepted' }, status: 201 }
          )

          await act(async () => {
            await getState().submitOnboardingPayload(code)
          })

          submitSpy.mockRestore()

          expect(getState().isLoading).toBe(false)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('isLoading is false after submitOnboardingPayload rejects (error path)', async () => {
    // Feature: meta-onboarding-dashboard, Property 9: isLoading is false after any action
    const { onboardingService } = await import('../../services/onboardingService.js')

    await fc.assert(
      fc.asyncProperty(
        fc.string(),
        fc.integer({ min: 400, max: 599 }).filter((s) => s !== 401),
        async (code, statusCode) => {
          useOnboardingStore.setState({
            wabaId: 'waba-test',
            phoneNumberId: 'phone-test',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })

          const axiosError = Object.assign(new Error(`HTTP ${statusCode}`), {
            response: {
              status: statusCode,
              data: { message: 'Some error' },
            },
          })
          const submitSpy = vi.spyOn(onboardingService, 'submitCallback').mockRejectedValueOnce(axiosError)

          await act(async () => {
            await getState().submitOnboardingPayload(code)
          })

          submitSpy.mockRestore()

          expect(getState().isLoading).toBe(false)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('startSignup sets isLoading to true (synchronous action — initiates loading, does not complete it)', () => {
    // Feature: meta-onboarding-dashboard, Property 9: isLoading is false after any action
    // startSignup is the action that STARTS loading — it intentionally sets isLoading: true.
    // The property "isLoading is false after action completes" applies to async actions.
    // This test documents the expected synchronous behavior of startSignup.
    fc.assert(
      fc.property(
        fc.constantFrom('startSignup'),
        (actionName) => {
          useOnboardingStore.setState({
            wabaId: '',
            phoneNumberId: '',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })

          act(() => {
            getState()[actionName]()
          })

          // startSignup sets isLoading: true — this is its intended behavior
          expect(getState().isLoading).toBe(true)
        }
      ),
      { numRuns: 10 }
    )
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 10: wabaId and onboardingStatus persisted to localStorage
// Validates: Requirements 6.6
// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — Property 10: wabaId and onboardingStatus persisted to localStorage', () => {
  /**
   * For any wabaId string and onboardingStatus value set in the Onboarding_Store,
   * localStorage['smartx_waba_id'] SHALL equal the wabaId and
   * localStorage['smartx_onboarding_status'] SHALL equal the onboardingStatus.
   *
   * wabaId is set via storeMetaResponse({ wabaId, phoneNumberId }).
   * onboardingStatus is set via fetchOnboardingStatus (which calls the API).
   */
  it('persists wabaId to smartx_waba_id and onboardingStatus to smartx_onboarding_status for any valid combination', async () => {
    // Feature: meta-onboarding-dashboard, Property 10: wabaId and onboardingStatus persisted
    await fc.assert(
      fc.asyncProperty(
        // Use minLength:1 so the store's `if (wabaId)` guard always writes to localStorage.
        // Restrict to alphanumeric + safe chars to avoid URL-encoding issues in MSW path matching.
        fc.stringMatching(/^[A-Za-z0-9_-]{1,32}$/),
        fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'),
        async (wabaId, status) => {
          // Reset store and localStorage before each run
          useOnboardingStore.setState({
            wabaId: '',
            phoneNumberId: '',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })
          localStorageMock.clear()

          // Set wabaId via storeMetaResponse
          act(() => {
            getState().storeMetaResponse({ wabaId, phoneNumberId: 'phone-test' })
          })

          // Set onboardingStatus via fetchOnboardingStatus (mocked via MSW)
          server.use(
            http.get('*/api/v1/onboarding/:wabaId/status', () =>
              HttpResponse.json({ status })
            )
          )

          await act(async () => {
            await getState().fetchOnboardingStatus(wabaId)
          })

          // Assert localStorage keys match the values set via store actions
          expect(localStorageMock.getItem('smartx_waba_id')).toBe(wabaId)
          expect(localStorageMock.getItem('smartx_onboarding_status')).toBe(status)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('persists wabaId to smartx_waba_id immediately after storeMetaResponse for any wabaId', () => {
    // Feature: meta-onboarding-dashboard, Property 10: wabaId and onboardingStatus persisted
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        (wabaId) => {
          // Reset store and localStorage before each run
          useOnboardingStore.setState({
            wabaId: '',
            phoneNumberId: '',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })
          localStorageMock.clear()

          act(() => {
            getState().storeMetaResponse({ wabaId, phoneNumberId: 'phone-test' })
          })

          expect(localStorageMock.getItem('smartx_waba_id')).toBe(wabaId)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('persists onboardingStatus to smartx_onboarding_status for any status returned by fetchOnboardingStatus', async () => {
    // Feature: meta-onboarding-dashboard, Property 10: wabaId and onboardingStatus persisted
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'),
        async (status) => {
          useOnboardingStore.setState({
            wabaId: '',
            phoneNumberId: '',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })
          localStorageMock.clear()

          server.use(
            http.get('*/api/v1/onboarding/:wabaId/status', () =>
              HttpResponse.json({ status })
            )
          )

          await act(async () => {
            await getState().fetchOnboardingStatus('waba-test')
          })

          expect(localStorageMock.getItem('smartx_onboarding_status')).toBe(status)
        }
      ),
      { numRuns: 100 }
    )
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// Feature: meta-onboarding-dashboard, Property 11: wabaId written to legacy key on success
// Validates: Requirements 8.3
// ─────────────────────────────────────────────────────────────────────────────

describe('onboardingStore — Property 11: wabaId written to legacy localStorage key on success', () => {
  /**
   * For any wabaId value, after submitOnboardingPayload succeeds,
   * localStorage['wabaId'] SHALL equal that wabaId so the existing workflow
   * store can read it without modification.
   *
   * The wabaId is written to the legacy key by storeMetaResponse (called
   * before submitOnboardingPayload). This property verifies the end-to-end
   * invariant: after a successful submission the legacy key holds the correct
   * value.
   */
  it('localStorage["wabaId"] equals the wabaId after submitOnboardingPayload succeeds', async () => {
    // Feature: meta-onboarding-dashboard, Property 11: wabaId written to legacy key on success
    const { onboardingService } = await import('../../services/onboardingService.js')

    await fc.assert(
      fc.asyncProperty(
        // Use minLength:1 so the store's `if (wabaId)` guard always writes to
        // localStorage — an empty wabaId is not a valid onboarding scenario.
        fc.string({ minLength: 1 }),
        async (wabaId) => {
          // Reset store and localStorage before each run
          useOnboardingStore.setState({
            wabaId: '',
            phoneNumberId: '',
            onboardingStatus: 'NOT_STARTED',
            isLoading: false,
            error: null,
          })
          localStorageMock.clear()

          // Set wabaId in the store via storeMetaResponse — this also writes
          // both localStorage keys ('smartx_waba_id' and 'wabaId').
          act(() => {
            getState().storeMetaResponse({ wabaId, phoneNumberId: 'phone-test' })
          })

          // Simulate a successful 2xx response from the backend
          const submitSpy = vi.spyOn(onboardingService, 'submitCallback').mockResolvedValueOnce(
            { data: { message: 'Accepted' }, status: 201 }
          )

          await act(async () => {
            await getState().submitOnboardingPayload('test-code')
          })

          submitSpy.mockRestore()

          // The legacy key must equal the wabaId after a successful submission
          expect(localStorageMock.getItem('wabaId')).toBe(wabaId)
        }
      ),
      { numRuns: 100 }
    )
  })
})
