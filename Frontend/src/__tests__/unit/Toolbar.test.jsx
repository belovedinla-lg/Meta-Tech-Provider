// Feature: flow-builder-frontend, Property 10: Save button enabled state matches canvas validity

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as fc from 'fast-check'
import { MemoryRouter } from 'react-router-dom'
import Toolbar from '../../components/Toolbar.jsx'
import useWorkflowStore from '../../store/workflowStore.js'

vi.mock('../../store/workflowStore', () => ({
  default: vi.fn(),
}))

/**
 * Validates: Requirements 6.1
 *
 * For any canvas state, the "Save" button should be enabled if and only if the
 * canvas contains at least one trigger node (nodeType === 'START' or isTrigger),
 * at least one action node (non-trigger), and at least one edge connecting them.
 */

// ── Arbitraries ──────────────────────────────────────────────────────────────

const triggerNodeArb = fc.record({
  id: fc.uuid(),
  type: fc.constant('startNode'),
  position: fc.record({ x: fc.integer(), y: fc.integer() }),
  data: fc.record({
    label: fc.constant('Start'),
    nodeType: fc.constant('START'),
    config: fc.constant({}),
    isConfigured: fc.boolean(),
  }),
})

const actionNodeArb = fc.record({
  id: fc.uuid(),
  type: fc.constantFrom('messageNode', 'apiNode', 'conditionNode'),
  position: fc.record({ x: fc.integer(), y: fc.integer() }),
  data: fc.record({
    label: fc.string({ minLength: 1, maxLength: 20 }),
    nodeType: fc.constantFrom('SEND_TEXT_MESSAGE', 'SEND_TEMPLATE_MESSAGE', 'WEBHOOK_FORWARD'),
    config: fc.constant({}),
    isConfigured: fc.boolean(),
  }),
})

// ── Store mock helper ─────────────────────────────────────────────────────────

function mockStore({ nodes = [], edges = [], isSaving = false, id = null } = {}) {
  useWorkflowStore.mockImplementation((selector) =>
    selector({
      currentWorkflow: {
        id,
        name: 'Test Flow',
        wabaId: 'waba-1',
        isActive: false,
        isDirty: false,
        isSaving,
        saveError: null,
      },
      nodes,
      edges,
      setFlowName: vi.fn(),
      saveWorkflow: vi.fn(),
      deleteWorkflow: vi.fn(),
      toggleActive: vi.fn(),
    }),
  )
}

