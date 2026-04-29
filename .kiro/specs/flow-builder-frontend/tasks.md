# Implementation Plan: Flow Builder Frontend

## Overview

Build a standalone React 18 + Vite SPA in `frontend/` that provides a visual, node-based workflow editor. Tasks are ordered so each step integrates into the previous one — no orphaned code. The app communicates with the Spring Boot backend at `VITE_API_BASE_URL` (default `http://localhost:8081`) using JWT from `localStorage`.

## Tasks

- [x] 1. Scaffold the frontend project
  - Run `npm create vite@latest frontend -- --template react` at workspace root
  - Install dependencies: `@xyflow/react`, `zustand`, `axios`, `react-router-dom`, `uuid`, `react-hot-toast`, `tailwindcss`, `postcss`, `autoprefixer`
  - Install dev dependencies: `vitest`, `@vitest/ui`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `msw`, `fast-check`, `jsdom`
  - Run `npx tailwindcss init -p` inside `frontend/`, configure `tailwind.config.js` content paths to `./src/**/*.{js,jsx}`
  - Add Tailwind directives to `frontend/src/index.css`
  - Configure `vitest.config.js` with jsdom environment, `@testing-library/jest-dom` setup file, and `fc.configureGlobal({ numRuns: 100 })`
  - Create `frontend/.env.example` with `VITE_API_BASE_URL=http://localhost:8081`
  - Create `frontend/.env` with `VITE_API_BASE_URL=http://localhost:8081`
  - Add `frontend/` to `.gitignore` node_modules entry; add `.env` to frontend `.gitignore`
  - _Requirements: 8.5_

- [x] 2. Create the API service layer
  - [x] 2.1 Implement `frontend/src/services/workflowService.js`
    - Create Axios instance with `baseURL: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8081'`
    - Add request interceptor: read `smartx_auth_token` from `localStorage`, attach as `Authorization: Bearer {token}`
    - Add response interceptor: on 401, clear `smartx_auth_token` from `localStorage` and redirect to `/login`
    - Export `workflowService` object with `getAll`, `getById`, `create`, `update`, `updateStatus`, `delete` functions matching the design's API contract
    - _Requirements: 8.1, 8.3, 8.5_

  - [x] 2.2 Write property test for JWT header attachment
    - **Property 11: Every API request carries the Bearer JWT header**
    - **Validates: Requirements 8.1**
    - Use MSW to intercept requests and assert `Authorization` header equals `Bearer {token}` for any stored token value

- [x] 3. Set up Zustand store
  - [x] 3.1 Implement `frontend/src/store/workflowStore.js`
    - Create single Zustand store with workflow list slice: `workflows`, `workflowsLoading`, `workflowsError`, `fetchWorkflows()`
    - Add editor slice: `currentWorkflow` object (`id`, `name`, `wabaId`, `isActive`, `isDirty`, `isSaving`, `saveError`), `initNewWorkflow()`, `loadWorkflow()`, `setFlowName()`, `saveWorkflow()`, `deleteWorkflow()`, `toggleActive()`
    - Add canvas slice: `nodes`, `edges`, `onNodesChange`, `onEdgesChange`, `onConnect`, `addNode`, `configModalNode`, `openConfigModal`, `closeConfigModal`, `saveNodeConfig`
    - Add draft slice: `saveDraft()` (debounced 500ms), `restoreDraft()`, `discardDraft()`
    - Wire `isDirty = true` on any `onNodesChange`, `onEdgesChange`, or `setFlowName` call; reset on successful save
    - Call `saveDraft()` inside `onNodesChange`, `onEdgesChange`, and `setFlowName`
    - _Requirements: 5.2, 6.1, 9.1_

- [x] 4. Implement routing, ProtectedRoute, and LoginRedirect
  - [x] 4.1 Create `frontend/src/components/ProtectedRoute.jsx`
    - Check for `smartx_auth_token` in `localStorage`; if absent, render `<Navigate to="/login" replace />`; otherwise render `<Outlet />`
    - _Requirements: 8.2_

  - [x] 4.2 Create `frontend/src/pages/LoginRedirect.jsx`
    - Display a message: "Please log in to continue" with a note that the token must be set in `localStorage` under `smartx_auth_token`
    - _Requirements: 8.2_

  - [x] 4.3 Wire `frontend/src/App.jsx` with React Router v6
    - Set up `<BrowserRouter>` with routes: `/` → redirect to `/flows`, `/flows` → `WorkflowList`, `/flows/new` → `FlowBuilder`, `/flows/:id` → `FlowBuilder`, `/login` → `LoginRedirect`, `*` → 404 inline component
    - Wrap `/flows/*` routes inside `ProtectedRoute`
    - _Requirements: 8.2_

