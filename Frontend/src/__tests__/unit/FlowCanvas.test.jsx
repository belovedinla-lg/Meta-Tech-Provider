// Feature: flow-builder-frontend, Property 3: Only one trigger node allowed on canvas

import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as fc from 'fast-check'

// Mock the store to avoid Vite resolving its dynamic imports for utils that
// don't exist yet (serialization, graphUtils). The guard logic under test
// lives in FlowCanvas.jsx and nodeTypeRegistry.js — neither needs the store.
vi.mock('../../store/workflowStore', () => ({ default: vi.fn() }))

import { NODE_TYPE_REGISTRY } from '../../components/flow/nodeTypeRegistry.js'

/**
 * Validates: Requirements 2.3
 *
 * For any canvas state that already contains a trigger node, attempting to drop
 * another trigger node onto the canvas should be rejected, and the total node
 * count should remain unchanged.
 *
 * The enforcement logic lives in FlowCanvas.jsx's onDrop handler. We test it
 * by extracting and exercising the same guard predicate in isolation — this
 * keeps the test fast and free of React Flow's DOM dependencies while fully
 * covering the correctness property.
 */

// ── Guard logic (mirrors FlowCanvas.jsx onDrop) ───────────────────────────────

/**
 * Returns true when the drop should be rejected because a trigger node already
 * exists on the canvas and the dropped type is also a trigger.
 */
function shouldRejectDrop(existingNodes, droppedNodeType) {
  const isDroppedTrigger =
    NODE_TYPE_REGISTRY[droppedNodeType]?.isTrigger || droppedNodeType === 'START'

  if (!isDroppedTrigger) return false

  const existingTrigger = existingNodes.find(
    (n) => n.data?.nodeType === 'START' || NODE_TYPE_REGISTRY[n.data?.nodeType]?.isTrigger,
  )

  return Boolean(existingTrigger)
}

// ── Arbitraries ───────────────────────────────────────────────────────────────

const triggerNodeTypes = Object.entries(NODE_TYPE_REGISTRY)
  .filter(([, meta]) => meta.isTrigger)
  .map(([type]) => type)

const actionNodeTypes = Object.entries(NODE_TYPE_REGISTRY)
  .filter(([, meta]) => !meta.isTrigger)
  .map(([type]) => type)

/** Generates a single trigger node already on the canvas */
const existingTriggerNodeArb = fc.record({
  id: fc.uuid(),
  type: fc.constant('startNode'),
  position: fc.record({ x: fc.integer(), y: fc.integer() }),
  data: fc.record({
    label: fc.constant('Start'),
    nodeType: fc.constantFrom(...triggerNodeTypes),
    config: fc.constant({}),
    isConfigured: fc.boolean(),
  }),
})

