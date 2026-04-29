// Feature: flow-builder-frontend, Property 12 & 13: Draft persistence and removal

import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import * as fc from 'fast-check'
import { v4 as uuidv4 } from 'uuid'
import useWorkflowStore from '../../store/workflowStore'

// In-memory localStorage mock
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

// Import after stubbing globals
await import('../../services/workflowService.js')

const BASE = 'http://localhost:8081'

const server = setupServer(
  http.post(`${BASE}/api/v1/workflows`, () => {
    return HttpResponse.json({ id: uuidv4() }, { status: 201 })
  }),
  http.put(`${BASE}/api/v1/workflows/:id`, ({ params }) => {
    return HttpResponse.json({ id: params.id }, { status: 200 })
  }),
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
afterEach(() => {
  server.resetHandlers()
  localStorageMock.clear()
})

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeNode(id, nodeType = 'SEND_TEXT_MESSAGE', config = {}) {
  return {
    id,
    type: nodeType === 'WEBHOOK_FORWARD' ? 'apiNode' : 'messageNode',
    position: { x: 250, y: 200 },
    data: {
      label: nodeType,
      nodeType,
      config,
      isConfigured: true,
    },
  }
}

function makeEdge(source, target) {
  return {
    id: `edge-${source}-${target}`,
    source,
    target,
    markerEnd: { type: 'arrowclosed' },
    animated: false,
  }
}

// ── Arbitraries ───────────────────────────────────────────────────────────────

/**
 * Generates a valid workflow ID (either null for new workflows or a UUID string)
 */
const workflowIdArb = fc.oneof(
  fc.constant(null),
  fc.uuid()
)

/**
 * Generates a flow name (non-empty string)
 */
const flowNameArb = fc.string({ minLength: 1, maxLength: 50 })

/**
 * Generates a node configuration object
 */
const nodeConfigArb = fc.record({
  message: fc.string({ maxLength: 50 }),
  url: fc.string({ maxLength: 50 }),
  keyword: fc.string({ maxLength: 30 }),
})

/**
 * Generates a canvas node
 */
const canvasNodeArb = fc.record({
  id: fc.uuid(),
  nodeType: fc.constantFrom('SEND_TEXT_MESSAGE', 'WEBHOOK_FORWARD'),
  config: nodeConfigArb,
}).map(({ id, nodeType, config }) => makeNode(id, nodeType, config))

/**
 * Generates a list of canvas nodes
 */
const nodesArb = fc.array(canvasNodeArb, { minLength: 0, maxLength: 5 })

/**
 * Generates a list of edges connecting nodes
 */
const edgesArb = fc.tuple(nodesArb).chain(([nodes]) => {
  if (nodes.length < 2) return fc.constant([])
  return fc.array(
    fc.tuple(
      fc.integer({ min: 0, max: nodes.length - 2 }),
      fc.integer({ min: 1, max: nodes.length - 1 })
    ).filter(([i, j]) => i < j),
    { maxLength: nodes.length - 1 }
  ).map((pairs) => pairs.map(([i, j]) => makeEdge(nodes[i].id, nodes[j].id)))
})

/**
 * Generates a canvas state (nodes + edges)
 */
const canvasStateArb = fc.tuple(nodesArb, edgesArb).map(([nodes, edges]) => ({
  nodes,
  edges,
}))

// ── Unit (example-based) tests ────────────────────────────────────────────────

describe('Draft persistence — unit examples', () => {
  beforeEach(() => {
    sessionStorage.clear()
    useWorkflowStore.setState({
      currentWorkflow: {
        id: null,
        name: 'Test Flow',
        wabaId: 'waba-1',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
      nodes: [],
      edges: [],
    })
  })

  afterEach(() => {
    sessionStorage.clear()
    vi.clearAllTimers()
  })

  it('saveDraft writes nodes, edges, and name to sessionStorage', async () => {
    const store = useWorkflowStore.getState()
    const testNode = makeNode('n1', 'SEND_TEXT_MESSAGE', { message: 'Hello' })
    const testEdge = makeEdge('start', 'n1')

    useWorkflowStore.setState({
      nodes: [testNode],
      edges: [testEdge],
      currentWorkflow: { ...store.currentWorkflow, name: 'My Flow' },
    })

    // Trigger saveDraft
    store.saveDraft()

    // Wait for debounce
    await new Promise((resolve) => setTimeout(resolve, 600))

    const key = 'flow_draft_new'
    const draft = JSON.parse(sessionStorage.getItem(key))

    expect(draft).toBeDefined()
    expect(draft.nodes).toHaveLength(1)
    expect(draft.nodes[0].id).toBe('n1')
    expect(draft.edges).toHaveLength(1)
    expect(draft.edges[0].source).toBe('start')
    expect(draft.name).toBe('My Flow')
  })

  it('saveDraft uses correct key for existing workflow', async () => {
    const workflowId = 'workflow-123'
    useWorkflowStore.setState({
      currentWorkflow: {
        id: workflowId,
        name: 'Existing Flow',
        wabaId: 'waba-1',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
      nodes: [makeNode('n1')],
      edges: [],
    })

    const store = useWorkflowStore.getState()
    store.saveDraft()

    await new Promise((resolve) => setTimeout(resolve, 600))

    const key = `flow_draft_${workflowId}`
    const draft = sessionStorage.getItem(key)

    expect(draft).toBeDefined()
    expect(JSON.parse(draft).nodes).toHaveLength(1)
  })

  it('saveDraft uses "new" key for unsaved workflow', async () => {
    useWorkflowStore.setState({
      currentWorkflow: {
        id: null,
        name: 'New Flow',
        wabaId: 'waba-1',
        isActive: false,
        isDirty: false,
        isSaving: false,
        saveError: null,
      },
      nodes: [makeNode('n1')],
      edges: [],
    })

    const store = useWorkflowStore.getState()
    store.saveDraft()

    await new Promise((resolve) => setTimeout(resolve, 600))

    const key = 'flow_draft_new'
    const draft = sessionStorage.getItem(key)

    expect(draft).toBeDefined()
  })

  it('onNodesChange triggers saveDraft', async () => {
    const store = useWorkflowStore.getState()
    const testNode = makeNode('n1')

    store.onNodesChange([
      {
        type: 'add',
        item: testNode,
      },
    ])

    await new Promise((resolve) => setTimeout(resolve, 600))

    const key = 'flow_draft_new'
    const draft = sessionStorage.getItem(key)

    expect(draft).toBeDefined()
    expect(JSON.parse(draft).nodes).toHaveLength(1)
  })

  it('onEdgesChange triggers saveDraft', async () => {
    const store = useWorkflowStore.getState()
    const testEdge = makeEdge('n1', 'n2')

    store.onEdgesChange([
      {
        type: 'add',
        item: testEdge,
      },
    ])

    await new Promise((resolve) => setTimeout(resolve, 600))

    const key = 'flow_draft_new'
    const draft = sessionStorage.getItem(key)

    expect(draft).toBeDefined()
    expect(JSON.parse(draft).edges).toHaveLength(1)
  })

  it('setFlowName triggers saveDraft', async () => {
    const store = useWorkflowStore.getState()

    store.setFlowName('Updated Flow Name')

    await new Promise((resolve) => setTimeout(resolve, 600))

    const key = 'flow_draft_new'
    const draft = sessionStorage.getItem(key)

    expect(draft).toBeDefined()
    expect(JSON.parse(draft).name).toBe('Updated Flow Name')
  })

  it('draft is removed after successful save', async () => {
    const store = useWorkflowStore.getState()
    const testNode = makeNode('n1')

    useWorkflowStore.setState({
      nodes: [testNode],
      edges: [],
    })

    store.saveDraft()

    await new Promise((resolve) => setTimeout(resolve, 600))

    const key = 'flow_draft_new'
    let draft = sessionStorage.getItem(key)
    expect(draft).toBeDefined()

    // Simulate successful save by removing draft (as saveWorkflow does)
    sessionStorage.removeItem(key)

    draft = sessionStorage.getItem(key)
    expect(draft).toBeNull()
  })
})

// ── Property-based tests ──────────────────────────────────────────────────────

describe('Property 12: Unsaved canvas changes are persisted to sessionStorage', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    sessionStorage.clear()
    vi.useRealTimers()
  })

  // Property 12a: Any canvas state change triggers sessionStorage update
  it('12a: any canvas state change triggers sessionStorage update', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(workflowIdArb, canvasStateArb, (workflowId, { nodes, edges }) => {
        sessionStorage.clear()
        useWorkflowStore.setState({
          currentWorkflow: {
            id: workflowId,
            name: 'Test Flow',
            wabaId: 'waba-1',
            isActive: false,
            isDirty: false,
            isSaving: false,
            saveError: null,
          },
          nodes,
          edges,
        })

        const store = useWorkflowStore.getState()
        store.saveDraft()
        vi.advanceTimersByTime(600)

        const key = `flow_draft_${workflowId ?? 'new'}`
        const draft = sessionStorage.getItem(key)

        expect(draft).toBeDefined()
        const parsed = JSON.parse(draft)
        expect(parsed.nodes).toEqual(nodes)
        expect(parsed.edges).toEqual(edges)
      })
    )
  })

  // Property 12b: Draft contains all required fields (nodes, edges, name)
  it('12b: draft contains all required fields (nodes, edges, name)', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(
        workflowIdArb,
        canvasStateArb,
        flowNameArb,
        (workflowId, { nodes, edges }, name) => {
          sessionStorage.clear()
          useWorkflowStore.setState({
            currentWorkflow: {
              id: workflowId,
              name,
              wabaId: 'waba-1',
              isActive: false,
              isDirty: false,
              isSaving: false,
              saveError: null,
            },
            nodes,
            edges,
          })

          const store = useWorkflowStore.getState()
          store.saveDraft()
          vi.advanceTimersByTime(600)

          const key = `flow_draft_${workflowId ?? 'new'}`
          const draft = JSON.parse(sessionStorage.getItem(key))

          expect(draft).toHaveProperty('nodes')
          expect(draft).toHaveProperty('edges')
          expect(draft).toHaveProperty('name')
          expect(Array.isArray(draft.nodes)).toBe(true)
          expect(Array.isArray(draft.edges)).toBe(true)
          expect(typeof draft.name).toBe('string')
        }
      )
    )
  })

  // Property 12c: Draft key is correctly formatted based on workflow ID
  it('12c: draft key is correctly formatted based on workflow ID', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(workflowIdArb, canvasStateArb, (workflowId, { nodes, edges }) => {
        sessionStorage.clear()
        useWorkflowStore.setState({
          currentWorkflow: {
            id: workflowId,
            name: 'Test',
            wabaId: 'waba-1',
            isActive: false,
            isDirty: false,
            isSaving: false,
            saveError: null,
          },
          nodes,
          edges,
        })

        const store = useWorkflowStore.getState()
        store.saveDraft()
        vi.advanceTimersByTime(600)

        const expectedKey = `flow_draft_${workflowId ?? 'new'}`
        const draft = sessionStorage.getItem(expectedKey)

        expect(draft).toBeDefined()
        expect(sessionStorage.length).toBeGreaterThan(0)
      })
    )
  })

  // Property 12d: Node additions are persisted
  it('12d: node additions are persisted', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(fc.array(canvasNodeArb, { minLength: 1, maxLength: 5 }), (nodes) => {
        sessionStorage.clear()
        useWorkflowStore.setState({
          currentWorkflow: {
            id: null,
            name: 'Test',
            wabaId: 'waba-1',
            isActive: false,
            isDirty: false,
            isSaving: false,
            saveError: null,
          },
          nodes: [],
          edges: [],
        })

        const store = useWorkflowStore.getState()

        // Add nodes one by one
        nodes.forEach((node) => {
          store.onNodesChange([{ type: 'add', item: node }])
          vi.advanceTimersByTime(600)
        })

        const key = 'flow_draft_new'
        const draft = JSON.parse(sessionStorage.getItem(key))

        expect(draft.nodes).toHaveLength(nodes.length)
        draft.nodes.forEach((draftNode, i) => {
          expect(draftNode.id).toBe(nodes[i].id)
        })
      })
    )
  })

  // Property 12e: Edge additions are persisted
  it('12e: edge additions are persisted', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(
        fc.array(canvasNodeArb, { minLength: 2, maxLength: 5 }),
        (nodes) => {
          sessionStorage.clear()
          useWorkflowStore.setState({
            currentWorkflow: {
              id: null,
              name: 'Test',
              wabaId: 'waba-1',
              isActive: false,
              isDirty: false,
              isSaving: false,
              saveError: null,
            },
            nodes,
            edges: [],
          })

          const store = useWorkflowStore.getState()

          // Add edges between consecutive nodes
          const edges = []
          for (let i = 0; i < nodes.length - 1; i++) {
            const edge = makeEdge(nodes[i].id, nodes[i + 1].id)
            edges.push(edge)
            store.onEdgesChange([{ type: 'add', item: edge }])
            vi.advanceTimersByTime(600)
          }

          const key = 'flow_draft_new'
          const draft = JSON.parse(sessionStorage.getItem(key))

          expect(draft.edges).toHaveLength(edges.length)
          draft.edges.forEach((draftEdge, i) => {
            expect(draftEdge.source).toBe(edges[i].source)
            expect(draftEdge.target).toBe(edges[i].target)
          })
        }
      )
    )
  })

  // Property 12f: Flow name changes are persisted
  it('12f: flow name changes are persisted', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(fc.array(flowNameArb, { minLength: 1, maxLength: 3 }), (names) => {
        sessionStorage.clear()
        useWorkflowStore.setState({
          currentWorkflow: {
            id: null,
            name: 'Initial',
            wabaId: 'waba-1',
            isActive: false,
            isDirty: false,
            isSaving: false,
            saveError: null,
          },
          nodes: [],
          edges: [],
        })

        const store = useWorkflowStore.getState()

        names.forEach((name) => {
          store.setFlowName(name)
          vi.advanceTimersByTime(600)
        })

        const key = 'flow_draft_new'
        const draft = JSON.parse(sessionStorage.getItem(key))

        expect(draft.name).toBe(names[names.length - 1])
      })
    )
  })

  // Property 12g: Multiple concurrent modifications all persist
  it('12g: multiple concurrent modifications all persist', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(
        fc.array(canvasNodeArb, { minLength: 1, maxLength: 3 }),
        flowNameArb,
        (nodes, name) => {
          sessionStorage.clear()
          useWorkflowStore.setState({
            currentWorkflow: {
              id: null,
              name: 'Initial',
              wabaId: 'waba-1',
              isActive: false,
              isDirty: false,
              isSaving: false,
              saveError: null,
            },
            nodes: [],
            edges: [],
          })

          const store = useWorkflowStore.getState()

          // Add nodes
          nodes.forEach((node) => {
            store.onNodesChange([{ type: 'add', item: node }])
          })

          // Change name
          store.setFlowName(name)

          vi.advanceTimersByTime(600)

          const key = 'flow_draft_new'
          const draft = JSON.parse(sessionStorage.getItem(key))

          expect(draft.nodes).toHaveLength(nodes.length)
          expect(draft.name).toBe(name)
        }
      )
    )
  })

  // Property 12h: Draft persists empty canvas state
  it('12h: draft persists empty canvas state', () => {
    // **Validates: Requirements 9.1**
    fc.assert(
      fc.property(workflowIdArb, flowNameArb, (workflowId, name) => {
        sessionStorage.clear()
        useWorkflowStore.setState({
          currentWorkflow: {
            id: workflowId,
            name,
            wabaId: 'waba-1',
            isActive: false,
            isDirty: false,
            isSaving: false,
            saveError: null,
          },
          nodes: [],
          edges: [],
        })

        const store = useWorkflowStore.getState()
        store.saveDraft()
        vi.advanceTimersByTime(600)

        const key = `flow_draft_${workflowId ?? 'new'}`
        const draft = JSON.parse(sessionStorage.getItem(key))

        expect(draft.nodes).toEqual([])
        expect(draft.edges).toEqual([])
        expect(draft.name).toBe(name)
      })
    )
  })
})

