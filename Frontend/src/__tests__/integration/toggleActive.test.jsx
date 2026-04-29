// Feature: flow-builder-frontend, Integration Test: Toggle active
// Validates: Requirements 5.5, 5.6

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

// Track toast calls
const toastSuccessSpy = vi.spyOn(toast, 'success')
const toastErrorSpy = vi.spyOn(toast, 'error')

// Track captured PATCH requests
let capturedPatchRequest = null

const BASE = 'http://localhost:8081'

const server = setupServer(
  http.patch(`${BASE}/api/v1/workflows/:id/status`, async ({ request, params }) => {
    const body = await request.json()
    capturedPatchRequest = { id: params.id, body }

    if (params.id === 'fail-123') {
      return HttpResponse.json(
        { message: 'Internal server error' },
        { status: 500 }
      )
    }

    return HttpResponse.json({ id: params.id, isActive: body.isActive })
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
afterEach(() => {
  server.resetHandlers()
  capturedPatchRequest = null
  localStorageMock.clear()
  toastSuccessSpy.mockClear()
  toastErrorSpy.mockClear()
  vi.clearAllMocks()
})

describe('Integration: Toggle Active', () => {
  beforeEach(() => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-123')
  })

  it('calls PATCH /api/v1/workflows/:id/status with isActive=true', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'workflow-123',
        name: 'Test Flow',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    await useWorkflowStore.getState().toggleActive()

    expect(capturedPatchRequest).not.toBeNull()
    expect(capturedPatchRequest.id).toBe('workflow-123')
    expect(capturedPatchRequest.body).toEqual({ isActive: true })
  })

  it('calls PATCH /api/v1/workflows/:id/status with isActive=false', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'workflow-456',
        name: 'Test Flow',
        wabaId: 'test-waba',
        isActive: true,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    await useWorkflowStore.getState().toggleActive()

    expect(capturedPatchRequest).not.toBeNull()
    expect(capturedPatchRequest.id).toBe('workflow-456')
    expect(capturedPatchRequest.body).toEqual({ isActive: false })
  })

  it('shows success toast on successful PATCH', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'workflow-123',
        name: 'Test Flow',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    await useWorkflowStore.getState().toggleActive()

    expect(toastSuccessSpy).toHaveBeenCalledWith('Workflow activated')
  })

  it('reverts toggle state on PATCH failure', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'fail-123',
        name: 'Test Flow',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    const initialIsActive = useWorkflowStore.getState().currentWorkflow.isActive

    await useWorkflowStore.getState().toggleActive()

    const finalIsActive = useWorkflowStore.getState().currentWorkflow.isActive

    // Assert state was reverted to original value
    expect(finalIsActive).toBe(initialIsActive)
  })

  it('shows error toast on PATCH failure', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'fail-123',
        name: 'Test Flow',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    await useWorkflowStore.getState().toggleActive()

    expect(toastErrorSpy).toHaveBeenCalled()
    expect(toastErrorSpy.mock.calls[0][0]).toContain('Error')
  })

  it('updates store state to new isActive value on success', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'workflow-789',
        name: 'Test Flow',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    await useWorkflowStore.getState().toggleActive()

    const updatedIsActive = useWorkflowStore.getState().currentWorkflow.isActive

    expect(updatedIsActive).toBe(true)
  })

  it('does not call PATCH when workflow has no ID', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: null,
        name: 'New Flow',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
    })

    capturedPatchRequest = null

    await useWorkflowStore.getState().toggleActive()

    expect(capturedPatchRequest).toBeNull()
  })
})