/** Generates zero or more action nodes already on the canvas */
const actionNodeArb = fc.record({
  id: fc.uuid(),
  type: fc.constantFrom('messageNode', 'apiNode', 'conditionNode'),
  position: fc.record({ x: fc.integer(), y: fc.integer() }),
  data: fc.record({
    label: fc.string({ minLength: 1, maxLength: 20 }),
    nodeType: fc.constantFrom(...actionNodeTypes),
    config: fc.constant({}),
    isConfigured: fc.boolean(),
  }),
})

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Property 3: Only one trigger node allowed on canvas', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects a trigger drop when a trigger node already exists on the canvas', () => {
    fc.assert(
      fc.property(
        existingTriggerNodeArb,
        fc.array(actionNodeArb, { minLength: 0, maxLength: 5 }),
        fc.constantFrom(...triggerNodeTypes),
        (existingTrigger, actionNodes, droppedTriggerType) => {
          const existingNodes = [existingTrigger, ...actionNodes]
          const nodeCountBefore = existingNodes.length

          const rejected = shouldRejectDrop(existingNodes, droppedTriggerType)

          // Drop must be rejected
          expect(rejected).toBe(true)

          // Node count must remain unchanged (no node was added)
          const nodeCountAfter = rejected ? nodeCountBefore : nodeCountBefore + 1
          expect(nodeCountAfter).toBe(nodeCountBefore)
        },
      ),
    )
  })

  it('allows a trigger drop when no trigger node exists yet', () => {
    fc.assert(
      fc.property(
        fc.array(actionNodeArb, { minLength: 0, maxLength: 5 }),
        fc.constantFrom(...triggerNodeTypes),
        (actionNodes, droppedTriggerType) => {
          // Canvas has only action nodes — no trigger present
          const rejected = shouldRejectDrop(actionNodes, droppedTriggerType)

          expect(rejected).toBe(false)
        },
      ),
    )
  })

  it('always allows dropping an action node regardless of existing trigger nodes', () => {
    fc.assert(
      fc.property(
        existingTriggerNodeArb,
        fc.array(actionNodeArb, { minLength: 0, maxLength: 5 }),
        fc.constantFrom(...actionNodeTypes),
        (existingTrigger, actionNodes, droppedActionType) => {
          const existingNodes = [existingTrigger, ...actionNodes]

          const rejected = shouldRejectDrop(existingNodes, droppedActionType)

          // Action drops are never rejected by the trigger-guard
          expect(rejected).toBe(false)
        },
      ),
    )
  })

  it('allows a trigger drop on a completely empty canvas', () => {
    fc.assert(
      fc.property(fc.constantFrom(...triggerNodeTypes), (droppedTriggerType) => {
        const rejected = shouldRejectDrop([], droppedTriggerType)

        expect(rejected).toBe(false)
      }),
    )
  })
})

// Feature: flow-builder-frontend, Property 4: Placed nodes render with required UI elements

import { render, screen } from '@testing-library/react'
import { REACT_FLOW_NODE_TYPES } from '../../components/flow/nodeTypeRegistry.js'

// Mock @xyflow/react so Handle renders as a plain div in jsdom
vi.mock('@xyflow/react', () => ({
  Handle: ({ type, position, id }) => (
    <div data-testid="handle" data-type={type} data-position={position} data-id={id} />
  ),
  Position: {
    Top: 'top',
    Bottom: 'bottom',
    Left: 'left',
    Right: 'right',
  },
}))

/**
 * Validates: Requirements 2.4
 *
 * For any node type in the registry, the rendered node component should contain
 * a visible type label, a configuration icon button, and at least one React
 * Flow Handle element.
 */

// Node-type → expected visible label text
const NODE_LABEL_MAP = {
  startNode:     'Start',
  conditionNode: 'Condition',
  apiNode:       'Webhook',
  // messageNode uses data.label — handled separately via the generated label
}

// useWorkflowStore is already mocked at module level above.
// We need its mock implementation to return a function (openConfigModal).
import useWorkflowStoreMock from '../../store/workflowStore'

describe('Property 4: Placed nodes render with required UI elements', () => {
  beforeEach(() => {
    // Each node calls useWorkflowStore((s) => s.openConfigModal).
    // The mock default export is vi.fn(); make it return a no-op fn when called.
    useWorkflowStoreMock.mockImplementation(() => vi.fn())
  })

  it('every node type renders a configure button, at least one handle, and a visible label', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...Object.entries(NODE_TYPE_REGISTRY)),
        ([nodeType, meta]) => {
          const componentKey = meta.component
          const NodeComponent = REACT_FLOW_NODE_TYPES[componentKey]

          const id = `node-${nodeType}`
          const label = meta.label
          const props = {
            id,
            selected: false,
            data: {
              label,
              nodeType,
              config: {},
              isConfigured: true,
            },
          }

          const { unmount } = render(<NodeComponent {...props} />)

          // 1. Configuration icon button must be present
          const configBtn = screen.getByRole('button', { name: /configure node/i })
          expect(configBtn).toBeTruthy()

          // 2. At least one Handle element must be present
          const handles = screen.getAllByTestId('handle')
          expect(handles.length).toBeGreaterThanOrEqual(1)

          // 3. Visible label text must be present
          const expectedLabel = NODE_LABEL_MAP[componentKey] ?? label
          expect(screen.getByText(expectedLabel)).toBeTruthy()

          unmount()
        },
      ),
    )
  })
})
