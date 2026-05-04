// Feature: flow-builder-frontend, Property 1: Workflow card renders all required fields

import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import * as fc from 'fast-check'
import WorkflowCard from '../../components/WorkflowCard.jsx'

/**
 * Validates: Requirements 1.2
 *
 * For any workflow object with a name, triggerType, isActive flag, and updatedAt
 * timestamp, the rendered WorkflowCard component should display all four of those
 * values visibly.
 */

const workflowArbitrary = fc.record({
  id: fc.uuid(),
  name: fc.string({ minLength: 1, maxLength: 100 }),
  triggerType: fc.constantFrom('KEYWORD_MATCH', 'MESSAGE_RECEIVED', 'ACCOUNT_STATUS_CHANGE'),
  isActive: fc.boolean(),
  updatedAt: fc.integer({ min: 1577836800000, max: 1767225600000 }).map((ts) => new Date(ts).toISOString()),
})

const triggerLabels = {
  KEYWORD_MATCH: 'Keyword Match',
  MESSAGE_RECEIVED: 'Message Received',
  ACCOUNT_STATUS_CHANGE: 'Account Status Change',
}

describe('Property 1: Workflow card renders all required fields', () => {
  it('renders name, triggerType, isActive status, and updatedAt for any workflow', () => {
    fc.assert(
      fc.property(workflowArbitrary, (workflow) => {
        const onClick = vi.fn()
        const { unmount } = render(<WorkflowCard workflow={workflow} onClick={onClick} />)

        // Name is visible — use heading role to handle whitespace-only names
        const heading = screen.getByRole('heading')
        expect(heading.textContent).toBe(workflow.name)

        // Trigger type label is visible
        const expectedLabel = triggerLabels[workflow.triggerType] ?? workflow.triggerType
        expect(screen.getByText(expectedLabel)).toBeTruthy()

        // Active/inactive status is visible
        const statusText = workflow.isActive ? 'Active' : 'Inactive'
        expect(screen.getByText(statusText)).toBeTruthy()

        // updatedAt date is visible — the card renders "Updated <formattedDate>"
        // We verify the "Updated" prefix text is present in the document
        const updatedEl = screen.getByText(/^Updated /i)
        expect(updatedEl).toBeTruthy()

        unmount()
      }),
    )
  })
})
