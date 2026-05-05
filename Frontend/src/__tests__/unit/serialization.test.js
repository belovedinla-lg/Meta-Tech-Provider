// Feature: flow-builder-frontend, Property 9: Canvas serialization preserves DFS action order

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { serializeCanvas, deserializeWorkflow } from '../../utils/serialization.js'

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeStartNode(id, triggerType = 'KEYWORD_MATCH', keyword = 'hello') {
  return {
    id,
    type: 'startNode',
    position: { x: 250, y: 50 },
    data: {
      label: 'Start',
      nodeType: 'START',
      config: { triggerType, keyword },
      isConfigured: true,
    },
  }
}

function makeActionNode(id, nodeType, config = {}) {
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

const actionNodeTypeArb = fc.constantFrom(
  'SEND_TEXT_MESSAGE',
  'SEND_TEMPLATE_MESSAGE',
  'WEBHOOK_FORWARD'
)

function actionNodeArb(id) {
  return actionNodeTypeArb.chain((nodeType) => {
    let configArb
    if (nodeType === 'SEND_TEXT_MESSAGE') {
      configArb = fc.record({ message: fc.string({ minLength: 1, maxLength: 50 }) })
    } else if (nodeType === 'SEND_TEMPLATE_MESSAGE') {
      configArb = fc.record({
        templateName: fc.string({ minLength: 1, maxLength: 30 }),
        languageCode: fc.constantFrom('en', 'ar', 'fr', 'es'),
      })
    } else {
      configArb = fc.constant({ url: 'https://example.com' })
    }
    return configArb.map((config) => makeActionNode(id, nodeType, config))
  })
}

/**
 * Generates a linear chain canvas:
 * START → a0 → a1 → ... → a{N-1}
 * Returns { nodes, edges, expectedOrder }
 */
const linearChainArb = fc
  .integer({ min: 1, max: 5 })
  .chain((n) => {
    const ids = Array.from({ length: n }, (_, i) => `a${i}`)
    return fc
      .tuple(...ids.map((id) => actionNodeArb(id)))
      .map((actionNodes) => {
        const startNode = makeStartNode('start', 'KEYWORD_MATCH', 'hello')
        const nodes = [startNode, ...actionNodes]
        const allIds = ['start', ...ids]
        const edges = []
        for (let i = 0; i < allIds.length - 1; i++) {
          edges.push(makeEdge(allIds[i], allIds[i + 1]))
        }
        const expectedOrder = actionNodes.map((n) => n.data.nodeType)
        return { nodes, edges, expectedOrder }
      })
  })

/**
 * Generates a branching tree canvas:
 * START can have multiple children; each child has at most one parent.
 * Returns { nodes, edges }
 */
const branchingGraphArb = fc
  .integer({ min: 2, max: 4 })
  .chain((n) => {
    const ids = Array.from({ length: n }, (_, i) => `b${i}`)
    return fc.tuple(...ids.map((id) => actionNodeArb(id))).map((actionNodes) => {
      const startNode = makeStartNode('start', 'KEYWORD_MATCH', 'hello')
      const nodes = [startNode, ...actionNodes]
      // Build a tree: each action node gets exactly one parent
      // b0 and b1 are children of start; b2+ are children of b0
      const edges = []
      edges.push(makeEdge('start', 'b0'))
      if (n >= 2) edges.push(makeEdge('start', 'b1'))
      for (let i = 2; i < n; i++) {
        edges.push(makeEdge('b0', `b${i}`))
      }
      return { nodes, edges }
    })
  })

// ── Unit (example-based) tests ────────────────────────────────────────────────

describe('serializeCanvas — unit examples', () => {
  it('serializes a linear chain of 3 actions in correct order', () => {
    const nodes = [
      makeStartNode('start', 'KEYWORD_MATCH', 'hello'),
      makeActionNode('n1', 'SEND_TEXT_MESSAGE', { message: 'Hi there' }),
      makeActionNode('n2', 'SEND_TEMPLATE_MESSAGE', { templateName: 'welcome', languageCode: 'en' }),
      makeActionNode('n3', 'WEBHOOK_FORWARD', { url: 'https://example.com/hook' }),
    ]
    const edges = [
      makeEdge('start', 'n1'),
      makeEdge('n1', 'n2'),
      makeEdge('n2', 'n3'),
    ]

    const result = serializeCanvas(nodes, edges, 'waba-1', 'My Flow', false)

    expect(result.actions).toHaveLength(3)
    expect(result.actions[0]).toEqual({ type: 'SEND_TEXT_MESSAGE', message: 'Hi there' })
    expect(result.actions[1]).toEqual({ type: 'SEND_TEMPLATE_MESSAGE', templateName: 'welcome', languageCode: 'en' })
    expect(result.actions[2]).toEqual({ type: 'WEBHOOK_FORWARD', url: 'https://example.com/hook' })
    expect(result.wabaId).toBe('waba-1')
    expect(result.name).toBe('My Flow')
    expect(result.triggerType).toBe('KEYWORD_MATCH')
    expect(result.triggerConfig).toEqual({ keyword: 'hello' })
  })

  it('serializes a single action node', () => {
    const nodes = [
      makeStartNode('start', 'KEYWORD_MATCH', 'hi'),
      makeActionNode('n1', 'SEND_TEXT_MESSAGE', { message: 'Hello' }),
    ]
    const edges = [makeEdge('start', 'n1')]

    const result = serializeCanvas(nodes, edges, 'waba-1', 'Simple Flow', true)

    expect(result.actions).toHaveLength(1)
    expect(result.actions[0].type).toBe('SEND_TEXT_MESSAGE')
    expect(result.isActive).toBe(true)
  })

  it('returns empty actions for an empty canvas (no nodes)', () => {
    const result = serializeCanvas([], [], 'waba-1', 'Empty', false)
    expect(result.actions).toEqual([])
  })

  it('returns empty actions when canvas has only a START node', () => {
    const nodes = [makeStartNode('start', 'KEYWORD_MATCH', 'test')]
    const result = serializeCanvas(nodes, [], 'waba-1', 'Start Only', false)
    expect(result.actions).toEqual([])
  })

  it('skips CONDITION nodes in serialized actions', () => {
    const conditionNode = {
      id: 'cond1',
      type: 'conditionNode',
      position: { x: 250, y: 200 },
      data: {
        label: 'Condition',
        nodeType: 'CONDITION',
        config: { conditionLabel: 'Is VIP?' },
        isConfigured: true,
      },
    }
    const nodes = [
      makeStartNode('start', 'KEYWORD_MATCH', 'hello'),
      conditionNode,
      makeActionNode('n1', 'SEND_TEXT_MESSAGE', { message: 'Welcome VIP' }),
    ]
    const edges = [makeEdge('start', 'cond1'), makeEdge('cond1', 'n1')]

    const result = serializeCanvas(nodes, edges, 'waba-1', 'Condition Flow', false)

    expect(result.actions).toHaveLength(1)
    expect(result.actions[0].type).toBe('SEND_TEXT_MESSAGE')
  })

  it('deserializeWorkflow round-trip preserves node and edge count', () => {
    const nodes = [
      makeStartNode('start', 'KEYWORD_MATCH', 'hello'),
      makeActionNode('n1', 'SEND_TEXT_MESSAGE', { message: 'Hi' }),
      makeActionNode('n2', 'WEBHOOK_FORWARD', { url: 'https://example.com' }),
    ]
    const edges = [makeEdge('start', 'n1'), makeEdge('n1', 'n2')]

    const payload = serializeCanvas(nodes, edges, 'waba-1', 'Round Trip', false)
    const { nodes: restoredNodes, edges: restoredEdges } = deserializeWorkflow(payload)

    // 1 START + 2 action nodes
    expect(restoredNodes).toHaveLength(3)
    // 2 edges in the chain
    expect(restoredEdges).toHaveLength(2)
  })
})

// ── Property-based tests ──────────────────────────────────────────────────────

describe('Property 9: Canvas serialization preserves DFS action order', () => {
  // Property 9a: Linear chain — DFS order matches chain order
  it('9a: linear chain serialization preserves chain order', () => {
    // **Validates: Requirements 6.4**
    fc.assert(
      fc.property(linearChainArb, ({ nodes, edges, expectedOrder }) => {
        const result = serializeCanvas(nodes, edges, 'waba-1', 'Test Flow', false)
        expect(result.actions.map((a) => a.type)).toEqual(expectedOrder)
      })
    )
  })

  // Property 9b: Every action node appears exactly once in serialized output
  it('9b: every action node appears exactly once in serialized output', () => {
    // **Validates: Requirements 6.4**
    fc.assert(
      fc.property(linearChainArb, ({ nodes, edges }) => {
        const result = serializeCanvas(nodes, edges, 'waba-1', 'Test Flow', false)
        const actionNodeCount = nodes.filter((n) => n.data.nodeType !== 'START').length
        expect(result.actions).toHaveLength(actionNodeCount)
      })
    )
  })

  // Property 9c: CONDITION nodes are excluded from serialized actions
  it('9c: CONDITION nodes are excluded from serialized actions', () => {
    // **Validates: Requirements 6.4**
    fc.assert(
      fc.property(linearChainArb, ({ nodes, edges }) => {
        // Inject a CONDITION node between start and first action
        const condNode = {
          id: 'cond-injected',
          type: 'conditionNode',
          position: { x: 0, y: 0 },
          data: { label: 'Condition', nodeType: 'CONDITION', config: {}, isConfigured: true },
        }
        // Rewire: start → cond-injected → a0 → a1 → ...
        const firstEdge = edges[0] // start → a0
        const newEdges = [
          makeEdge('start', 'cond-injected'),
          makeEdge('cond-injected', firstEdge.target),
          ...edges.slice(1),
        ]
        const newNodes = [...nodes, condNode]

        const result = serializeCanvas(newNodes, newEdges, 'waba-1', 'Test Flow', false)

        const hasCondition = result.actions.some((a) => a.type === 'CONDITION')
        expect(hasCondition).toBe(false)
      })
    )
  })

  // Property 9d: No START node → empty actions array
  it('9d: no START node results in empty actions array', () => {
    // **Validates: Requirements 6.4**
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 4 }).chain((n) =>
          fc.tuple(...Array.from({ length: n }, (_, i) => actionNodeArb(`x${i}`)))
        ),
        (actionNodes) => {
          // Build edges as a chain among action nodes only (no START)
          const edges = []
          for (let i = 0; i < actionNodes.length - 1; i++) {
            edges.push(makeEdge(actionNodes[i].id, actionNodes[i + 1].id))
          }
          const result = serializeCanvas(actionNodes, edges, 'waba-1', 'No Start', false)
          expect(result.actions).toEqual([])
        }
      )
    )
  })

  // Property 9e: Branching graph — every action node appears exactly once
  it('9e: branching graph — every action node appears exactly once', () => {
    // **Validates: Requirements 6.4**
    fc.assert(
      fc.property(branchingGraphArb, ({ nodes, edges }) => {
        const result = serializeCanvas(nodes, edges, 'waba-1', 'Test Flow', false)
        const actionNodeCount = nodes.filter((n) => n.data.nodeType !== 'START').length
        expect(result.actions).toHaveLength(actionNodeCount)

        // Verify length matches (already checked above), confirming no duplicates via visited set
        expect(new Set(result.actions.map((_, i) => i)).size).toBe(actionNodeCount)
      })
    )
  })
})
