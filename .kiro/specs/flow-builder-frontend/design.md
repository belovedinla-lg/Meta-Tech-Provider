# Design Document: Flow Builder Frontend

## Overview

The Flow Builder Frontend is a standalone React SPA that gives SmartX admin users a visual, node-based workflow editor for WhatsApp automation. It lives in a `frontend/` directory at the workspace root and communicates with the existing Spring Boot backend at `localhost:8081` (configurable via `VITE_API_BASE_URL`).

The application has two primary surfaces:
1. **Workflow List** — a dashboard showing all workflows for the authenticated WABA, with create/navigate actions.
2. **Flow Builder Canvas** — a drag-and-drop node editor built on React Flow, where users compose trigger + action sequences that serialize to the backend's workflow model.

Authentication is JWT-based: the token is read from `localStorage` under `smartx_auth_token` and attached as a `Bearer` header on every API call. The frontend is a guest in the backend's domain — it does not own auth, it only consumes it.

---

## Architecture

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Browser (React SPA)                       │
│                                                                   │
│  ┌──────────────┐   ┌──────────────────────────────────────────┐ │
│  │  React Router│   │              Zustand Store               │ │
│  │  v6 Routes   │──▶│  workflowStore (workflows, canvas state) │ │
│  └──────────────┘   └──────────────────────────────────────────┘ │
│         │                          │                              │
│         ▼                          ▼                              │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │                         Pages                                │ │
│  │  WorkflowList.jsx          FlowBuilder.jsx                   │ │
│  └──────────────────────────────────────────────────────────────┘ │
│         │                          │                              │
│         ▼                          ▼                              │
│  ┌──────────────┐   ┌──────────────────────────────────────────┐ │
│  │  Components  │   │              React Flow Canvas           │ │
│  │  WorkflowCard│   │  FlowCanvas + NodeTypes + Sidebar        │ │
│  │  Toolbar     │   │  NodeConfigModal                         │ │
│  └──────────────┘   └──────────────────────────────────────────┘ │
│                                    │                              │
│                                    ▼                              │
│                    ┌───────────────────────────┐                  │
│                    │     workflowService.js     │                  │
│                    │  (Axios + JWT interceptor) │                  │
│                    └───────────────────────────┘                  │
│                                    │                              │
└────────────────────────────────────┼──────────────────────────────┘
                                     │ HTTP (Bearer JWT)
                                     ▼
                    ┌───────────────────────────┐
                    │  Spring Boot API :8081     │
                    │  /api/v1/workflows         │
                    └───────────────────────────┘
