/**
 * Detects whether the given set of edges contains a cycle using DFS.
 *
 * @param {Array} nodes  - Array of canvas node objects (each with an `id` field)
 * @param {Array} edges  - Array of edge objects (each with `source` and `target` fields).
 *                         To test whether adding a new edge would create a cycle, include
 *                         that edge in this array before calling.
 * @returns {boolean}    - true if a cycle exists, false otherwise
 */
export function hasCycle(nodes, edges) {
  // Build adjacency list
  const adj = new Map()
  for (const node of nodes) {
    adj.set(node.id, [])
  }
  for (const edge of edges) {
    if (!adj.has(edge.source)) adj.set(edge.source, [])
    const targets = adj.get(edge.source)
    targets.push(edge.target)
  }

  const WHITE = 0 // unvisited
  const GRAY  = 1 // in current DFS path
  const BLACK = 2 // fully processed

  const color = new Map()
  for (const id of adj.keys()) {
    color.set(id, WHITE)
  }

  function dfs(nodeId) {
    color.set(nodeId, GRAY)
    for (const neighbor of (adj.get(nodeId) ?? [])) {
      if (color.get(neighbor) === GRAY) return true  // back-edge → cycle
      if (color.get(neighbor) === WHITE && dfs(neighbor)) return true
    }
    color.set(nodeId, BLACK)
    return false
  }

  for (const id of adj.keys()) {
    if (color.get(id) === WHITE) {
      if (dfs(id)) return true
    }
  }

  return false
}
