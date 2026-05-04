// Feature: flow-builder-frontend, Property 8: Cycle detection prevents circular edges
// Validates: Requirements 4.2

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { hasCycle } from '../../utils/graphUtils.js'

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Build a minimal canvas node object from an id string.
 */
function makeNode(id) {
  return {
    id,
    type: 'messageNode',
    position: { x: 0, y: 0 },
    data: { label: id, nodeType: 'SEND_TEXT_MESSAGE', config: {}, isConfigured: false },
  }
}

/**
 * Build a canvas edge object.
 */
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
 * Generates an array of N unique node-id strings: ['n0', 'n1', ..., 'n{N-1}'].
 * N is drawn from [2, 8] to keep tests fast while covering interesting graphs.
 */
const nodeIdsArb = fc
  .integer({ min: 2, max: 8 })
  .map((n) => Array.from({ length: n }, (_, i) => `n${i}`))

/**
 * Given a list of node ids, generates a DAG by only allowing edges from
 * lower-index nodes to higher-index nodes (i → j where i < j).
 * This guarantees the generated graph is acyclic.
 */
function dagEdgesArb(ids) {
  // Collect all possible forward edges
  const possibleEdges = []
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      possibleEdges.push({ source: ids[i], target: ids[j] })
    }
  }
  if (possibleEdges.length === 0) return fc.constant([])
  // Pick a random subset of those forward edges
  return fc.subarray(possibleEdges)
}

/**
 * Generates a { nodes, edges } pair that is guaranteed to be a DAG.
 */
const dagArb = nodeIdsArb.chain((ids) =>
  dagEdgesArb(ids).map((rawEdges) => ({
    nodes: ids.map(makeNode),
    edges: rawEdges.map((e) => makeEdge(e.source, e.target)),
  }))
)

/**
 * Generates a DAG plus a "safe" new edge (one that does NOT create a cycle).
 * A safe edge goes from a lower-index node to a higher-index node and is not
 * already present in the edge list.
 */
const dagWithSafeEdgeArb = nodeIdsArb.chain((ids) =>
  dagEdgesArb(ids).chain((rawEdges) => {
    const existingSet = new Set(rawEdges.map((e) => `${e.source}->${e.target}`))
    const safeOptions = []
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const key = `${ids[i]}->${ids[j]}`
        if (!existingSet.has(key)) {
          safeOptions.push({ source: ids[i], target: ids[j] })
        }
      }
    }
    if (safeOptions.length === 0) {
      // No safe edge available — skip by returning the same dag with no new edge
      return fc.constant({
        nodes: ids.map(makeNode),
        edges: rawEdges.map((e) => makeEdge(e.source, e.target)),
        newEdge: null,
      })
    }
    return fc.constantFrom(...safeOptions).map((newRaw) => ({
      nodes: ids.map(makeNode),
      edges: rawEdges.map((e) => makeEdge(e.source, e.target)),
      newEdge: makeEdge(newRaw.source, newRaw.target),
    }))
  })
)

/**
 * Generates a DAG with at least one edge, plus a back-edge that creates a cycle.
 * A back-edge goes from a higher-index node back to a lower-index node where a
 * forward path already exists (guaranteed by the DAG construction).
 */
const dagWithBackEdgeArb = fc
  .integer({ min: 2, max: 8 })
  .chain((n) => {
    const ids = Array.from({ length: n }, (_, i) => `n${i}`)
    // Require at least one forward edge so we have a real path to reverse
    const possibleEdges = []
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        possibleEdges.push({ source: ids[i], target: ids[j] })
      }
    }
    return fc
      .subarray(possibleEdges, { minLength: 1 })
      .chain((rawEdges) => {
        // Pick any existing forward edge and reverse it to create a back-edge
        return fc.constantFrom(...rawEdges).map((chosenEdge) => ({
          nodes: ids.map(makeNode),
          edges: rawEdges.map((e) => makeEdge(e.source, e.target)),
          backEdge: makeEdge(chosenEdge.target, chosenEdge.source),
        }))
      })
  })

// ── Unit tests ────────────────────────────────────────────────────────────────

describe('hasCycle — unit examples', () => {
  it('returns false for an empty graph', () => {
    expect(hasCycle([], [])).toBe(false)
  })

  it('returns false for a single node with no edges', () => {
    expect(hasCycle([makeNode('a')], [])).toBe(false)
  })

  it('returns false for a simple linear chain A→B→C', () => {
    const nodes = ['a', 'b', 'c'].map(makeNode)
    const edges = [makeEdge('a', 'b'), makeEdge('b', 'c')]
    expect(hasCycle(nodes, edges)).toBe(false)
  })

  it('returns true for a simple cycle A→B→A', () => {
    const nodes = ['a', 'b'].map(makeNode)
    const edges = [makeEdge('a', 'b'), makeEdge('b', 'a')]
    expect(hasCycle(nodes, edges)).toBe(true)
  })

  it('returns true for a self-loop A→A', () => {
    const nodes = [makeNode('a')]
    const edges = [makeEdge('a', 'a')]
    expect(hasCycle(nodes, edges)).toBe(true)
  })

  it('returns true for a three-node cycle A→B→C→A', () => {
    const nodes = ['a', 'b', 'c'].map(makeNode)
    const edges = [makeEdge('a', 'b'), makeEdge('b', 'c'), makeEdge('c', 'a')]
    expect(hasCycle(nodes, edges)).toBe(true)
  })

  it('returns false for a diamond DAG A→B, A→C, B→D, C→D', () => {
    const nodes = ['a', 'b', 'c', 'd'].map(makeNode)
    const edges = [
      makeEdge('a', 'b'),
      makeEdge('a', 'c'),
      makeEdge('b', 'd'),
      makeEdge('c', 'd'),
    ]
    expect(hasCycle(nodes, edges)).toBe(false)
  })
})

// ── Property-based tests ──────────────────────────────────────────────────────

describe('Property 8: Cycle detection prevents circular edges', () => {
  it('DAG property: hasCycle returns false for any valid DAG', () => {
    fc.assert(
      fc.property(dagArb, ({ nodes, edges }) => {
        expect(hasCycle(nodes, edges)).toBe(false)
      })
    )
  })

  it('DAG property: adding a safe (non-cycle) edge to a DAG still returns false', () => {
    fc.assert(
      fc.property(dagWithSafeEdgeArb, ({ nodes, edges, newEdge }) => {
        if (newEdge === null) return // no safe edge available — skip
        const edgesWithNew = [...edges, newEdge]
        expect(hasCycle(nodes, edgesWithNew)).toBe(false)
      })
    )
  })

  it('Cycle detection property: adding a back-edge to a DAG returns true', () => {
    fc.assert(
      fc.property(dagWithBackEdgeArb, ({ nodes, edges, backEdge }) => {
        const edgesWithBack = [...edges, backEdge]
        expect(hasCycle(nodes, edgesWithBack)).toBe(true)
      })
    )
  })

  it('Self-loop property: an edge where source === target is always a cycle', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 10 }).filter((s) => /^[a-z0-9]+$/.test(s)),
        (id) => {
          const nodes = [makeNode(id)]
          const edges = [makeEdge(id, id)]
          expect(hasCycle(nodes, edges)).toBe(true)
        }
      )
    )
  })
})