```

### Technology Stack

| Concern | Library |
|---|---|
| UI framework | React 18 + Vite |
| Canvas | React Flow v11 (`@xyflow/react`) |
| Styling | Tailwind CSS v3 |
| State | Zustand v4 |
| HTTP | Axios v1 |
| Routing | React Router v6 |
| Node IDs | `uuid` v9 |

---

## Components and Interfaces

### Routing Structure

```
/                        → redirect to /flows
/flows                   → WorkflowList.jsx
/flows/new               → FlowBuilder.jsx (blank canvas)
/flows/:id               → FlowBuilder.jsx (pre-loaded workflow)
/login                   → Login.jsx (redirect target for unauthenticated users)
*                        → 404 page
```

React Router v6 `<BrowserRouter>` wraps the app. A `ProtectedRoute` wrapper component checks for the JWT in `localStorage` before rendering any `/flows` route; if absent, it redirects to `/login`.

### Component Tree

```
App.jsx
├── BrowserRouter
│   ├── ProtectedRoute
│   │   ├── /flows → WorkflowList.jsx
│   │   │   └── WorkflowCard.jsx (×N)
│   │   ├── /flows/new → FlowBuilder.jsx
│   │   │   ├── Toolbar.jsx
│   │   │   ├── NodePanel.jsx (sidebar)
│   │   │   ├── FlowCanvas.jsx
│   │   │   │   ├── StartNode.jsx
│   │   │   │   ├── MessageNode.jsx
│   │   │   │   ├── ConditionNode.jsx
│   │   │   │   └── APINode.jsx
│   │   │   └── NodeConfigModal.jsx
│   │   └── /flows/:id → FlowBuilder.jsx (same tree)
│   └── /login → LoginRedirect.jsx
```

### Component Interfaces

#### `WorkflowCard.jsx`
```jsx
// Props
{
  workflow: {
    id: string,
    name: string,
    triggerType: 'KEYWORD_MATCH' | 'MESSAGE_RECEIVED' | 'ACCOUNT_STATUS_CHANGE',
    isActive: boolean,
    updatedAt: string  // ISO timestamp
  },
  onClick: (id: string) => void
}
```

#### `Toolbar.jsx`
```jsx
// Reads from workflowStore; no props needed
// Dispatches: setFlowName, toggleActive, saveWorkflow, deleteWorkflow
```

#### `NodePanel.jsx` (Sidebar)
```jsx
// No props — reads node type registry
// Emits: HTML5 drag events with dataTransfer.setData('nodeType', type)
// Collapsible state managed locally with useState
```

#### `FlowCanvas.jsx`
```jsx
// Reads nodes/edges from workflowStore
// Dispatches: addNode, removeNode, updateNodeData, addEdge, removeEdge
// Handles: onDrop, onDragOver, onConnect, onNodeDoubleClick
```

#### Custom Node Components (`StartNode`, `MessageNode`, `ConditionNode`, `APINode`)
```jsx
// Props injected by React Flow:
{
  id: string,
  data: {
    label: string,
    nodeType: string,
    config: object,       // type-specific config fields
    isConfigured: boolean
  },
  selected: boolean
}
// Each renders: type label, config icon button, source/target Handles
```

#### `NodeConfigModal.jsx`
```jsx
// Props
{
  node: FlowNode | null,   // null = closed
  onSave: (nodeId: string, config: object) => void,
  onClose: () => void
}
// Renders different form fields based on node.data.nodeType
```

---

## Data Models

### Canvas Node Shape (React Flow node)

```js
{
  id: string,              // uuid v4
  type: 'startNode' | 'messageNode' | 'conditionNode' | 'apiNode',
  position: { x: number, y: number },
  data: {
    label: string,         // display label, updated on config save
    nodeType: string,      // logical type: 'START', 'SEND_TEXT_MESSAGE', etc.
    config: {
      // START / KEYWORD_MATCH
      keyword?: string,
      triggerType?: 'KEYWORD_MATCH' | 'MESSAGE_RECEIVED' | 'ACCOUNT_STATUS_CHANGE',

      // SEND_TEXT_MESSAGE
      message?: string,

      // SEND_TEMPLATE_MESSAGE
      templateName?: string,
      languageCode?: string,

      // WEBHOOK_FORWARD
      url?: string,

      // CONDITION (visual only)
      conditionLabel?: string
    },
    isConfigured: boolean
  }
}
```

### Canvas Edge Shape (React Flow edge)

```js
{
  id: string,              // `edge-${sourceId}-${targetId}`
  source: string,          // node id
  target: string,          // node id
  markerEnd: { type: MarkerType.ArrowClosed },
  animated: false
}
```

### Zustand Store Shape

```js
// workflowStore.js
{
  // ── Workflow list state ──────────────────────────────────────
  workflows: Workflow[],
  workflowsLoading: boolean,
  workflowsError: string | null,

  // ── Active editor state ──────────────────────────────────────
  currentWorkflow: {
    id: string | null,       // null for new unsaved workflows
    name: string,
    wabaId: string,
    isActive: boolean,
    isDirty: boolean,        // true when unsaved changes exist
    isSaving: boolean,
    saveError: string | null
  },

  // ── Canvas state (owned by React Flow, mirrored here) ────────
  nodes: FlowNode[],
  edges: FlowEdge[],

  // ── Modal state ──────────────────────────────────────────────
  configModalNode: FlowNode | null,   // null = closed

  // ── Actions ──────────────────────────────────────────────────
  // List
  fetchWorkflows: () => Promise<void>,
  
  // Editor lifecycle
  initNewWorkflow: (wabaId: string) => void,
  loadWorkflow: (id: string) => Promise<void>,
  setFlowName: (name: string) => void,
  
  // Canvas mutations
  onNodesChange: (changes: NodeChange[]) => void,   // React Flow callback
  onEdgesChange: (changes: EdgeChange[]) => void,   // React Flow callback
  onConnect: (connection: Connection) => void,       // React Flow callback
  addNode: (nodeType: string, position: XYPosition) => void,
  openConfigModal: (nodeId: string) => void,
  closeConfigModal: () => void,
  saveNodeConfig: (nodeId: string, config: object) => void,
  
  // Persistence
  saveWorkflow: () => Promise<void>,
  deleteWorkflow: () => Promise<void>,
  toggleActive: () => Promise<void>,
  
  // Draft
  saveDraft: () => void,
  restoreDraft: () => void,
  discardDraft: () => void
}
```

### Backend Workflow Model (API contract)

```js
// POST/PUT /api/v1/workflows request body
{
  wabaId: string,
  name: string,
  triggerType: 'KEYWORD_MATCH' | 'MESSAGE_RECEIVED' | 'ACCOUNT_STATUS_CHANGE',
  triggerConfig: object,   // e.g. { keyword: "hello" } or {}
  actions: [
    { type: 'SEND_TEXT_MESSAGE', message: string },
    { type: 'SEND_TEMPLATE_MESSAGE', templateName: string, languageCode: string },
    { type: 'WEBHOOK_FORWARD', url: string }
  ],
  isActive: boolean
}
```

---

## Canvas Serialization / Deserialization

This is the core mapping layer between the visual canvas and the backend's flat workflow model.

### Serialization (Canvas → API)

The canvas is a directed graph. The backend expects a flat ordered `actions` array. Serialization performs a **depth-first traversal** starting from the single `START` node, collecting action nodes in visit order.

```
serializeCanvas(nodes, edges) → WorkflowPayload