function renderToolbar() {
  return render(
    <MemoryRouter>
      <Toolbar />
    </MemoryRouter>,
  )
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Property 10: Save button enabled state matches canvas validity', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('enables Save when canvas has ≥1 trigger, ≥1 action, and ≥1 edge', () => {
    fc.assert(
      fc.property(
        triggerNodeArb,
        fc.array(actionNodeArb, { minLength: 1, maxLength: 5 }),
        (triggerNode, actionNodes) => {
          // Build at least one edge from trigger → first action
          const connectingEdge = {
            id: `edge-${triggerNode.id}-${actionNodes[0].id}`,
            source: triggerNode.id,
            target: actionNodes[0].id,
          }
          const nodes = [triggerNode, ...actionNodes]
          const edges = [connectingEdge]

          mockStore({ nodes, edges })
          const { unmount } = renderToolbar()

          const saveBtn = screen.getByRole('button', { name: 'Save workflow' })
          expect(saveBtn).not.toBeDisabled()

          unmount()
        },
      ),
    )
  })

  it('disables Save when there are no nodes at all', () => {
    fc.assert(
      fc.property(fc.constant(null), () => {
        mockStore({ nodes: [], edges: [] })
        const { unmount } = renderToolbar()

        const saveBtn = screen.getByRole('button', { name: 'Save workflow' })
        expect(saveBtn).toBeDisabled()

        unmount()
      }),
    )
  })

  it('disables Save when trigger node is present but no action nodes', () => {
    fc.assert(
      fc.property(triggerNodeArb, (triggerNode) => {
        mockStore({ nodes: [triggerNode], edges: [] })
        const { unmount } = renderToolbar()

        const saveBtn = screen.getByRole('button', { name: 'Save workflow' })
        expect(saveBtn).toBeDisabled()

        unmount()
      }),
    )
  })

  it('disables Save when action nodes are present but no trigger node', () => {
    fc.assert(
      fc.property(fc.array(actionNodeArb, { minLength: 1, maxLength: 5 }), (actionNodes) => {
        // Build edges between action nodes (no trigger)
        const edges = actionNodes.slice(0, -1).map((n, i) => ({
          id: `edge-${n.id}-${actionNodes[i + 1].id}`,
          source: n.id,
          target: actionNodes[i + 1].id,
        }))

        mockStore({ nodes: actionNodes, edges })
        const { unmount } = renderToolbar()

        const saveBtn = screen.getByRole('button', { name: 'Save workflow' })
        expect(saveBtn).toBeDisabled()

        unmount()
      }),
    )
  })

  it('disables Save when trigger and action nodes exist but no edges', () => {
    fc.assert(
      fc.property(
        triggerNodeArb,
        fc.array(actionNodeArb, { minLength: 1, maxLength: 5 }),
        (triggerNode, actionNodes) => {
          mockStore({ nodes: [triggerNode, ...actionNodes], edges: [] })
          const { unmount } = renderToolbar()

          const saveBtn = screen.getByRole('button', { name: 'Save workflow' })
          expect(saveBtn).toBeDisabled()

          unmount()
        },
      ),
    )
  })

  it('disables Save while isSaving is true even when canvas is valid', () => {
    fc.assert(
      fc.property(
        triggerNodeArb,
        fc.array(actionNodeArb, { minLength: 1, maxLength: 3 }),
        (triggerNode, actionNodes) => {
          const connectingEdge = {
            id: `edge-${triggerNode.id}-${actionNodes[0].id}`,
            source: triggerNode.id,
            target: actionNodes[0].id,
          }
          mockStore({
            nodes: [triggerNode, ...actionNodes],
            edges: [connectingEdge],
            isSaving: true,
          })
          const { unmount } = renderToolbar()

          const saveBtn = screen.getByRole('button', { name: 'Save workflow' })
          expect(saveBtn).toBeDisabled()

          unmount()
        },
      ),
    )
  })
})