- [x] 5. Build the WorkflowList dashboard page
  - [x] 5.1 Create `frontend/src/components/WorkflowCard.jsx`
    - Accept `workflow` prop (`id`, `name`, `triggerType`, `isActive`, `updatedAt`) and `onClick` callback
    - Render workflow name, trigger type badge, active/inactive status pill, and formatted `updatedAt` timestamp
    - Apply Tailwind classes for card layout; entire card is clickable
    - _Requirements: 1.2_

  - [x] 5.2 Create `frontend/src/pages/WorkflowList.jsx`
    - On mount, call `fetchWorkflows()` from store
    - Show loading spinner while `workflowsLoading` is true
    - Show error notification with retry button when `workflowsError` is set
    - Show empty-state message with "Create your first flow" prompt when list is empty
    - Render paginated list of `WorkflowCard` components (10 per page) with prev/next controls
    - Include "New Flow" button that navigates to `/flows/new`
    - On card click, navigate to `/flows/:id`
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 1.7_

  - [x] 5.3 Write property test for WorkflowCard rendering
    - **Property 1: Workflow card renders all required fields**
    - **Validates: Requirements 1.2**

  - [x] 5.4 Write property test for pagination
    - **Property 2: Pagination limits display to 10 per page**
    - **Validates: Requirements 1.7**

- [x] 6. Build the Toolbar component
  - [x] 6.1 Create `frontend/src/components/Toolbar.jsx`
    - Read `currentWorkflow` and `nodes`/`edges` from store
    - Render editable flow name input pre-populated from store; on blur, call `setFlowName()`; if empty on blur, show inline error "Flow name is required" and restore previous name
    - Render Active/Inactive toggle switch bound to `currentWorkflow.isActive`; on toggle of an existing saved workflow, call `toggleActive()`
    - Render "Save" button: enabled only when canvas has ≥1 trigger node, ≥1 action node, and ≥1 connecting edge; on click, call `saveWorkflow()`
    - Render "Delete" button: enabled only when `currentWorkflow.id` is not null; on click, open confirmation dialog
    - Show loading spinner on button when `isSaving` is true
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 6.1, 7.1_

  - [x] 6.2 Write property test for Save button enabled state
    - **Property 10: Save button enabled state matches canvas validity**
    - **Validates: Requirements 6.1**

- [x] 7. Build the NodePanel sidebar
  - [x] 7.1 Create `frontend/src/components/sidebar/NodePanel.jsx`
    - Render two sections: "Message Types" and "Actions" with node type items from the registry
    - Each item is a draggable element; set `dataTransfer.setData('nodeType', type)` on `dragStart`
    - Manage collapsible state with `useState`; on collapse toggle, animate to 48px icon-only rail
    - _Requirements: 2.1, 2.2, 10.2_

- [x] 8. Build the FlowCanvas and node type registry
  - [x] 8.1 Create `frontend/src/components/flow/nodeTypeRegistry.js`
    - Export `NODE_TYPE_REGISTRY` mapping logical node types to component type strings, labels, and `isTrigger` flag
    - Export `REACT_FLOW_NODE_TYPES` object mapping component type strings to React components (forward-reference; components created in task 9)
    - _Requirements: 2.2, 2.4_

  - [x] 8.2 Create `frontend/src/components/flow/FlowCanvas.jsx`
    - Render `<ReactFlow>` with `nodes`, `edges`, `onNodesChange`, `onEdgesChange`, `onConnect` from store
    - Pass `nodeTypes={REACT_FLOW_NODE_TYPES}` to `<ReactFlow>`
    - Handle `onDrop`: read `nodeType` from `dataTransfer`, call `addNode(nodeType, position)`; if a trigger node already exists and dropped type is a trigger, show inline toast "Only one trigger node is allowed"
    - Handle `onDragOver`: call `event.preventDefault()`
    - Handle `onNodeDoubleClick`: call `openConfigModal(nodeId)`
    - Handle keyboard `Delete` key: remove selected node or edge via store actions
    - Render `<Background>`, `<Controls>`, `<MiniMap>` from `@xyflow/react`
    - _Requirements: 2.2, 2.3, 2.5, 2.6, 4.1, 4.4, 4.5, 10.3_

  - [x] 8.3 Write property test for single trigger node enforcement
    - **Property 3: Only one trigger node allowed on canvas**
    - **Validates: Requirements 2.3**

  - [x] 8.4 Write property test for placed node UI elements
    - **Property 4: Placed nodes render with required UI elements**
    - **Validates: Requirements 2.4**