Algorithm:
1. Find the node where data.nodeType === 'START' → triggerNode
2. Extract triggerType and triggerConfig from triggerNode.data.config
3. Build adjacency list: Map<nodeId, nodeId[]> from edges (source → [targets])
4. DFS from triggerNode.id, skipping the trigger node itself
5. For each visited action node, map data.nodeType + data.config → action object:
   - 'SEND_TEXT_MESSAGE' → { type: 'SEND_TEXT_MESSAGE', message: config.message }
   - 'SEND_TEMPLATE_MESSAGE' → { type: 'SEND_TEMPLATE_MESSAGE', templateName: ..., languageCode: ... }
   - 'WEBHOOK_FORWARD' → { type: 'WEBHOOK_FORWARD', url: config.url }
   - 'CONDITION' → skipped (visual only, not sent to backend)
6. Return { wabaId, name, triggerType, triggerConfig, actions, isActive }
```

### Deserialization (API → Canvas)

When loading an existing workflow, the flat `actions` array is converted back into nodes and edges laid out in a vertical chain.

```
deserializeWorkflow(workflow) → { nodes, edges }

Algorithm:
1. Create START node at position { x: 250, y: 50 } from triggerType + triggerConfig
2. For each action in workflow.actions (index i):
   a. Create action node at position { x: 250, y: 50 + (i+1) * 150 }
   b. Map action.type → React Flow node type:
      - 'SEND_TEXT_MESSAGE' → type: 'messageNode', nodeType: 'SEND_TEXT_MESSAGE'
      - 'SEND_TEMPLATE_MESSAGE' → type: 'messageNode', nodeType: 'SEND_TEMPLATE_MESSAGE'
      - 'WEBHOOK_FORWARD' → type: 'apiNode', nodeType: 'WEBHOOK_FORWARD'
   c. Populate data.config from action fields
   d. Set data.isConfigured = true
