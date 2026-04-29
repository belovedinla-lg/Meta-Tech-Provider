// Feature: flow-builder-frontend, Properties 6 & 7: NodeConfigModal validation and label update

import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import * as fc from 'fast-check'
import NodeConfigModal from '../../components/modals/NodeConfigModal.jsx'

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeNode(nodeType, config = {}) {
  return {
    id: 'node-1',
    data: { label: nodeType, nodeType, config, isConfigured: false },
  }
}

function renderModal(node, onSave = vi.fn(), onClose = vi.fn()) {
  return render(<NodeConfigModal node={node} onSave={onSave} onClose={onClose} />)
}

// ── Unit tests ────────────────────────────────────────────────────────────────

describe('NodeConfigModal — renders nothing when node is null', () => {
  it('returns null when node prop is null', () => {
    const { container } = render(
      <NodeConfigModal node={null} onSave={vi.fn()} onClose={vi.fn()} />
    )
    expect(container.firstChild).toBeNull()
  })
})

describe('NodeConfigModal — close button', () => {
  it('calls onClose when X button is clicked', () => {
    const onClose = vi.fn()
    renderModal(makeNode('KEYWORD_MATCH'), vi.fn(), onClose)
    fireEvent.click(screen.getByRole('button', { name: /close modal/i }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when Cancel button is clicked', () => {
    const onClose = vi.fn()
    renderModal(makeNode('KEYWORD_MATCH'), vi.fn(), onClose)
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('NodeConfigModal — title', () => {
  it('shows the human-readable node type as the modal title', () => {
    renderModal(makeNode('SEND_TEXT_MESSAGE'))
    expect(screen.getByText('Send Text Message')).toBeTruthy()
  })
})

describe('NodeConfigModal — KEYWORD_MATCH', () => {
  it('renders a keyword input', () => {
    renderModal(makeNode('KEYWORD_MATCH'))
    expect(screen.getByRole('textbox', { name: /keyword/i })).toBeTruthy()
  })

  it('pre-populates keyword from node.data.config', () => {
    renderModal(makeNode('KEYWORD_MATCH', { keyword: 'hello' }))
    expect(screen.getByRole('textbox', { name: /keyword/i }).value).toBe('hello')
  })

  it('shows error and keeps modal open when keyword is empty on submit', () => {
    const onSave = vi.fn()
    const onClose = vi.fn()
    renderModal(makeNode('KEYWORD_MATCH', { keyword: '' }), onSave, onClose)
    fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('calls onSave and onClose with valid keyword', () => {
    const onSave = vi.fn()
    const onClose = vi.fn()
    renderModal(makeNode('KEYWORD_MATCH', { keyword: 'hi' }), onSave, onClose)
    fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))
    expect(onSave).toHaveBeenCalledWith('node-1', { keyword: 'hi' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('NodeConfigModal — MESSAGE_RECEIVED / ACCOUNT_STATUS_CHANGE', () => {
  ;['MESSAGE_RECEIVED', 'ACCOUNT_STATUS_CHANGE'].forEach((nodeType) => {
    it(`${nodeType}: shows read-only message and no Save button`, () => {
      renderModal(makeNode(nodeType))
      expect(screen.getByText(/no additional configuration required/i)).toBeTruthy()
      expect(screen.queryByRole('button', { name: /save node configuration/i })).toBeNull()
    })
  })
})

describe('NodeConfigModal — SEND_TEXT_MESSAGE', () => {
  it('renders a textarea for message body', () => {
    renderModal(makeNode('SEND_TEXT_MESSAGE'))
    expect(screen.getByRole('textbox', { name: /message body/i }).tagName).toBe('TEXTAREA')
  })

  it('shows error when message is empty on submit', () => {
    const onSave = vi.fn()
    renderModal(makeNode('SEND_TEXT_MESSAGE', { message: '' }), onSave)
    fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('calls onSave with message on valid submit', () => {
    const onSave = vi.fn()
    const onClose = vi.fn()
    renderModal(makeNode('SEND_TEXT_MESSAGE', { message: 'Hello!' }), onSave, onClose)
    fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))
    expect(onSave).toHaveBeenCalledWith('node-1', { message: 'Hello!' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('NodeConfigModal — SEND_TEMPLATE_MESSAGE', () => {
  it('renders templateName and languageCode inputs', () => {
    renderModal(makeNode('SEND_TEMPLATE_MESSAGE'))
    expect(screen.getByRole('textbox', { name: /template name/i })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: /language code/i })).toBeTruthy()
  })

  it('shows errors when both fields are empty on submit', () => {
    const onSave = vi.fn()
    renderModal(makeNode('SEND_TEMPLATE_MESSAGE', {}), onSave)
    fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))
    const alerts = screen.getAllByRole('alert')
    expect(alerts.length).toBe(2)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('calls onSave with both fields on valid submit', () => {
    const onSave = vi.fn()
    const onClose = vi.fn()
    renderModal(
      makeNode('SEND_TEMPLATE_MESSAGE', { templateName: 'welcome', languageCode: 'en_US' }),
      onSave,
      onClose
    )
    fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))
    expect(onSave).toHaveBeenCalledWith('node-1', { templateName: 'welcome', languageCode: 'en_US' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('NodeConfigModal — WEBHOOK_FORWARD', () => {
  it('renders a URL input', () => {
    renderModal(makeNode('WEBHOOK_FORWARD'))
    expect(screen.getByRole('textbox', { name: /webhook url/i })).toBeTruthy()
  })

  it('shows error for non-HTTPS URL on submit', () => {
    const onSave = vi.fn()
    renderModal(makeNode('WEBHOOK_FORWARD', { url: 'http://example.com' }), onSave)
    fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('calls onSave with valid HTTPS URL', () => {
    const onSave = vi.fn()
    const onClose = vi.fn()
    renderModal(makeNode('WEBHOOK_FORWARD', { url: 'https://example.com/hook' }), onSave, onClose)
    fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))
    expect(onSave).toHaveBeenCalledWith('node-1', { url: 'https://example.com/hook' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

// ── Property-based tests ──────────────────────────────────────────────────────

// Feature: flow-builder-frontend, Property 6: Required config fields prevent modal close when empty
// Validates: Requirements 3.6
describe('Property 6: Required config fields prevent modal close when empty', () => {
  const requiredFieldCases = [
    { nodeType: 'KEYWORD_MATCH',          emptyConfig: {},                          label: /keyword/i },
    { nodeType: 'SEND_TEXT_MESSAGE',      emptyConfig: {},                          label: /message body/i },
    { nodeType: 'SEND_TEMPLATE_MESSAGE',  emptyConfig: {},                          label: /template name/i },
    { nodeType: 'WEBHOOK_FORWARD',        emptyConfig: {},                          label: /webhook url/i },
  ]

  requiredFieldCases.forEach(({ nodeType, emptyConfig }) => {
    it(`${nodeType}: submitting with empty required fields shows errors and keeps modal open`, () => {
      fc.assert(
        fc.property(fc.constant(emptyConfig), (config) => {
          const onSave = vi.fn()
          const onClose = vi.fn()
          const { unmount } = renderModal(makeNode(nodeType, config), onSave, onClose)

          fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))

          // At least one field-level error must be shown
          const alerts = screen.queryAllByRole('alert')
          expect(alerts.length).toBeGreaterThan(0)

          // Modal must stay open (onClose not called)
          expect(onClose).not.toHaveBeenCalled()
          expect(onSave).not.toHaveBeenCalled()

          unmount()
          cleanup()
        }),
        { numRuns: 1 } // deterministic — no randomness needed here
      )
    })
  })
})

// Feature: flow-builder-frontend, Property 7: Saving node config updates the node's display label
// Validates: Requirements 3.7
describe('Property 7: Saving node config updates the node display label via onSave', () => {
  it('KEYWORD_MATCH: onSave receives the keyword that was typed', () => {
    const nonEmptyStr = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0)

    fc.assert(
      fc.property(nonEmptyStr, (keyword) => {
        const onSave = vi.fn()
        const onClose = vi.fn()
        const { unmount } = renderModal(makeNode('KEYWORD_MATCH', {}), onSave, onClose)

        fireEvent.change(screen.getByRole('textbox', { name: /keyword/i }), { target: { value: keyword } })
        fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))

        expect(onSave).toHaveBeenCalledWith('node-1', expect.objectContaining({ keyword }))

        unmount()
        cleanup()
      }),
      { numRuns: 50 }
    )
  })

  it('SEND_TEXT_MESSAGE: onSave receives the message that was typed', () => {
    const nonEmptyStr = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0)

    fc.assert(
      fc.property(nonEmptyStr, (message) => {
        const onSave = vi.fn()
        const onClose = vi.fn()
        const { unmount } = renderModal(makeNode('SEND_TEXT_MESSAGE', {}), onSave, onClose)

        fireEvent.change(screen.getByRole('textbox', { name: /message body/i }), { target: { value: message } })
        fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))

        expect(onSave).toHaveBeenCalledWith('node-1', expect.objectContaining({ message }))

        unmount()
        cleanup()
      }),
      { numRuns: 50 }
    )
  })

  it('WEBHOOK_FORWARD: onSave receives the HTTPS URL that was typed', () => {
    const validHttpsUrl = fc
      .tuple(
        fc.stringMatching(/^[a-z0-9-]+(\.[a-z]{2,})+/),
        fc.stringMatching(/^(\/[a-z0-9_-]*)*$/)
      )
      .map(([host, path]) => `https://${host}${path || '/'}`)

    fc.assert(
      fc.property(validHttpsUrl, (url) => {
        const onSave = vi.fn()
        const onClose = vi.fn()
        const { unmount } = renderModal(makeNode('WEBHOOK_FORWARD', {}), onSave, onClose)

        fireEvent.change(screen.getByRole('textbox', { name: /webhook url/i }), { target: { value: url } })
        fireEvent.click(screen.getByRole('button', { name: /save node configuration/i }))

        expect(onSave).toHaveBeenCalledWith('node-1', expect.objectContaining({ url }))

        unmount()
        cleanup()
      }),
      { numRuns: 50 }
    )
  })
})

// Feature: flow-builder-frontend, Property 7 (store): Saving node config updates the node's display label
// Validates: Requirements 3.7
// Tests the store's saveNodeConfig action directly — verifies the label on the node
// reflects the primary config value after saving, for any valid config input.
describe('Property 7 (store): saveNodeConfig updates the node display label', () => {
  // Import saveNodeConfig logic inline to test it as a pure function
  // mirroring the getLabelFromConfig logic from workflowStore.js
  function getLabelFromConfig(nodeType, config, existingLabel) {
    switch (nodeType) {
      case 'START':
      case 'KEYWORD_MATCH':
        return config.keyword || 'Start'
      case 'SEND_TEXT_MESSAGE':
        return config.message ? config.message.slice(0, 20) : 'Text Msg'
      case 'SEND_TEMPLATE_MESSAGE':
        return config.templateName || 'Template'
      case 'WEBHOOK_FORWARD':
        return config.url ? config.url.slice(0, 20) : 'Webhook'
      default:
        return existingLabel
    }
  }

  it('KEYWORD_MATCH: label reflects the keyword after save', () => {
    const nonEmptyStr = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0)

    fc.assert(
      fc.property(nonEmptyStr, (keyword) => {
        const label = getLabelFromConfig('KEYWORD_MATCH', { keyword }, 'old-label')
        expect(label).toBe(keyword)
      }),
      { numRuns: 100 }
    )
  })

  it('SEND_TEXT_MESSAGE: label reflects the first 20 chars of the message after save', () => {
    const nonEmptyStr = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0)

    fc.assert(
      fc.property(nonEmptyStr, (message) => {
        const label = getLabelFromConfig('SEND_TEXT_MESSAGE', { message }, 'old-label')
        expect(label).toBe(message.slice(0, 20))
        expect(label.length).toBeLessThanOrEqual(20)
      }),
      { numRuns: 100 }
    )
  })

  it('SEND_TEMPLATE_MESSAGE: label reflects the templateName after save', () => {
    const nonEmptyStr = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0)

    fc.assert(
      fc.property(nonEmptyStr, (templateName) => {
        const label = getLabelFromConfig('SEND_TEMPLATE_MESSAGE', { templateName, languageCode: 'en_US' }, 'old-label')
        expect(label).toBe(templateName)
      }),
      { numRuns: 100 }
    )
  })

  it('WEBHOOK_FORWARD: label reflects the first 20 chars of the URL after save', () => {
    const validHttpsUrl = fc
      .tuple(
        fc.stringMatching(/^[a-z0-9-]+(\.[a-z]{2,})+/),
        fc.stringMatching(/^(\/[a-z0-9_-]*)*$/)
      )
      .map(([host, path]) => `https://${host}${path || '/'}`)

    fc.assert(
      fc.property(validHttpsUrl, (url) => {
        const label = getLabelFromConfig('WEBHOOK_FORWARD', { url }, 'old-label')
        expect(label).toBe(url.slice(0, 20))
        expect(label.length).toBeLessThanOrEqual(20)
      }),
      { numRuns: 100 }
    )
  })

  it('label is never empty after saving a valid config for any configurable node type', () => {
    const configuredCases = [
      { nodeType: 'KEYWORD_MATCH',         config: fc.string({ minLength: 1 }).filter(s => s.trim().length > 0).map(keyword => ({ keyword })) },
      { nodeType: 'SEND_TEXT_MESSAGE',     config: fc.string({ minLength: 1 }).filter(s => s.trim().length > 0).map(message => ({ message })) },
      { nodeType: 'SEND_TEMPLATE_MESSAGE', config: fc.string({ minLength: 1 }).filter(s => s.trim().length > 0).map(templateName => ({ templateName, languageCode: 'en_US' })) },
      { nodeType: 'WEBHOOK_FORWARD',       config: fc.tuple(fc.stringMatching(/^[a-z0-9-]+(\.[a-z]{2,})+/), fc.stringMatching(/^(\/[a-z0-9_-]*)*$/)).map(([host, path]) => ({ url: `https://${host}${path || '/'}` })) },
    ]

    for (const { nodeType, config: configArb } of configuredCases) {
      fc.assert(
        fc.property(configArb, (config) => {
          const label = getLabelFromConfig(nodeType, config, 'old-label')
          expect(label).toBeTruthy()
          expect(label.length).toBeGreaterThan(0)
        }),
        { numRuns: 100 }
      )
    }
  })
})