- [x] 9. Implement custom node components
  - [x] 9.1 Create `frontend/src/components/flow/NodeTypes/StartNode.jsx`
    - Render node with "Start" label, trigger type badge from `data.config.triggerType`, config icon button (calls `openConfigModal`), and a source `Handle`
    - Apply distinct color styling (e.g., green border) to distinguish trigger node
    - _Requirements: 2.4_

  - [x] 9.2 Create `frontend/src/components/flow/NodeTypes/MessageNode.jsx`
    - Render node with label from `data.label`, config icon button, target `Handle`, and source `Handle`
    - Show unconfigured indicator when `data.isConfigured` is false
    - _Requirements: 2.4_

  - [x] 9.3 Create `frontend/src/components/flow/NodeTypes/ConditionNode.jsx`
    - Render node with "Condition" label, `data.config.conditionLabel`, config icon button, target `Handle`, and two source `Handle`s (true/false branches)
    - _Requirements: 2.4_

  - [x] 9.4 Create `frontend/src/components/flow/NodeTypes/APINode.jsx`
    - Render node with "Webhook" label, truncated URL from `data.config.url`, config icon button, target `Handle`, and source `Handle`
    - _Requirements: 2.4_

  - [x] 9.5 Wire node components into `REACT_FLOW_NODE_TYPES` in `nodeTypeRegistry.js`
    - Import all four node components and assign to the registry map
    - _Requirements: 2.4_

- [x] 10. Implement NodeConfigModal
  - [x] 10.1 Create `frontend/src/utils/validation.js`
    - Export `validateNodeConfig(nodeType, config)` returning `{ valid: boolean, errors: Record<string, string> }`
    - KEYWORD_MATCH: `keyword` required
    - SEND_TEXT_MESSAGE: `message` required
    - SEND_TEMPLATE_MESSAGE: `templateName` and `languageCode` required
    - WEBHOOK_FORWARD: `url` required and must match `^https://[^\s]+`
    - _Requirements: 3.1, 3.5, 3.6_

  - [x] 10.2 Create `frontend/src/components/modals/NodeConfigModal.jsx`
    - Accept `node` (null = closed), `onSave`, `onClose` props
    - Render different form fields based on `node.data.nodeType`:
      - KEYWORD_MATCH: text input for keyword
      - MESSAGE_RECEIVED / ACCOUNT_STATUS_CHANGE: read-only confirmation message
      - SEND_TEXT_MESSAGE: `<textarea>` for message body
      - SEND_TEMPLATE_MESSAGE: inputs for `templateName` and `languageCode`
      - WEBHOOK_FORWARD: URL input with HTTPS validation
    - On submit, call `validateNodeConfig()`; if invalid, show field-level errors and keep modal open
    - On valid submit, call `onSave(nodeId, config)` which triggers `saveNodeConfig` in store, updating `data.label` to reflect primary config value
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_

  - [x] 10.3 Write property test for HTTPS URL validation
    - **Property 5: Webhook URL field rejects non-HTTPS URLs**
    - **Validates: Requirements 3.5**

  - [x] 10.4 Write property test for required field validation
    - **Property 6: Required config fields prevent modal close when empty**
    - **Validates: Requirements 3.6**

  - [x] 10.5 Write property test for label update after config save
    - **Property 7: Saving node config updates the node's display label**
    - **Validates: Requirements 3.7**

- [-] 11. Implement canvas serialization and deserialization utilities
  - [x] 11.1 Create `frontend/src/utils/graphUtils.js`
    - Export `hasCycle(nodes, edges, newEdge)` using DFS to detect if adding `newEdge` would create a cycle
    - Wire `hasCycle` into `onConnect` in the store: if cycle detected, return early without adding edge
    - _Requirements: 4.2_

  - [x] 11.2 Create `frontend/src/utils/serialization.js`
    - Export `serializeCanvas(nodes, edges, wabaId, name, isActive)` implementing the DFS traversal algorithm from the design: find START node, build adjacency list, DFS collect action nodes, map to API action objects, return `WorkflowPayload`
    - Export `deserializeWorkflow(workflow)` implementing the reverse: create START node, create action nodes at vertical positions, create linear chain edges, return `{ nodes, edges }`
    - _Requirements: 6.2, 6.3, 6.4_

  - [x] 11.3 Write property test for cycle detection
    - **Property 8: Cycle detection prevents circular edges**
    - **Validates: Requirements 4.2**

  - [x] 11.4 Write property test for serialization DFS order
    - **Property 9: Canvas serialization preserves DFS action order**
    - **Validates: Requirements 6.4**