3. Create edges: START → action[0] → action[1] → ... (linear chain)
4. Return { nodes, edges }
```

### Node Type Registry

A central registry maps logical node types to React Flow component types and display metadata:

```js
// src/components/flow/nodeTypeRegistry.js
export const NODE_TYPE_REGISTRY = {
  START:                  { component: 'startNode',   label: 'Start',    isTrigger: true  },
  SEND_TEXT_MESSAGE:      { component: 'messageNode', label: 'Text Msg', isTrigger: false },
  SEND_TEMPLATE_MESSAGE:  { component: 'messageNode', label: 'Template', isTrigger: false },
  WEBHOOK_FORWARD:        { component: 'apiNode',     label: 'Webhook',  isTrigger: false },
  CONDITION:              { component: 'conditionNode', label: 'Condition', isTrigger: false }
}

// React Flow nodeTypes map (passed to <ReactFlow nodeTypes={...}>)
export const REACT_FLOW_NODE_TYPES = {
  startNode:     StartNode,
  messageNode:   MessageNode,
  conditionNode: ConditionNode,
  apiNode:       APINode
}
```

---

## API Service Layer

### Axios Instance Configuration

```js
// src/services/workflowService.js

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8081',
  headers: { 'Content-Type': 'application/json' }
})

// Request interceptor: attach JWT
api.interceptors.request.use(config => {
  const token = localStorage.getItem('smartx_auth_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Response interceptor: handle 401 → clear token + redirect
api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) {
      localStorage.removeItem('smartx_auth_token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)
```

### Service Functions

```js
export const workflowService = {
  getAll:         ()         => api.get('/api/v1/workflows'),
  getById:        (id)       => api.get(`/api/v1/workflows/${id}`),
  create:         (payload)  => api.post('/api/v1/workflows', payload),
  update:         (id, payload) => api.put(`/api/v1/workflows/${id}`, payload),
  updateStatus:   (id, isActive) => api.patch(`/api/v1/workflows/${id}/status`, { isActive }),
  delete:         (id)       => api.delete(`/api/v1/workflows/${id}`)
}
```

---

## State Management Design

### Store Slices (logical grouping within single Zustand store)

The store is a single `create()` call but logically divided into three slices:

**1. Workflow List Slice** — manages the `/flows` dashboard state.
- `fetchWorkflows()` calls `workflowService.getAll()`, sets `workflows`, handles loading/error states.

**2. Editor Slice** — manages the active flow being edited.
- `initNewWorkflow(wabaId)` resets canvas to empty state with a default START node.
- `loadWorkflow(id)` fetches from API, calls `deserializeWorkflow()`, populates `nodes`/`edges`.
- `saveWorkflow()` calls `serializeCanvas()`, then POST or PUT depending on whether `currentWorkflow.id` is null.
- `toggleActive()` calls `updateStatus`, reverts on failure.
- `isDirty` is set to `true` on any `onNodesChange`, `onEdgesChange`, or `setFlowName` call; reset to `false` on successful save.

**3. Canvas Slice** — wraps React Flow's `applyNodeChanges` / `applyEdgeChanges`.
- `onNodesChange` and `onEdgesChange` use React Flow's helpers and also trigger `saveDraft()`.
- `onConnect` validates: no cycles (DFS check), no same-type consecutive action nodes, then calls `addEdge`.
- `addNode` generates a UUID, creates the node object from the registry, appends to `nodes`.

### Draft Persistence

```js
// Draft key: `flow_draft_new` for unsaved, `flow_draft_{id}` for existing
saveDraft() {
  const key = `flow_draft_${currentWorkflow.id ?? 'new'}`
  sessionStorage.setItem(key, JSON.stringify({ nodes, edges, name: currentWorkflow.name }))
}

restoreDraft() {
  const key = `flow_draft_${currentWorkflow.id ?? 'new'}`
  const draft = JSON.parse(sessionStorage.getItem(key))
  // set nodes, edges, name from draft
  sessionStorage.removeItem(key)
}

discardDraft() {
  sessionStorage.removeItem(`flow_draft_${currentWorkflow.id ?? 'new'}`)
  // reload from API (or reset if new)
}
```

`saveDraft()` is called inside `onNodesChange`, `onEdgesChange`, and `setFlowName` — debounced 500ms to avoid excessive writes.

---

## Error Handling

| Scenario | Behavior |
|---|---|
| JWT absent on page load | `ProtectedRoute` redirects to `/login` before any API call |
| API returns 401 | Axios interceptor clears token, redirects to `/login` |
| API returns 403 | Display `AccessDenied` component inline (no redirect) |
| API returns 400 on save | Display validation message from `error.response.data.message` |
| API returns other 4xx/5xx | Display toast: `"Error {status}: Something went wrong"` |
| Network error (no response) | Display toast: `"Network error. Please check your connection."` |
| Toggle active fails | Revert toggle state in store, display error toast |
| Delete returns 404 | Display `"Workflow not found"` toast, navigate to `/flows` |
| Drop second trigger node | Inline canvas message: `"Only one trigger node is allowed"` |
| Connect creates cycle | `onConnect` returns early, no edge added |
| Required config field empty | Field-level error in `NodeConfigModal`, modal stays open |
| Empty flow name on blur | Restore previous name, show inline error `"Flow name is required"` |

All toast notifications use a lightweight toast utility (e.g., `react-hot-toast`) with auto-dismiss after 4 seconds.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property Reflection

Before listing properties, redundancy is eliminated:

- 3.5 (HTTPS URL validation) and 3.6 (required field validation) can be combined: both test that invalid config inputs are rejected. However, they test different conditions (format vs. presence), so they remain separate.
- 6.4 (DFS serialization order) and 6.2/6.3 (POST/PUT calls) — serialization is a pure function property; the API call tests are integration tests. No redundancy.
- 8.1 (JWT header) and 8.2/8.3 (missing/expired JWT) — 8.1 is a property about the happy path; 8.2/8.3 are edge cases. No redundancy.
- 9.1 (draft saved on change) and 9.5 (draft removed on save) are complementary round-trip properties — keep both.
- 1.2 (card rendering) and 2.4 (node rendering) both test "rendered component contains required fields" — similar pattern but different components, keep both.

After reflection, 11 distinct properties remain.

---

### Property 1: Workflow card renders all required fields

*For any* workflow object with a name, triggerType, isActive flag, and updatedAt timestamp, the rendered `WorkflowCard` component should display all four of those values visibly.

**Validates: Requirements 1.2**

---

### Property 2: Pagination limits display to 10 per page

*For any* list of N workflows (N ≥ 0), the workflow list page should display at most 10 workflow cards, and the total number of pages should equal `ceil(N / 10)`.

**Validates: Requirements 1.7**

---

### Property 3: Only one trigger node allowed on canvas

*For any* canvas state that already contains a trigger node, attempting to drop another trigger node onto the canvas should be rejected, and the total node count should remain unchanged.

**Validates: Requirements 2.3**

---

### Property 4: Placed nodes render with required UI elements

*For any* node type in the registry, the rendered node component should contain a visible type label, a configuration icon button, and at least one React Flow `Handle` element.

**Validates: Requirements 2.4**

---

### Property 5: Webhook URL field rejects non-HTTPS URLs

*For any* string that is not a valid HTTPS URL (i.e., does not match `^https://[^\s]+`), submitting it in the WEBHOOK_FORWARD configuration panel should display a field-level validation error and prevent the modal from closing.

**Validates: Requirements 3.5**

---

### Property 6: Required config fields prevent modal close when empty

*For any* node type that has required configuration fields, submitting the `NodeConfigModal` with any required field left empty should display a field-level validation error and the modal should remain open.

**Validates: Requirements 3.6**

---

### Property 7: Saving node config updates the node's display label

*For any* node on the canvas and any valid configuration value saved through `NodeConfigModal`, the node's rendered label should reflect the primary configured value after saving.

**Validates: Requirements 3.7**

---

### Property 8: Cycle detection prevents circular edges

*For any* directed acyclic graph of canvas nodes, attempting to add an edge that would create a cycle (i.e., a path from the target node back to the source node already exists) should be rejected, and the edge count should remain unchanged.

**Validates: Requirements 4.2**

---

### Property 9: Canvas serialization preserves DFS action order

*For any* valid canvas graph (containing one trigger node and one or more action nodes connected by edges), the `serializeCanvas` function should return an `actions` array whose elements appear in the same order as a depth-first traversal starting from the trigger node.

**Validates: Requirements 6.4**

---

### Property 10: Save button enabled state matches canvas validity

*For any* canvas state, the "Save" button should be enabled if and only if the canvas contains at least one trigger node, at least one action node, and at least one edge connecting them in a path from trigger to action.

**Validates: Requirements 6.1**

---

### Property 11: Every API request carries the Bearer JWT header

*For any* call made through `workflowService`, the outgoing HTTP request's `Authorization` header should equal `"Bearer {token}"` where `{token}` is the current value stored in `localStorage` under `smartx_auth_token`.

**Validates: Requirements 8.1**

---

### Property 12: Unsaved canvas changes are persisted to sessionStorage

*For any* canvas modification (node added, node moved, edge added, edge removed, or flow name changed), the `sessionStorage` entry under `flow_draft_{id}` should be updated to reflect the current canvas state.

**Validates: Requirements 9.1**

---

### Property 13: Successful save removes the draft from sessionStorage

*For any* successful save operation (API returns 200 or 201), the `sessionStorage` entry under `flow_draft_{id}` should be absent after the save completes.

**Validates: Requirements 9.5**

---

## Testing Strategy

### PBT Applicability Assessment

This feature is a React SPA with a mix of pure logic (serialization, validation, graph algorithms) and UI rendering. PBT applies to the pure logic layer. UI rendering tests use snapshot/example-based approaches. Integration tests cover API wiring.

**PBT library**: [fast-check](https://fast-check.dev/) — the leading property-based testing library for JavaScript/TypeScript, with built-in arbitraries for strings, numbers, arrays, and custom generators.

### Dual Testing Approach

**Unit / Example-based tests** (Vitest + React Testing Library):
- Component rendering: WorkflowCard, Toolbar, NodePanel, NodeConfigModal
- Navigation behavior: ProtectedRoute redirects, post-save URL update
- Error states: empty list, API errors, 401/403 handling
- UI interactions: drag-drop, double-click to open modal, edge deletion
- Draft restore/discard flow

**Property-based tests** (Vitest + fast-check, minimum 100 iterations each):
- Each property listed above gets one `fc.assert(fc.property(...))` test
- Pure functions (`serializeCanvas`, `deserializeWorkflow`, validation logic) are tested in isolation
- Canvas graph properties use custom `fc.record` arbitraries to generate valid node/edge graphs

**Integration tests** (Vitest + MSW for API mocking):
- Full save flow: POST for new, PUT for existing
- Toggle active: PATCH call + revert on failure
- Delete: DELETE call + navigation
- JWT interceptor behavior

### Property Test Configuration

```js
// vitest.config.js — property tests run with 100 iterations minimum
fc.configureGlobal({ numRuns: 100 })
```

Each property test is tagged with a comment:
```js
// Feature: flow-builder-frontend, Property 9: Canvas serialization preserves DFS action order
test('serializeCanvas preserves DFS order', () => {
  fc.assert(fc.property(validCanvasGraphArbitrary, ({ nodes, edges }) => {
    const result = serializeCanvas(nodes, edges, 'test-waba', 'Test Flow', false)
    const dfsOrder = dfsFromTrigger(nodes, edges)
    expect(result.actions.map(a => a.type)).toEqual(dfsOrder.map(n => n.data.nodeType))
  }))
})
```

### Test File Structure

```
frontend/src/
├── __tests__/
│   ├── unit/
│   │   ├── serialization.test.js      # Properties 9, 13 (pure functions)
│   │   ├── validation.test.js         # Properties 5, 6
│   │   ├── graphUtils.test.js         # Property 8 (cycle detection)
│   │   ├── WorkflowCard.test.jsx      # Property 1
│   │   ├── WorkflowList.test.jsx      # Property 2
│   │   ├── FlowCanvas.test.jsx        # Properties 3, 4, 10
│   │   ├── NodeConfigModal.test.jsx   # Properties 6, 7
│   │   └── workflowService.test.js    # Property 11
│   ├── integration/
│   │   ├── saveFlow.test.jsx
│   │   ├── deleteFlow.test.jsx
│   │   └── authInterceptor.test.js
│   └── e2e/                           # (future, Playwright)
```
