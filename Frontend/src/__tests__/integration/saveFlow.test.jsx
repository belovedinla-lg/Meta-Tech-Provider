// Feature: flow-builder-frontend, Integration Test: Save flow (POST for new, PUT for existing)
// Validates: Requirements 6.2, 6.3, 6.5

import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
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
vi.stubGlobal('location', { href: 'http://localhost/' })

// Mock window.history.pushState
const pushStateSpy = vi.fn()
vi.stubGlobal('history', { pushState: pushStateSpy })

// Track captured requests
let capturedCreateRequest = null
let capturedUpdateRequest = null

const BASE = 'http://localhost:8081'

const server = setupServer(
  http.post(`${BASE}/api/v1/workflows`, async ({ request }) => {
    const body = await request.json()
    capturedCreateRequest = { method: 'POST', body }
    return HttpResponse.json(
      { id: 'new-workflow-123', ...body },
      { status: 201 }
    )
  }),
  http.put(`${BASE}/api/v1/workflows/:id`, async ({ request, params }) => {
    const body = await request.json()
    capturedUpdateRequest = { method: 'PUT', id: params.id, body }
    return HttpResponse.json({ id: params.id, ...body }, { status: 200 })
  }),
  http.get(`${BASE}/api/v1/workflows/:id`, ({ params }) => {
    return HttpResponse.json({
      id: params.id,
      name: 'Existing Flow',
      wabaId: 'test-waba',
      isActive: false,
      triggerType: 'KEYWORD_MATCH',
      triggerConfig: { keyword: 'hello' },
      actions: [
        { type: 'SEND_TEXT_MESSAGE', message: 'Hi there' },
      ],
    })
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
afterEach(() => {
  server.resetHandlers()
  capturedCreateRequest = null
  capturedUpdateRequest = null
  localStorageMock.clear()
  pushStateSpy.mockClear()
  vi.clearAllMocks()
})

describe('Integration: Save Flow', () => {
  beforeEach(() => {
    localStorageMock.setItem('smartx_auth_token', 'test-token-123')
  })

  it('POST /api/v1/workflows for new workflow with correct payload shape', async () => {
    // Initialize a new workflow
    useWorkflowStore.setState({
      currentWorkflow: {
        id: null,
        name: 'My New Flow',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
      nodes: [
        {
          id: 'start-1',
          type: 'startNode',
          position: { x: 250, y: 50 },
          data: {
            label: 'Start',
            nodeType: 'START',
            config: { triggerType: 'KEYWORD_MATCH', keyword: 'hello' },
            isConfigured: true,
          },
        },
        {
          id: 'action-1',
          type: 'messageNode',
          position: { x: 250, y: 200 },
          data: {
            label: 'Text Msg',
            nodeType: 'SEND_TEXT_MESSAGE',
            config: { message: 'Hi there' },
            isConfigured: true,
          },
        },
      ],
      edges: [
        {
          id: 'edge-start-1-action-1',
          source: 'start-1',
          target: 'action-1',
        },
      ],
    })

    // Call saveWorkflow
    await useWorkflowStore.getState().saveWorkflow()

    // Assert POST was called
    expect(capturedCreateRequest).not.toBeNull()
    expect(capturedCreateRequest.method).toBe('POST')

    // Assert payload shape
    const payload = capturedCreateRequest.body
    expect(payload).toHaveProperty('wabaId', 'test-waba')
    expect(payload).toHaveProperty('name', 'My New Flow')
    expect(payload).toHaveProperty('isActive', false)
    expect(payload).toHaveProperty('triggerType', 'KEYWORD_MATCH')
    expect(payload).toHaveProperty('triggerConfig')
    expect(payload).toHaveProperty('actions')
    expect(Array.isArray(payload.actions)).toBe(true)
  })

  it('PUT /api/v1/workflows/:id for existing workflow with correct payload shape', async () => {
    // Initialize an existing workflow
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'existing-123',
        name: 'Updated Flow',
        wabaId: 'test-waba',
        isActive: true,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
      nodes: [
        {
          id: 'start-1',
          type: 'startNode',
          position: { x: 250, y: 50 },
          data: {
            label: 'Start',
            nodeType: 'START',
            config: { triggerType: 'MESSAGE_RECEIVED' },
            isConfigured: true,
          },
        },
        {
          id: 'action-1',
          type: 'messageNode',
          position: { x: 250, y: 200 },
          data: {
            label: 'Text Msg',
            nodeType: 'SEND_TEXT_MESSAGE',
            config: { message: 'Updated message' },
            isConfigured: true,
          },
        },
      ],
      edges: [
        {
          id: 'edge-start-1-action-1',
          source: 'start-1',
          target: 'action-1',
        },
      ],
    })

    // Call saveWorkflow
    await useWorkflowStore.getState().saveWorkflow()

    // Assert PUT was called
    expect(capturedUpdateRequest).not.toBeNull()
    expect(capturedUpdateRequest.method).toBe('PUT')
    expect(capturedUpdateRequest.id).toBe('existing-123')

    // Assert payload shape
    const payload = capturedUpdateRequest.body
    expect(payload).toHaveProperty('wabaId', 'test-waba')
    expect(payload).toHaveProperty('name', 'Updated Flow')
    expect(payload).toHaveProperty('isActive', true)
    expect(payload).toHaveProperty('triggerType', 'MESSAGE_RECEIVED')
    expect(payload).toHaveProperty('actions')
  })

  it('updates browser URL after successful POST (new workflow)', async () => {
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
      nodes: [
        {
          id: 'start-1',
          type: 'startNode',
          position: { x: 250, y: 50 },
          data: {
            label: 'Start',
            nodeType: 'START',
            config: { triggerType: 'KEYWORD_MATCH', keyword: 'test' },
            isConfigured: true,
          },
        },
        {
          id: 'action-1',
          type: 'messageNode',
          position: { x: 250, y: 200 },
          data: {
            label: 'Text Msg',
            nodeType: 'SEND_TEXT_MESSAGE',
            config: { message: 'Test' },
            isConfigured: true,
          },
        },
      ],
      edges: [
        {
          id: 'edge-start-1-action-1',
          source: 'start-1',
          target: 'action-1',
        },
      ],
    })

    await useWorkflowStore.getState().saveWorkflow()

    // Assert pushState was called with the new workflow ID
    expect(pushStateSpy).toHaveBeenCalledWith(
      {},
      '',
      '/flows/new-workflow-123'
    )
  })

  it('does not update URL after successful PUT (existing workflow)', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: 'existing-123',
        name: 'Existing Flow',
        wabaId: 'test-waba',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
      nodes: [
        {
          id: 'start-1',
          type: 'startNode',
          position: { x: 250, y: 50 },
          data: {
            label: 'Start',
            nodeType: 'START',
            config: { triggerType: 'KEYWORD_MATCH', keyword: 'test' },
            isConfigured: true,
          },
        },
        {
          id: 'action-1',
          type: 'messageNode',
          position: { x: 250, y: 200 },
          data: {
            label: 'Text Msg',
            nodeType: 'SEND_TEXT_MESSAGE',
            config: { message: 'Test' },
            isConfigured: true,
          },
        },
      ],
      edges: [
        {
          id: 'edge-start-1-action-1',
          source: 'start-1',
          target: 'action-1',
        },
      ],
    })

    pushStateSpy.mockClear()
    await useWorkflowStore.getState().saveWorkflow()

    // Assert pushState was NOT called for existing workflow
    expect(pushStateSpy).not.toHaveBeenCalled()
  })

  it('clears draft from sessionStorage after successful save', async () => {
    const draftKey = 'flow_draft_new'
    sessionStorage.setItem(draftKey, JSON.stringify({ nodes: [], edges: [], name: 'Draft' }))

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
      nodes: [
        {
          id: 'start-1',
          type: 'startNode',
          position: { x: 250, y: 50 },
          data: {
            label: 'Start',
            nodeType: 'START',
            config: { triggerType: 'KEYWORD_MATCH', keyword: 'test' },
            isConfigured: true,
          },
        },
        {
          id: 'action-1',
          type: 'messageNode',
          position: { x: 250, y: 200 },
          data: {
            label: 'Text Msg',
            nodeType: 'SEND_TEXT_MESSAGE',
            config: { message: 'Test' },
            isConfigured: true,
          },
        },
      ],
      edges: [
        {
          id: 'edge-start-1-action-1',
          source: 'start-1',
          target: 'action-1',
        },
      ],
    })

    expect(sessionStorage.getItem(draftKey)).not.toBeNull()

    await useWorkflowStore.getState().saveWorkflow()

    // Assert draft was removed
    expect(sessionStorage.getItem(draftKey)).toBeNull()
  })
})
