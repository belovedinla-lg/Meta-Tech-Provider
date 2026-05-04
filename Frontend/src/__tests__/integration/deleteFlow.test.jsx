// Feature: flow-builder-frontend, Integration Test: Delete flow
// Validates: Requirements 7.3, 7.4

import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import toast from 'react-hot-toast'
import useWorkflowStore from '../../store/workflowStore'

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
let locationHref = 'http://localhost/flows/123'
Object.defineProperty(window, 'location', {
  value: {
    get href() { return locationHref },
    set href(value) { locationHref = value },
  },
  writable: true,
})

// Track toast calls
const toastSpy = vi.spyOn(toast, 'error')

const BASE = 'http://localhost:8081'

// Track captured DELETE requests
const server = setupServer(
  http.delete(`${BASE}/api/v1/workflows/:id`, ({ params }) => {
    if (params.id === 'not-found-123') {
      return HttpResponse.json(
        { message: 'Workflow not found' },
        { status: 404 }
      )
    }
    return new HttpResponse(null, { status: 204 })
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
afterEach(() => {
  localStorageMock.clear()
  toastSpy.mockClear()
  vi.clearAllMocks()
})

describe('Integration: Delete Flow', () => {
  beforeEach(() => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-123')
  })

  it('navigates to /flows on successful DELETE (204)', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'workflow-123',
        name: 'Flow to Delete',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    locationHref = 'http://localhost/flows/workflow-123'

    await useWorkflowStore.getState().deleteWorkflow()

    // Assert navigation to /flows
    expect(locationHref).toBe('/flows')
  })

  it('displays "Workflow not found" toast on 404 and navigates to /flows', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'not-found-123',
        name: 'Missing Flow',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    locationHref = 'http://localhost/flows/not-found-123'

    await useWorkflowStore.getState().deleteWorkflow()

    // Assert error toast was shown
    expect(toastSpy).toHaveBeenCalledWith('Workflow not found')

    // Assert navigation to /flows
    expect(locationHref).toBe('/flows')
  })

  it('navigates to /flows even on network error', async () => {
    server.resetHandlers(
      http.delete(`${BASE}/api/v1/workflows/:id`, () => {
        return HttpResponse.error()
      })
    )

    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'workflow-456',
        name: 'Flow with Network Error',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    locationHref = 'http://localhost/flows/workflow-456'

    await useWorkflowStore.getState().deleteWorkflow()

    // Assert navigation to /flows
    expect(locationHref).toBe('/flows')
  })
})
