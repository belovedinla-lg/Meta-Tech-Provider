// Feature: flow-builder-frontend, Property 2: Pagination limits display to 10 per page

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import * as fc from 'fast-check'
import WorkflowList from '../../pages/WorkflowList.jsx'
import useWorkflowStore from '../../store/workflowStore.js'

vi.mock('../../store/workflowStore', () => ({
  default: vi.fn(),
}))

/**
 * Validates: Requirements 1.7
 *
 * For any list of N workflows (N >= 0), the rendered WorkflowList page should:
 * - Display at most 10 WorkflowCard components (one page worth)
 * - Show the correct total page count: Math.max(1, Math.ceil(N / 10))
 * - Disable the "Previous page" button on page 1 (or omit it when totalPages === 1)
 * - Disable the "Next page" button on the last page (or omit it when totalPages === 1)
 */

function makeWorkflow(i) {
  return {
    id: String(i),
    name: `Workflow ${i}`,
    triggerType: 'KEYWORD_MATCH',
    isActive: true,
    updatedAt: new Date().toISOString(),
  }
}

function mockStore(workflows) {
  useWorkflowStore.mockReturnValue({
    workflows,
    workflowsLoading: false,
    workflowsError: null,
    fetchWorkflows: vi.fn(),
  })
}

function renderList() {
  return render(
    <MemoryRouter>
      <WorkflowList />
    </MemoryRouter>,
  )
}

describe('Property 2: Pagination limits display to 10 per page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('displays at most 10 workflow cards for any N workflows', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 50 }), (n) => {
        const workflows = Array.from({ length: n }, (_, i) => makeWorkflow(i))
        mockStore(workflows)

        const { unmount } = renderList()

        // WorkflowCard renders role="button" with aria-label="Open workflow: <name>"
        const cards = screen.queryAllByRole('button', { name: /^Open workflow:/i })
        expect(cards.length).toBeLessThanOrEqual(10)

        unmount()
      }),
    )
  })

  it('shows the correct total page count for any N workflows', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 50 }), (n) => {
        const workflows = Array.from({ length: n }, (_, i) => makeWorkflow(i))
        mockStore(workflows)

        const { unmount } = renderList()

        const expectedTotalPages = Math.max(1, Math.ceil(n / 10))
        const expectedOnPage1 = Math.min(n, 10)

        const cards = screen.queryAllByRole('button', { name: /^Open workflow:/i })
        expect(cards.length).toBe(expectedOnPage1)

        if (expectedTotalPages > 1) {
          expect(
            screen.getByText(`Page 1 of ${expectedTotalPages}`),
          ).toBeTruthy()
        }

        unmount()
      }),
    )
  })

  it('disables the Previous page button on page 1 when pagination is shown', () => {
    fc.assert(
      fc.property(fc.integer({ min: 11, max: 50 }), (n) => {
        const workflows = Array.from({ length: n }, (_, i) => makeWorkflow(i))
        mockStore(workflows)

        const { unmount } = renderList()

        // Pagination controls only appear when totalPages > 1
        const prevBtn = screen.queryByRole('button', { name: 'Previous page' })
        expect(prevBtn).not.toBeNull()
        expect(prevBtn).toBeDisabled()

        unmount()
      }),
    )
  })

  it('disables the Next page button on the last page when there is only one page', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), (n) => {
        const workflows = Array.from({ length: n }, (_, i) => makeWorkflow(i))
        mockStore(workflows)

        const { unmount } = renderList()

        // When totalPages === 1, pagination controls are hidden entirely
        const nextBtn = screen.queryByRole('button', { name: 'Next page' })
        expect(nextBtn).toBeNull()

        unmount()
      }),
    )
  })
})
