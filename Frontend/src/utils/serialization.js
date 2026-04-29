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
 * Action nodes are stored with their frontend nodeType so the canvas
 * can be perfectly restored on load.
 */
export function serializeCanvas(nodes, edges, wabaId, name, isActive) {
  // Find trigger node
  const triggerNode = nodes.find(isTriggerNode)
  const triggerNodeType = triggerNode?.data?.nodeType ?? 'webhookTrigger'
  const triggerType = TRIGGER_TYPE_MAP[triggerNodeType] ?? 'KEYWORD_MATCH'

  // Build triggerConfig
  const triggerConfig = {}
  const tc = triggerNode?.data?.config ?? {}
  if (tc.keyword) triggerConfig.keyword = tc.keyword
  if (tc.triggerType) triggerConfig.triggerType = tc.triggerType

  // Build adjacency list
  const adj = new Map()
  for (const edge of edges) {
    if (!adj.has(edge.source)) adj.set(edge.source, [])
    adj.get(edge.source).push(edge.target)
  }

  // DFS from trigger to collect action nodes in order
  const visited = new Set()
  const actionNodes = []
  const nodeMap = new Map(nodes.map((n) => [n.id, n]))

  function dfs(nodeId) {
    if (visited.has(nodeId)) return
    visited.add(nodeId)
    const node = nodeMap.get(nodeId)
    if (node && !isTriggerNode(node)) {
      actionNodes.push(node)
    }
    for (const nb of adj.get(nodeId) ?? []) dfs(nb)
  }

  if (triggerNode) dfs(triggerNode.id)

  // Map each action node to a backend action object
  // Store the frontend nodeType so we can restore the exact node on load
  const actions = actionNodes.map((node) => {
    const nt = node.data?.nodeType ?? node.type
    const config = node.data?.config ?? {}
    return {
      type: nt,           // stored as-is — backend now accepts all types
      label: node.data?.label ?? nt,
      ...config,          // spread all config fields
    }
  })

  // Backend requires at least one action
  if (actions.length === 0) {
    actions.push({ type: 'textMessage', label: 'Text Message', messageContent: 'Hello!' })
  }

  return { wabaId, name, triggerType, triggerConfig, actions, isActive }
}

/**
 * Deserialize a backend WorkflowResponse back into React Flow nodes + edges.
 * Restores the exact frontend node types that were saved.
 */
export function deserializeWorkflow(workflow) {
  const { triggerType, triggerConfig = {}, actions = [] } = workflow

  const nodes = []
  const edges = []

  // Create trigger node
  const startId = uuidv4()
  nodes.push({
    id: startId,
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

  // Create action nodes — restore exact frontend nodeType
  const nodeIds = [startId]
  const HORIZONTAL_SPACING = 280
  const START_X = 300

  for (let i = 0; i < actions.length; i++) {
    const action = actions[i]
    const nodeId = uuidv4()
    nodeIds.push(nodeId)

    // action.type is the frontend nodeType (e.g. "textMessage", "condition")
    const nt = action.type ?? 'textMessage'
    const registryEntry = NODE_TYPE_REGISTRY[nt]
    const componentType = registryEntry?.component ?? 'textMessageNode'
    const label = action.label || registryEntry?.label || nt

    // Reconstruct config from action fields (exclude type and label)
    const { type: _t, label: _l, ...config } = action

    nodes.push({
      id: nodeId,
      type: componentType,
      position: { x: START_X + (i + 1) * HORIZONTAL_SPACING, y: 80 },
      data: {
        label,
        nodeType: nt,
        config,
        isConfigured: true,
        isTrigger: false,
      },
    })
  }

  // Linear chain edges
  for (let i = 0; i < nodeIds.length - 1; i++) {
    edges.push({
      id: `edge-${nodeIds[i]}-${nodeIds[i + 1]}`,
      source: nodeIds[i],
      target: nodeIds[i + 1],
      type: 'smoothstep',
      animated: true,
      style: { stroke: '#9CA3AF', strokeWidth: 2 },
      markerEnd: { type: 'arrowclosed', color: '#6B7280' },
    })
  }

  return { nodes, edges }
}
