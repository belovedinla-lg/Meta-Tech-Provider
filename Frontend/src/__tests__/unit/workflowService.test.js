// Feature: flow-builder-frontend, Property 11: Every API request carries the Bearer JWT header

import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import * as fc from 'fast-check'

// In-memory localStorage mock (avoids jsdom localStorage issues with vi.stubGlobal)
const localStorageMock = (() => {
  let store = {}
  return {
    getItem: (key) => store[key] ?? null,
    setItem: (key, value) => { store[key] = String(value) },
    removeItem: (key) => { delete store[key] },
    clear: () => { store = {} },
  }
})()

// Stub localStorage and location before importing the service
vi.stubGlobal('localStorage', localStorageMock)
vi.stubGlobal('location', { href: 'http://localhost/' })

const { workflowService } = await import('../../services/workflowService.js')

// Captured Authorization header from the last intercepted request
let capturedAuthHeader = null

const BASE = 'http://localhost:8081'

const server = setupServer(
  http.get(`${BASE}/api/v1/workflows`, ({ request }) => {
    capturedAuthHeader = request.headers.get('authorization')
    return HttpResponse.json([])
  }),
  http.get(`${BASE}/api/v1/workflows/:id`, ({ request }) => {
    capturedAuthHeader = request.headers.get('authorization')
    return HttpResponse.json({ id: '1' })
  }),
  http.post(`${BASE}/api/v1/workflows`, ({ request }) => {
    capturedAuthHeader = request.headers.get('authorization')
    return HttpResponse.json({ id: '1' }, { status: 201 })
  }),
  http.put(`${BASE}/api/v1/workflows/:id`, ({ request }) => {
    capturedAuthHeader = request.headers.get('authorization')
    return HttpResponse.json({ id: '1' })
  }),
  http.patch(`${BASE}/api/v1/workflows/:id/status`, ({ request }) => {
    capturedAuthHeader = request.headers.get('authorization')
    return HttpResponse.json({ id: '1' })
  }),
  http.delete(`${BASE}/api/v1/workflows/:id`, ({ request }) => {
    capturedAuthHeader = request.headers.get('authorization')
    return new HttpResponse(null, { status: 204 })
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
afterEach(() => {
  server.resetHandlers()
  capturedAuthHeader = null
  localStorageMock.clear()
})

// Arbitrary: non-empty alphanumeric + safe JWT chars, no whitespace
const tokenArbitrary = fc.stringMatching(/^[A-Za-z0-9._-]{1,64}$/)

describe('Property 11: Every API request carries the Bearer JWT header', () => {
  it('getAll attaches Bearer token for any stored token value', async () => {
    await fc.assert(
      fc.asyncProperty(tokenArbitrary, async (token) => {
        localStorageMock.setItem('smartx_auth_token', token)
        capturedAuthHeader = null
        await workflowService.getAll()
        expect(capturedAuthHeader).toBe(`Bearer ${token}`)
      }),
    )
  })

  it('getById attaches Bearer token for any stored token value', async () => {
    await fc.assert(
      fc.asyncProperty(tokenArbitrary, async (token) => {
        localStorageMock.setItem('smartx_auth_token', token)
        capturedAuthHeader = null
        await workflowService.getById('42')
        expect(capturedAuthHeader).toBe(`Bearer ${token}`)
      }),
    )
  })

  it('create attaches Bearer token for any stored token value', async () => {
    await fc.assert(
      fc.asyncProperty(tokenArbitrary, async (token) => {
        localStorageMock.setItem('smartx_auth_token', token)
        capturedAuthHeader = null
        await workflowService.create({ name: 'test' })
        expect(capturedAuthHeader).toBe(`Bearer ${token}`)
      }),
    )
  })

  it('update attaches Bearer token for any stored token value', async () => {
    await fc.assert(
      fc.asyncProperty(tokenArbitrary, async (token) => {
        localStorageMock.setItem('smartx_auth_token', token)
        capturedAuthHeader = null
        await workflowService.update('42', { name: 'test' })
        expect(capturedAuthHeader).toBe(`Bearer ${token}`)
      }),
    )
  })

  it('updateStatus attaches Bearer token for any stored token value', async () => {
    await fc.assert(
      fc.asyncProperty(tokenArbitrary, async (token) => {
        localStorageMock.setItem('smartx_auth_token', token)
        capturedAuthHeader = null
        await workflowService.updateStatus('42', true)
        expect(capturedAuthHeader).toBe(`Bearer ${token}`)
      }),
    )
  })

  it('delete attaches Bearer token for any stored token value', async () => {
    await fc.assert(
      fc.asyncProperty(tokenArbitrary, async (token) => {
        localStorageMock.setItem('smartx_auth_token', token)
        capturedAuthHeader = null
        await workflowService.delete('42')
        expect(capturedAuthHeader).toBe(`Bearer ${token}`)
      }),
    )
  })

  it('sends no Authorization header when no token is in localStorage', async () => {
    localStorageMock.removeItem('smartx_auth_token')
    await workflowService.getAll()
    expect(capturedAuthHeader).toBeNull()
  })
})
