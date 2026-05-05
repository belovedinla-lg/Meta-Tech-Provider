import { v4 as uuidv4 } from 'uuid'
import { NODE_TYPE_REGISTRY } from '../components/flow/nodeTypeRegistry'

// ─── Trigger node detection ───────────────────────────────────────────────────
function isTriggerNode(node) {
  const nt = node.data?.nodeType
  return (
    NODE_TYPE_REGISTRY[nt]?.isTrigger === true ||
    node.type === 'webhookTriggerNode' ||
    node.type === 'startNode'
  )
}

// ─── Map frontend nodeType → backend TriggerType enum ────────────────────────
const TRIGGER_TYPE_MAP = {
  webhookTrigger:        'KEYWORD_MATCH',
  KEYWORD_MATCH:         'KEYWORD_MATCH',
  MESSAGE_RECEIVED:      'MESSAGE_RECEIVED',
  ACCOUNT_STATUS_CHANGE: 'ACCOUNT_STATUS_CHANGE',
}

/**
 * Serialize the React Flow canvas into a WorkflowRequest payload.
 *
 * Each action carries its node id and next-pointers (`nextId`, or
 * `nextTrueId`/`nextFalseId` for condition nodes) so the backend can
 * traverse branches at runtime. The first action in the array is
 * always the one connected to the trigger.
 */
export function serializeCanvas(nodes, edges, wabaId, name, isActive, fallbackMessage) {
  const triggerNode = nodes.find(isTriggerNode)
  const triggerNodeType = triggerNode?.data?.nodeType ?? 'webhookTrigger'
  const triggerType = TRIGGER_TYPE_MAP[triggerNodeType] ?? 'KEYWORD_MATCH'

  const triggerConfig = {}
  const tc = triggerNode?.data?.config ?? {}
  if (tc.keyword) triggerConfig.keyword = tc.keyword
  if (tc.triggerType) triggerConfig.triggerType = tc.triggerType

  // Adjacency by source node — each entry { target, handle? }.
  const adj = new Map()
  for (const edge of edges) {
    if (!adj.has(edge.source)) adj.set(edge.source, [])
    adj.get(edge.source).push({ target: edge.target, handle: edge.sourceHandle })
  }

  const actionNodes = nodes.filter((n) => !isTriggerNode(n))

  const actions = actionNodes.map((node) => {
    const nt = node.data?.nodeType ?? node.type
    const config = node.data?.config ?? {}
    const action = {
      id: node.id,
      type: nt,
      label: node.data?.label ?? nt,
      ...config,
    }
    const outgoing = adj.get(node.id) ?? []
    if (nt === 'condition') {
      const trueEdge = outgoing.find((o) => o.handle === 'true')
      const falseEdge = outgoing.find((o) => o.handle === 'false')
      action.nextTrueId = trueEdge?.target ?? null
      action.nextFalseId = falseEdge?.target ?? null
    } else if (nt === 'buttonMessage') {
      // Per-button routing only. Edges without a btn-N sourceHandle are orphans
      // (left over from pre-handle data) and we drop them rather than reviving as nextId.
      const map = {}
      for (const o of outgoing) {
        if (o.handle && o.handle.startsWith('btn-')) map[o.handle] = o.target
      }
      action.buttonNextIds = map
      action.nextId = null
    } else if (nt === 'listMessage') {
      const map = {}
      for (const o of outgoing) {
        if (o.handle && o.handle.startsWith('row-')) map[o.handle] = o.target
      }
      action.rowNextIds = map
      action.nextId = null
    } else {
      action.nextId = outgoing[0]?.target ?? null
    }
    return action
  })

  // Move the action connected to the trigger to index 0 so the engine has a clear start.
  if (triggerNode) {
    const triggerOutgoing = adj.get(triggerNode.id) ?? []
    const firstActionId = triggerOutgoing[0]?.target
    if (firstActionId) {
      const idx = actions.findIndex((a) => a.id === firstActionId)
      if (idx > 0) {
        const [first] = actions.splice(idx, 1)
        actions.unshift(first)
      }
    }
  }

  if (actions.length === 0) {
    actions.push({ id: 'auto-1', type: 'textMessage', label: 'Text Message', messageContent: 'Hello!' })
  }

  return { wabaId, name, triggerType, triggerConfig, actions, isActive, fallbackMessage }
}

/**
 * Deserialize a backend WorkflowResponse back into React Flow nodes + edges.
 *
 * Two formats supported:
 *  - Graph: each action has `id` plus `nextId` (or `nextTrueId`/`nextFalseId`
 *    for condition). Edges are reconstructed from these pointers.
 *  - Legacy linear: no ids — chain actions in array order.
 */
