import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import * as fc from 'fast-check'

// In-memory localStorage mock — same pattern as workflowService.test.js
const localStorageMock = (() => {
  let store = {}
  return {
    getItem:    (key)        => store[key] ?? null,
    setItem:    (key, value) => { store[key] = String(value) },
    removeItem: (key)        => { delete store[key] },
    clear:      ()           => { store = {} },
  }
})()

// Stub globals before importing the service so the interceptors pick them up
vi.stubGlobal('localStorage', localStorageMock)
vi.stubGlobal('location', { href: 'http://localhost/' })

const { onboardingService } = await import('../../services/onboardingService.js')

// ─── MSW server ──────────────────────────────────────────────────────────────

let capturedRequest = null   // last intercepted Request object

const TEST_WABA_ID = 'waba-123'
const TEST_PAYLOAD = { wabaId: 'waba-123', phoneNumberId: 'pn-456', code: 'abc' }

const server = setupServer(
  http.get('*/api/v1/onboarding/:wabaId/status', ({ request }) => {
    capturedRequest = request
    return HttpResponse.json({ onboardingStatus: 'IN_PROGRESS' })
  }),
  http.post('*/api/v1/onboarding/callback', async ({ request }) => {
    capturedRequest = request
    return HttpResponse.json({ message: 'accepted' }, { status: 201 })
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(()  => server.close())
afterEach(()  => {
  server.resetHandlers()
  capturedRequest = null
  localStorageMock.clear()
})

// ─── Endpoint tests ───────────────────────────────────────────────────────────

describe('onboardingService.getStatus', () => {
  it('calls GET /api/v1/onboarding/:wabaId/status with the correct wabaId', async () => {
    const response = await onboardingService.getStatus(TEST_WABA_ID)

    expect(capturedRequest).not.toBeNull()
    expect(capturedRequest.method).toBe('GET')
    expect(capturedRequest.url).toMatch(`/api/v1/onboarding/${TEST_WABA_ID}/status`)
    expect(response.data).toEqual({ onboardingStatus: 'IN_PROGRESS' })
  })

  it('interpolates different wabaId values into the URL', async () => {
    const otherId = 'waba-xyz-999'
    await onboardingService.getStatus(otherId)

    expect(capturedRequest.url).toMatch(`/api/v1/onboarding/${otherId}/status`)
  })
})

describe('onboardingService.submitCallback', () => {
  it('calls POST /api/v1/onboarding/callback', async () => {
    await onboardingService.submitCallback(TEST_PAYLOAD)

    expect(capturedRequest).not.toBeNull()
    expect(capturedRequest.method).toBe('POST')
    expect(capturedRequest.url).toMatch('/api/v1/onboarding/callback')
  })

  it('sends the payload as JSON in the request body', async () => {
    await onboardingService.submitCallback(TEST_PAYLOAD)

    const body = await capturedRequest.json()
    expect(body).toEqual(TEST_PAYLOAD)
  })

  it('returns the response from the server', async () => {
    const response = await onboardingService.submitCallback(TEST_PAYLOAD)

    expect(response.status).toBe(201)
    expect(response.data).toEqual({ message: 'accepted' })
  })
})

// ─── Axios instance configuration ────────────────────────────────────────────

describe('onboardingService axios instance', () => {
  it('has a timeout of 10 000 ms (verified via request config)', async () => {
    // Capture the axios config that was used for the request.
    // The response object exposes `config.timeout` which reflects the instance default.
    const response = await onboardingService.getStatus(TEST_WABA_ID)
    expect(response.config.timeout).toBe(10000)
  })

  it('resolves successfully when the server responds within the timeout window', async () => {
    server.use(
      http.get('*/api/v1/onboarding/:wabaId/status', () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve(HttpResponse.json({ onboardingStatus: 'NOT_STARTED' })),
            50, // well within 10 000 ms
          ),
        ),
      ),
    )

    const response = await onboardingService.getStatus(TEST_WABA_ID)
    expect(response.data.onboardingStatus).toBe('NOT_STARTED')
  })
})

// ─── Auth header tests ────────────────────────────────────────────────────────

describe('onboardingService auth interceptor', () => {
  it('attaches Authorization: Bearer <token> when a token is in localStorage', async () => {
    localStorageMock.setItem('smartx_auth_token', 'my-jwt-token')

    await onboardingService.getStatus(TEST_WABA_ID)

    expect(capturedRequest.headers.get('authorization')).toBe('Bearer my-jwt-token')
  })

  it('attaches the Bearer token on submitCallback requests too', async () => {
    localStorageMock.setItem('smartx_auth_token', 'another-token')

    await onboardingService.submitCallback(TEST_PAYLOAD)

    expect(capturedRequest.headers.get('authorization')).toBe('Bearer another-token')
  })

  it('sends no Authorization header when no token is stored', async () => {
    localStorageMock.removeItem('smartx_auth_token')

    await onboardingService.getStatus(TEST_WABA_ID)

    expect(capturedRequest.headers.get('authorization')).toBeNull()
  })

  it('clears the token and redirects to /login on a 401 response', async () => {
    localStorageMock.setItem('smartx_auth_token', 'expired-token')

    server.use(
      http.get('*/api/v1/onboarding/:wabaId/status', () =>
        new HttpResponse(null, { status: 401 }),
      ),
    )

    await expect(onboardingService.getStatus(TEST_WABA_ID)).rejects.toBeDefined()

    expect(localStorageMock.getItem('smartx_auth_token')).toBeNull()
    expect(window.location.href).toBe('/login')
  })
})

// ─── Property-Based Tests ─────────────────────────────────────────────────────

// Feature: meta-onboarding-dashboard, Property 6: JWT in every API request
describe('Property 6: JWT is included in every onboarding API request', () => {
  // Reset window.location.href before each property run so a prior 401 redirect
  // test does not leave a non-localhost base URL that breaks URL parsing.
  beforeEach(() => {
    vi.stubGlobal('location', { href: 'http://localhost/' })
  })

  it('includes Authorization: Bearer <token> on getStatus for any valid JWT value', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[A-Za-z0-9._-]{1,64}$/),
        async (token) => {
          localStorageMock.setItem('smartx_auth_token', token)

          await onboardingService.getStatus(TEST_WABA_ID)

          const authHeader = capturedRequest.headers.get('authorization')
          expect(authHeader).toBe(`Bearer ${token}`)

          // Token must NOT appear as a query parameter in the raw URL string
          const rawUrl = capturedRequest.url
          const queryString = rawUrl.includes('?') ? rawUrl.split('?')[1] : ''
          expect(queryString).not.toContain(encodeURIComponent(token))
          expect(queryString).not.toContain(token)

          localStorageMock.clear()
          capturedRequest = null
        },
      ),
      { numRuns: 100 },
    )
  })

  it('includes Authorization: Bearer <token> on submitCallback for any valid JWT value', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[A-Za-z0-9._-]{1,64}$/),
        async (token) => {
          localStorageMock.setItem('smartx_auth_token', token)

          await onboardingService.submitCallback(TEST_PAYLOAD)

          const authHeader = capturedRequest.headers.get('authorization')
          expect(authHeader).toBe(`Bearer ${token}`)

          // Token must NOT appear as a query parameter in the raw URL string
          const rawUrl = capturedRequest.url
          const queryString = rawUrl.includes('?') ? rawUrl.split('?')[1] : ''
          expect(queryString).not.toContain(encodeURIComponent(token))
          expect(queryString).not.toContain(token)

          localStorageMock.clear()
          capturedRequest = null
        },
      ),
      { numRuns: 100 },
    )
  })

  it('sends no Authorization header when no token is stored (property variant)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('getStatus', 'submitCallback'),
        async (method) => {
          localStorageMock.removeItem('smartx_auth_token')

          if (method === 'getStatus') {
            await onboardingService.getStatus(TEST_WABA_ID)
          } else {
            await onboardingService.submitCallback(TEST_PAYLOAD)
          }

          expect(capturedRequest.headers.get('authorization')).toBeNull()

          capturedRequest = null
        },
      ),
      { numRuns: 50 },
    )
  })
})