describe('Delete confirmation dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  /**
   * Validates: Requirements 7.2
   *
   * When the Admin_User clicks "Delete", the Flow_Builder SHALL display a
   * confirmation dialog with the workflow name and the text "This action cannot be undone."
   */
  it('displays confirmation dialog with workflow name and warning text when Delete is clicked', async () => {
    const user = userEvent.setup()
    const deleteWorkflowMock = vi.fn()

    useWorkflowStore.mockImplementation((selector) =>
      selector({
        currentWorkflow: {
          id: 'workflow-123',
          name: 'My Important Flow',
          wabaId: 'waba-1',
          isActive: false,
          isDirty: false,
          isSaving: false,
          saveError: null,
        },
        nodes: [],
        edges: [],
        setFlowName: vi.fn(),
        saveWorkflow: vi.fn(),
        deleteWorkflow: deleteWorkflowMock,
        toggleActive: vi.fn(),
      }),
    )

    render(
      <MemoryRouter>
        <Toolbar />
      </MemoryRouter>,
    )

    // Click Delete button
    const deleteBtn = screen.getByRole('button', { name: 'Delete workflow' })
    await user.click(deleteBtn)

    // Verify dialog appears with workflow name (using flexible matcher for HTML entities)
    expect(screen.getByText((content, element) => {
      return element?.tagName.toLowerCase() === 'h2' && content.includes('My Important Flow')
    })).toBeInTheDocument()

    // Verify warning text is present
    expect(screen.getByText('This action cannot be undone.')).toBeInTheDocument()
  })

  /**
   * Validates: Requirements 7.5
   *
   * When the Admin_User cancels the confirmation dialog, the Flow_Builder SHALL
   * close the dialog and take no further action.
   */
  it('closes dialog and does not call deleteWorkflow when Cancel is clicked', async () => {
    const user = userEvent.setup()
    const deleteWorkflowMock = vi.fn()

    useWorkflowStore.mockImplementation((selector) =>
      selector({
        currentWorkflow: {
          id: 'workflow-123',
          name: 'Test Flow',
          wabaId: 'waba-1',
          isActive: false,
          isDirty: false,
          isSaving: false,
          saveError: null,
        },
        nodes: [],
        edges: [],
        setFlowName: vi.fn(),
        saveWorkflow: vi.fn(),
        deleteWorkflow: deleteWorkflowMock,
        toggleActive: vi.fn(),
      }),
    )

    render(
      <MemoryRouter>
        <Toolbar />
      </MemoryRouter>,
    )

    // Click Delete button to open dialog
    const deleteBtn = screen.getByRole('button', { name: 'Delete workflow' })
    await user.click(deleteBtn)

    // Verify dialog is open
    expect(screen.getByText('This action cannot be undone.')).toBeInTheDocument()

    // Click Cancel button
    const cancelBtn = screen.getByRole('button', { name: 'Cancel' })
    await user.click(cancelBtn)

    // Verify dialog is closed (warning text should not be visible)
    expect(screen.queryByText('This action cannot be undone.')).not.toBeInTheDocument()

    // Verify deleteWorkflow was not called
    expect(deleteWorkflowMock).not.toHaveBeenCalled()
  })

  it('calls deleteWorkflow when Confirm is clicked', async () => {
    const user = userEvent.setup()
    const deleteWorkflowMock = vi.fn()

    useWorkflowStore.mockImplementation((selector) =>
      selector({
        currentWorkflow: {
          id: 'workflow-123',
          name: 'Test Flow',
          wabaId: 'waba-1',
          isActive: false,
          isDirty: false,
          isSaving: false,
          saveError: null,
        },
        nodes: [],
        edges: [],
        setFlowName: vi.fn(),
        saveWorkflow: vi.fn(),
        deleteWorkflow: deleteWorkflowMock,
        toggleActive: vi.fn(),
      }),
    )

    render(
      <MemoryRouter>
        <Toolbar />
      </MemoryRouter>,
    )

    // Click Delete button to open dialog
    const deleteBtn = screen.getByRole('button', { name: 'Delete workflow' })
    await user.click(deleteBtn)

    // Click Confirm button
    const confirmBtn = screen.getByRole('button', { name: 'Confirm' })
    await user.click(confirmBtn)

    // Verify deleteWorkflow was called
    expect(deleteWorkflowMock).toHaveBeenCalledOnce()

    // Verify dialog is closed
    expect(screen.queryByText('This action cannot be undone.')).not.toBeInTheDocument()
  })

  it('disables Delete button when currentWorkflow.id is null', () => {
    useWorkflowStore.mockImplementation((selector) =>
      selector({
        currentWorkflow: {
          id: null,
          name: 'New Flow',
          wabaId: 'waba-1',
          isActive: false,
          isDirty: false,
          isSaving: false,
          saveError: null,
        },
        nodes: [],
        edges: [],
        setFlowName: vi.fn(),
        saveWorkflow: vi.fn(),
        deleteWorkflow: vi.fn(),
        toggleActive: vi.fn(),
      }),
    )

    render(
      <MemoryRouter>
        <Toolbar />
      </MemoryRouter>,
    )

    const deleteBtn = screen.getByRole('button', { name: 'Delete workflow' })
    expect(deleteBtn).toBeDisabled()
  })
})