- [x] 12. Checkpoint — wire canvas, store, and utilities together
  - Ensure `FlowBuilder.jsx` is created, composing `Toolbar`, `NodePanel`, `FlowCanvas`, and `NodeConfigModal`
  - On mount: if `params.id` exists, call `loadWorkflow(id)` (which calls `deserializeWorkflow` internally); otherwise call `initNewWorkflow(wabaId)`
  - Check for draft in `sessionStorage` on mount; if found, show "Restore Draft" banner with Restore/Discard buttons wired to `restoreDraft()` / `discardDraft()`
  - Ensure `saveWorkflow()` in store calls `serializeCanvas()` then POST or PUT, shows success toast, updates URL, and removes draft
  - Ensure `deleteWorkflow()` in store calls DELETE, navigates to `/flows` on 204, shows "Workflow not found" toast on 404
  - Ensure `toggleActive()` in store calls PATCH, reverts on failure, shows toast
  - Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 6.2, 6.3, 6.5, 6.6, 6.7, 7.2, 7.3, 7.4, 7.5, 9.2, 9.3, 9.4, 9.5_

- [x] 13. Implement delete confirmation dialog
  - [x] 13.1 Create inline confirmation dialog in `Toolbar.jsx` (or a small `ConfirmDialog.jsx` component)
    - Show workflow name and "This action cannot be undone." text
    - "Confirm" button calls `deleteWorkflow()` from store
    - "Cancel" button closes dialog with no action
    - _Requirements: 7.2, 7.5_

- [x] 14. Implement draft persistence in the store
  - [x] 14.1 Verify `saveDraft()` writes `{ nodes, edges, name }` to `sessionStorage` under `flow_draft_{id ?? 'new'}` (debounced 500ms)
    - Confirm it is called from `onNodesChange`, `onEdgesChange`, and `setFlowName`
    - _Requirements: 9.1_

  - [x] 14.2 Write property test for draft saved on canvas change
    - **Property 12: Unsaved canvas changes are persisted to sessionStorage**
    - **Validates: Requirements 9.1**

  - [x] 14.3 Write property test for draft removed on successful save
    - **Property 13: Successful save removes the draft from sessionStorage**
    - **Validates: Requirements 9.5**

- [x] 15. Write integration tests with MSW
  - [ ]* 15.1 Write integration test for save flow (POST for new, PUT for existing)
    - Set up MSW handlers for `POST /api/v1/workflows` and `PUT /api/v1/workflows/:id`
    - Assert correct HTTP method, payload shape, and URL update after save
    - _Requirements: 6.2, 6.3, 6.5_

  - [x] 15.2 Write integration test for delete flow
    - Set up MSW handlers for `DELETE /api/v1/workflows/:id` (204 and 404 cases)
    - Assert navigation to `/flows` on 204; assert "Workflow not found" toast on 404
    - _Requirements: 7.3, 7.4_

  - [x] 15.3 Write integration test for toggle active
    - Set up MSW handler for `PATCH /api/v1/workflows/:id/status`
    - Assert PATCH is called with correct `isActive` value; assert revert on failure
    - _Requirements: 5.5, 5.6_

  - [ ] 15.4 Write integration test for auth interceptor
    - Assert 401 response clears `smartx_auth_token` and redirects to `/login`
    - _Requirements: 8.3_

- [ ] 16. Accessibility and responsive layout polish
  - [x] 16.1 Add `aria-label` attributes to all interactive controls (Toolbar buttons, toggle, node config icon, sidebar drag items, modal close button)
    - _Requirements: 10.4_

  - [x] 16.2 Verify Tab key moves focus between Toolbar and Sidebar interactive elements; verify Delete key removes selected node/edge
    - Add `onKeyDown` handler on the canvas wrapper for Delete key
    - _Requirements: 10.3_

  - [x] 16.3 Verify layout renders without horizontal scroll at 1280px–2560px viewport widths using Tailwind responsive classes
    - _Requirements: 10.1_

  - [x] 16.4 Add loading spinner component and wire it to `workflowsLoading` and `isSaving` states
    - _Requirements: 10.5_

- [ ] 17. Final checkpoint — ensure all tests pass
  - Run `vitest --run` inside `frontend/` and confirm all unit, property, and integration tests pass
  - Ensure `eslint` reports no errors
  - Ensure the app builds without errors via `vite build`
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints (tasks 12 and 17) ensure incremental validation
- Property tests use `fast-check` with 100 iterations minimum (`fc.configureGlobal({ numRuns: 100 })`)
- Unit tests use Vitest + React Testing Library; integration tests use MSW for API mocking
- The backend is never modified; CORS must be enabled on the Spring Boot side for `http://localhost:5173` (Vite dev server default port) — add `@CrossOrigin` or update `SecurityConfig.java` as a separate backend task if needed
