// Feature: flow-builder-frontend, Integration Test: Auth interceptor
// Validates: Requirements 8.3

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

// Mock localStorage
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

// Mock window.location.href
let locationHref = 'http://localhost/flows'
Object.defineProperty(window, 'location', {
  value: {
    get href() { return locationHref },
    set href(value) { locationHref = value },
  },
  writable: true,
})

// Import service after mocking localStorage and location
const { workflowService } = await import('../../services/workflowService.js')

const BASE = 'http://localhost:8081'

const server = setupServer(
  http.get(`${BASE}/api/v1/workflows`, () => {
    return HttpResponse.json(
      { message: 'Unauthorized' },
      { status: 401 }
    )
  }),
  http.get(`${BASE}/api/v1/workflows/:id`, () => {
    return HttpResponse.json(
      { message: 'Unauthorized' },
      { status: 401 }
    )
  }),
  http.post(`${BASE}/api/v1/workflows`, () => {
    return HttpResponse.json(
      { message: 'Unauthorized' },
      { status: 401 }
    )
  }),
  http.put(`${BASE}/api/v1/workflows/:id`, () => {
    return HttpResponse.json(
      { message: 'Unauthorized' },
      { status: 401 }
    )
  }),
  http.patch(`${BASE}/api/v1/workflows/:id/status`, () => {
    return HttpResponse.json(
      { message: 'Unauthorized' },
      { status: 401 }
    )
  }),
  http.delete(`${BASE}/api/v1/workflows/:id`, () => {
    return HttpResponse.json(
      { message: 'Unauthorized' },
      { status: 401 }
    )
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
afterEach(() => {
  server.resetHandlers()
  localStorageMock.clear()
  locationHref = 'http://localhost/flows'
  vi.clearAllMocks()
})

describe('Integration: Auth Interceptor', () => {
  it('clears smartx_auth_token from localStorage on 401 response', async () => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-123')

    expect(localStorageMock.getItem('smartx_auth_token')).toBe('test-token-123')

    try {
      await workflowService.getAll()
    } catch {
      // Expected to fail with 401
    }

    // Assert token was cleared
    expect(localStorageMock.getItem('smartx_auth_token')).toBeNull()
  })

  it('redirects to /login on 401 response', async () => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-123')
    locationHref = 'http://localhost/flows'

    try {
      await workflowService.getAll()
    } catch {
      // Expected to fail with 401
    }

    // Assert redirect to /login
    expect(locationHref).toBe('/login')
  })

  it('clears token and redirects on 401 from getById', async () => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-456')
    locationHref = 'http://localhost/flows/123'

    try {
      await workflowService.getById('123')
    } catch {
      // Expected to fail with 401
    }

    expect(localStorageMock.getItem('smartx_auth_token')).toBeNull()
    expect(locationHref).toBe('/login')
  })

  it('clears token and redirects on 401 from create', async () => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-789')
    locationHref = 'http://localhost/flows/new'

    try {
      await workflowService.create({ name: 'Test' })
    } catch {
      // Expected to fail with 401
    }

    expect(localStorageMock.getItem('smartx_auth_token')).toBeNull()
    expect(locationHref).toBe('/login')
  })

  it('clears token and redirects on 401 from update', async () => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-abc')
    locationHref = 'http://localhost/flows/123'

    try {
      await workflowService.update('123', { name: 'Updated' })
    } catch {
      // Expected to fail with 401
    }

    expect(localStorageMock.getItem('smartx_auth_token')).toBeNull()
    expect(locationHref).toBe('/login')
  })

  it('clears token and redirects on 401 from updateStatus', async () => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-def')
    locationHref = 'http://localhost/flows/123'

    try {
      await workflowService.updateStatus('123', true)
    } catch {
      // Expected to fail with 401
    }

    expect(localStorageMock.getItem('smartx_auth_token')).toBeNull()
    expect(locationHref).toBe('/login')
  })

  it('clears token and redirects on 401 from delete', async () => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-ghi')
    locationHref = 'http://localhost/flows/123'

    try {
      await workflowService.delete('123')
    } catch {
      // Expected to fail with 401
    }

    expect(localStorageMock.getItem('smartx_auth_token')).toBeNull()
    expect(locationHref).toBe('/login')
  })

  it('does not redirect on non-401 errors', async () => {
    server.resetHandlers(
      http.get(`${BASE}/api/v1/workflows`, () => {
        return HttpResponse.json(
          { message: 'Server error' },
          { status: 500 }
        )
      })
    )

    localStorageMock.setItem('smartx_auth_token', 'test-token-jkl')
    locationHref = 'http://localhost/flows'

    try {
      await workflowService.getAll()
    } catch {
      // Expected to fail with 500
    }

    // Assert token was NOT cleared
    expect(localStorageMock.getItem('smartx_auth_token')).toBe('test-token-jkl')

    // Assert no redirect
    expect(locationHref).toBe('http://localhost/flows')
  })
})