export function deserializeWorkflow(workflow) {
  const { triggerType, triggerConfig = {}, actions = [] } = workflow

  const isGraph = actions.length > 0 && !!actions[0].id

  const nodes = []
  const edges = []

  // Trigger node always gets a fresh id.
  const triggerId = uuidv4()
  nodes.push({
    id: triggerId,
    type: 'webhookTriggerNode',
    position: { x: 300, y: 80 },
    data: {
      label: 'Webhook Trigger',
      nodeType: 'webhookTrigger',
      config: { triggerType, ...triggerConfig },
      isConfigured: true,
      isTrigger: true,
    },
  })

  if (!isGraph) {
    // ── Legacy: chain actions in array order ──
    const nodeIds = [triggerId]
    const HORIZONTAL_SPACING = 280
    const START_X = 300
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i]
      const nodeId = uuidv4()
      nodeIds.push(nodeId)
      const nt = action.type ?? 'textMessage'
      const reg = NODE_TYPE_REGISTRY[nt]
      const { type: _t, label: _l, ...config } = action
      nodes.push({
        id: nodeId,
        type: reg?.component ?? 'textMessageNode',
        position: { x: START_X + (i + 1) * HORIZONTAL_SPACING, y: 80 },
        data: {
          label: action.label || reg?.label || nt,
          nodeType: nt,
          config,
          isConfigured: true,
          isTrigger: false,
        },
      })
    }
    for (let i = 0; i < nodeIds.length - 1; i++) {
      edges.push(buildEdge(nodeIds[i], nodeIds[i + 1]))
    }
    return { nodes, edges }
  }

  // ── Graph format: rebuild from id + next pointers ──
  // Use the saved node id directly (avoids id rewriting and lookup churn).
  // Layout: simple BFS from trigger placing each rank in a column.
  const idIndex = new Map(actions.map((a, i) => [a.id, i]))
  const COL = 280
  const ROW = 160

  // Trigger → first action
  if (actions[0]) {
    edges.push(buildEdge(triggerId, actions[0].id))
  }

  // Place nodes via BFS; column = depth, row = sibling index.
  const depth = new Map()
  const queue = [{ id: actions[0]?.id, d: 0 }]
  depth.set(actions[0]?.id, 0)
  while (queue.length) {
    const { id, d } = queue.shift()
    if (!id) continue
    const a = actions[idIndex.get(id)]
    if (!a) continue
    let targets
    if (a.type === 'condition') {
      targets = [a.nextTrueId, a.nextFalseId]
    } else if (a.type === 'buttonMessage') {
      targets = [...Object.values(a.buttonNextIds ?? {}), a.nextId]
    } else if (a.type === 'listMessage') {
      targets = [...Object.values(a.rowNextIds ?? {}), a.nextId]
    } else {
      targets = [a.nextId]
    }
    for (const t of targets) {
      if (t && !depth.has(t)) {
        depth.set(t, d + 1)
        queue.push({ id: t, d: d + 1 })
      }
    }
  }
  const rowsByDepth = new Map()
  for (const action of actions) {
    const d = depth.get(action.id) ?? 0
    rowsByDepth.set(d, (rowsByDepth.get(d) ?? 0) + 1)
    const row = rowsByDepth.get(d) - 1
    const nt = action.type ?? 'textMessage'
    const reg = NODE_TYPE_REGISTRY[nt]
    const { type: _t, label: _l, id: _i, nextId: _n, nextTrueId: _nt, nextFalseId: _nf, ...config } = action
    nodes.push({
      id: action.id,
      type: reg?.component ?? 'textMessageNode',
      position: { x: 300 + (d + 1) * COL, y: 80 + row * ROW },
      data: {
        label: action.label || reg?.label || nt,
        nodeType: nt,
        config,
        isConfigured: true,
        isTrigger: false,
      },
    })
  }

  for (const a of actions) {
    if (a.type === 'condition') {
      if (a.nextTrueId) edges.push(buildEdge(a.id, a.nextTrueId, 'true'))
      if (a.nextFalseId) edges.push(buildEdge(a.id, a.nextFalseId, 'false'))
    } else if (a.type === 'buttonMessage') {
      const map = { ...(a.buttonNextIds ?? {}) }
      // Legacy migration: a bare nextId from the old serializer becomes btn-0's route
      // (one-time, only fills the slot if it isn't already wired).
      if (a.nextId && !map['btn-0']) map['btn-0'] = a.nextId
      for (const [handle, target] of Object.entries(map)) {
        if (target) edges.push(buildEdge(a.id, target, handle))
      }
    } else if (a.type === 'listMessage') {
      const map = { ...(a.rowNextIds ?? {}) }
      if (a.nextId && !map['row-0']) map['row-0'] = a.nextId
      for (const [handle, target] of Object.entries(map)) {
        if (target) edges.push(buildEdge(a.id, target, handle))
      }
    } else if (a.nextId) {
      edges.push(buildEdge(a.id, a.nextId))
    }
  }

  return { nodes, edges }
}

function buildEdge(source, target, sourceHandle) {
  const edge = {
    id: `edge-${source}-${target}-${sourceHandle ?? 'default'}`,
    source,
    target,
    type: 'smoothstep',
    animated: true,
    style: { stroke: '#9CA3AF', strokeWidth: 2 },
    markerEnd: { type: 'arrowclosed', color: '#6B7280' },
  }
  if (sourceHandle) edge.sourceHandle = sourceHandle
  return edge
}