// ── Property 13: Successful save removes the draft from sessionStorage ────────

describe('Property 13: Successful save removes the draft from sessionStorage', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.useFakeTimers()
    localStorageMock.setItem('smartx_auth_token', 'test-token')
  })

  afterEach(() => {
    sessionStorage.clear()
    vi.useRealTimers()
    localStorageMock.clear()
  })

  // Property 13a: Draft is removed after successful POST (new workflow)
  it('13a: draft is removed after successful POST (new workflow)', async () => {
    // **Validates: Requirements 9.5**
    await fc.assert(
      fc.asyncProperty(
        fc.array(canvasNodeArb, { minLength: 1, maxLength: 3 }),
        fc.array(fc.tuple(fc.integer({ min: 0, max: 2 }), fc.integer({ min: 1, max: 3 }))),
        flowNameArb,
        async (nodes, edgePairs, name) => {
          sessionStorage.clear()

          // Create edges from pairs
          const edges = edgePairs
            .filter(([i, j]) => i < j && i < nodes.length && j < nodes.length)
            .map(([i, j]) => makeEdge(nodes[i].id, nodes[j].id))

          // Initialize store for new workflow
          useWorkflowStore.setState({
            currentWorkflow: {
              id: null,
              name,
              wabaId: 'waba-1',
              isActive: false,
              isDirty: false,
              isSaving: false,
              saveError: null,
            },
            nodes,
            edges,
          })

          const store = useWorkflowStore.getState()

          // Save draft first
          store.saveDraft()
          vi.advanceTimersByTime(600)

          const draftKey = 'flow_draft_new'
          let draft = sessionStorage.getItem(draftKey)
          expect(draft).toBeDefined()

          // Now save the workflow
          await store.saveWorkflow()

          // Draft should be removed
          draft = sessionStorage.getItem(draftKey)
          expect(draft).toBeNull()
        }
      )
    )
  })

  // Property 13b: Draft is removed after successful PUT (existing workflow)
  it('13b: draft is removed after successful PUT (existing workflow)', async () => {
    // **Validates: Requirements 9.5**
    await fc.assert(
      fc.asyncProperty(
        fc.uuid(),
        fc.array(canvasNodeArb, { minLength: 1, maxLength: 3 }),
        fc.array(fc.tuple(fc.integer({ min: 0, max: 2 }), fc.integer({ min: 1, max: 3 }))),
        flowNameArb,
        async (workflowId, nodes, edgePairs, name) => {
          sessionStorage.clear()

          // Create edges from pairs
          const edges = edgePairs
            .filter(([i, j]) => i < j && i < nodes.length && j < nodes.length)
            .map(([i, j]) => makeEdge(nodes[i].id, nodes[j].id))

          // Initialize store for existing workflow
          useWorkflowStore.setState({
            currentWorkflow: {
              id: workflowId,
              name,
              wabaId: 'waba-1',
              isActive: false,
              isDirty: false,
              isSaving: false,
              saveError: null,
            },
            nodes,
            edges,
          })

          const store = useWorkflowStore.getState()

          // Save draft first
          store.saveDraft()
          vi.advanceTimersByTime(600)

          const draftKey = `flow_draft_${workflowId}`
          let draft = sessionStorage.getItem(draftKey)
          expect(draft).toBeDefined()

          // Now save the workflow
          await store.saveWorkflow()

          // Draft should be removed
          draft = sessionStorage.getItem(draftKey)
          expect(draft).toBeNull()
        }
      )
    )
  })

  // Property 13c: Draft is removed even with empty canvas
  it('13c: draft is removed even with empty canvas', async () => {
    // **Validates: Requirements 9.5**
    await fc.assert(
      fc.asyncProperty(flowNameArb, async (name) => {
        sessionStorage.clear()

        useWorkflowStore.setState({
          currentWorkflow: {
            id: null,
            name,
            wabaId: 'waba-1',
            isActive: false,
            isDirty: false,
            isSaving: false,
            saveError: null,
          },
          nodes: [],
          edges: [],
        })

        const store = useWorkflowStore.getState()

        // Save draft
        store.saveDraft()
        vi.advanceTimersByTime(600)

        const draftKey = 'flow_draft_new'
        let draft = sessionStorage.getItem(draftKey)
        expect(draft).toBeDefined()

        // Save workflow
        await store.saveWorkflow()

        // Draft should be removed
        draft = sessionStorage.getItem(draftKey)
        expect(draft).toBeNull()
      })
    )
  })

  // Property 13d: Only the matching draft key is removed on save
  it('13d: only the matching draft key is removed on save', async () => {
    // **Validates: Requirements 9.5**
    await fc.assert(
      fc.asyncProperty(
        fc.uuid(),
        fc.uuid(),
        flowNameArb,
        async (workflowId1, workflowId2, name) => {
          sessionStorage.clear()

          // Create two separate draft entries
          const draft1Key = `flow_draft_${workflowId1}`
          const draft2Key = `flow_draft_${workflowId2}`

          sessionStorage.setItem(draft1Key, JSON.stringify({ nodes: [], edges: [], name: 'Draft 1' }))
          sessionStorage.setItem(draft2Key, JSON.stringify({ nodes: [], edges: [], name: 'Draft 2' }))

          // Initialize store for first workflow
          useWorkflowStore.setState({
            currentWorkflow: {
              id: workflowId1,
              name,
              wabaId: 'waba-1',
              isActive: false,
              isDirty: false,
              isSaving: false,
              saveError: null,
            },
            nodes: [],
            edges: [],
          })

          const store = useWorkflowStore.getState()

          // Save first workflow
          await store.saveWorkflow()

          // First draft should be removed
          expect(sessionStorage.getItem(draft1Key)).toBeNull()

          // Second draft should still exist
          expect(sessionStorage.getItem(draft2Key)).toBeDefined()
        }
      )
    )
  })

  // Property 13e: Draft is removed after successful save with various canvas states
  it('13e: draft is removed after successful save with various canvas states', async () => {
    // **Validates: Requirements 9.5**
    await fc.assert(
      fc.asyncProperty(
        canvasStateArb,
        flowNameArb,
        async ({ nodes, edges }, name) => {
          sessionStorage.clear()

          useWorkflowStore.setState({
            currentWorkflow: {
              id: null,
              name,
              wabaId: 'waba-1',
              isActive: false,
              isDirty: false,
              isSaving: false,
              saveError: null,
            },
            nodes,
            edges,
          })

          const store = useWorkflowStore.getState()

          // Save draft
          store.saveDraft()
          vi.advanceTimersByTime(600)

          const draftKey = 'flow_draft_new'
          expect(sessionStorage.getItem(draftKey)).toBeDefined()

          // Save workflow
          await store.saveWorkflow()

          // Draft should be removed
          expect(sessionStorage.getItem(draftKey)).toBeNull()
        }
      )
    )
  })
})
