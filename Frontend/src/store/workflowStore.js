import { create } from 'zustand'
import { applyNodeChanges, applyEdgeChanges, addEdge } from '@xyflow/react'
import { v4 as uuidv4 } from 'uuid'
import toast from 'react-hot-toast'
import { workflowService } from '../services/workflowService'
import { NODE_TYPE_REGISTRY } from '../components/flow/nodeTypeRegistry'

// ─── Synchronous helpers ──────────────────────────────────────────────────────

/** Map a logical nodeType string → React Flow component type string */
function getComponentType(nodeType) {
  return NODE_TYPE_REGISTRY[nodeType]?.component ?? 'textMessageNode'
}

/** Map a logical nodeType string → display label */
function getLabel(nodeType) {
  return NODE_TYPE_REGISTRY[nodeType]?.label ?? nodeType
}

/** Is this nodeType a trigger? */
function isTriggerType(nodeType) {
  return NODE_TYPE_REGISTRY[nodeType]?.isTrigger === true
}

/** Derive a display label from saved config */
function getLabelFromConfig(nodeType, config, existingLabel) {
  switch (nodeType) {
    case 'webhookTrigger':
      return config.keyword ? `Keyword: ${config.keyword}` : 'Webhook Trigger'
    case 'textMessage':
      return config.messageContent ? config.messageContent.slice(0, 24) : 'Text Message'
    case 'templateMessage':
      return config.templateName || 'Template Message'
    case 'apiRequest':
      return config.url ? `${config.method || 'GET'} ${config.url.slice(0, 20)}` : 'API Request'
    default:
      return existingLabel
  }
}

// ─── Draft debounce ───────────────────────────────────────────────────────────
let draftTimer = null

// ─── Default state ────────────────────────────────────────────────────────────
const defaultCurrentWorkflow = {
  id: null,
  name: 'Untitled Flow',
  wabaId: '',
  isActive: false,
  fallbackMessage: '',
  isDirty: false,
  isSaving: false,
  saveError: null,
}

// ─── Store ────────────────────────────────────────────────────────────────────
const useWorkflowStore = create((set, get) => ({

  // ── Workflow List ────────────────────────────────────────────
  workflows: [],
  workflowsLoading: false,
  workflowsError: null,

  fetchWorkflows: async () => {
    set({ workflowsLoading: true, workflowsError: null })
    try {
      const wabaId = localStorage.getItem('wabaId') || null
      const response = await workflowService.getAll(wabaId)
      const data = response.data
      const workflows = Array.isArray(data)
        ? data
        : Array.isArray(data?.content) ? data.content : []
      set({ workflows, workflowsLoading: false })
    } catch (error) {
      const message = error.response
        ? `Error ${error.response.status}: Failed to load workflows`
        : 'Network error. Check your connection and that the backend is running on port 8081.'
      set({ workflowsError: message, workflowsLoading: false })
    }
  },

  // ── Editor ───────────────────────────────────────────────────
  currentWorkflow: { ...defaultCurrentWorkflow },

  initNewWorkflow: (wabaId) => {
    const startNode = {
      id: uuidv4(),
      type: 'webhookTriggerNode',
      position: { x: 300, y: 120 },
      data: {
        label: 'Webhook Trigger',
        nodeType: 'webhookTrigger',
        config: { triggerType: 'KEYWORD_MATCH', keyword: '' },
        isConfigured: false,
        isTrigger: true,
      },
    }
    set({
      currentWorkflow: { ...defaultCurrentWorkflow, wabaId: wabaId || '' },
      nodes: [startNode],
      edges: [],
      configModalNode: null,
      selectedNodeId: null,
      _history: [],
      _future: [],
      canUndo: false,
      canRedo: false,
    })
  },

  loadWorkflow: async (id) => {
    set({ workflowsLoading: true })
    try {
      const response = await workflowService.getById(id)
      const workflow = response.data

      // Deserialize inline (no lazy import)
      const { deserializeWorkflow } = await import('../utils/serialization')
      const { nodes, edges } = deserializeWorkflow(workflow)

      set({
        currentWorkflow: {
          id: workflow.id,
          name: workflow.name,
          wabaId: workflow.wabaId,
          isActive: workflow.isActive ?? workflow.active ?? false,
          fallbackMessage: workflow.fallbackMessage ?? '',
          isDirty: false,
          isSaving: false,
          saveError: null,
        },
        nodes,
        edges,
        workflowsLoading: false,
        selectedNodeId: null,
      })
    } catch (error) {
      set({ workflowsLoading: false })
      toast.error(
        error.response
          ? `Error ${error.response.status}: Failed to load workflow`
          : 'Network error. Please check your connection.'
      )
    }
  },

  setFlowName: (name) => {
    set((state) => ({
      currentWorkflow: { ...state.currentWorkflow, name, isDirty: true },
    }))
    get().saveDraft()
  },

  setFallbackMessage: (fallbackMessage) => {
    set((state) => ({
      currentWorkflow: { ...state.currentWorkflow, fallbackMessage, isDirty: true },
    }))
    get().saveDraft()
  },

  setWabaId: (wabaId) => {
    set((state) => ({
      currentWorkflow: { ...state.currentWorkflow, wabaId },
    }))
    if (wabaId) localStorage.setItem('wabaId', wabaId)
  },

  saveWorkflow: async () => {
    const { currentWorkflow, nodes, edges } = get()

    if (!currentWorkflow.wabaId) {
      toast.error('Please enter a WABA ID before saving.')
      return
    }

    set((state) => ({
      currentWorkflow: { ...state.currentWorkflow, isSaving: true, saveError: null },
    }))

    try {
      const { serializeCanvas } = await import('../utils/serialization')
      const payload = serializeCanvas(
        nodes, edges,
        currentWorkflow.wabaId,
        currentWorkflow.name,
        currentWorkflow.isActive,
        currentWorkflow.fallbackMessage
      )

      let response
      if (currentWorkflow.id === null) {
        response = await workflowService.create(payload)
      } else {
        response = await workflowService.update(currentWorkflow.id, payload)
      }

      const savedId = response.data?.id ?? currentWorkflow.id
      sessionStorage.removeItem(`flow_draft_${currentWorkflow.id ?? 'new'}`)

      set((state) => ({
        currentWorkflow: {
          ...state.currentWorkflow,
          id: savedId,
          isDirty: false,
          isSaving: false,
          saveError: null,
        },
      }))

      if (savedId && currentWorkflow.id === null) {
        window.history.pushState({}, '', `/flows/${savedId}`)
      }

      toast.success('Workflow saved successfully!')
    } catch (error) {
      const status = error.response?.status
      let errorMessage
      if (status === 400) {
        const body = error.response?.data
        errorMessage = (typeof body === 'string' ? body : body?.message) || 'Validation error'
      } else if (status === 404) {
        errorMessage = 'Customer not found for this WABA ID. Make sure the customer is onboarded first.'
      } else {
        errorMessage = error.response
          ? `Error ${status}: Something went wrong`
          : 'Network error. Is the backend running?'
      }
      toast.error(errorMessage)
      set((state) => ({
        currentWorkflow: { ...state.currentWorkflow, isSaving: false, saveError: errorMessage },
      }))
    }
  },

  deleteWorkflow: async () => {
    const { currentWorkflow } = get()
    if (!currentWorkflow.id) return
    try {
      await workflowService.delete(currentWorkflow.id)
      toast.success('Workflow deleted')
      window.location.href = '/flows'
    } catch (error) {
      const status = error.response?.status
      if (status === 404) toast.error('Workflow not found')
      else toast.error(error.response ? `Error ${status}: Delete failed` : 'Network error.')
      window.location.href = '/flows'
    }
  },

  toggleActive: async () => {
    const { currentWorkflow } = get()
    if (!currentWorkflow.id) return

    const prev = currentWorkflow.isActive
    const next = !prev

    set((state) => ({
      currentWorkflow: { ...state.currentWorkflow, isActive: next },
    }))

    try {
      await workflowService.updateStatus(currentWorkflow.id, next)
      toast.success(`Workflow ${next ? 'published' : 'unpublished'}`)
    } catch (error) {
      set((state) => ({
        currentWorkflow: { ...state.currentWorkflow, isActive: prev },
      }))
      toast.error(
        error.response
          ? `Error ${error.response.status}: Failed to update status`
          : 'Network error.'
      )
    }
  },

  // ── Canvas ───────────────────────────────────────────────────
  nodes: [],
  edges: [],

  onNodesChange: (changes) => {
    set((state) => ({
      nodes: applyNodeChanges(changes, state.nodes),
      currentWorkflow: { ...state.currentWorkflow, isDirty: true },
    }))
    get().saveDraft()
  },

  onEdgesChange: (changes) => {
    set((state) => ({
      edges: applyEdgeChanges(changes, state.edges),
      currentWorkflow: { ...state.currentWorkflow, isDirty: true },
    }))
    get().saveDraft()
  },

  onConnect: (connection) => {
    // Loops are allowed (e.g. "ask another? → if yes, loop back"). The engine
    // caps each synchronous burst at 100 steps and resets the counter every time
    // the user answers an askQuestion, so user-paced loops are safe.
    // Detect a back-edge purely so we can show an informational toast.
    const { edges } = get()
    const source = connection.source
    const target = connection.target
    const adj = new Map()
    for (const e of edges) {
      if (!adj.has(e.source)) adj.set(e.source, [])
      adj.get(e.source).push(e.target)
    }
    const visited = new Set()
    const queue = [target]
    let createsLoop = false
    while (queue.length > 0) {
      const cur = queue.shift()
      if (cur === source) { createsLoop = true; break }
      if (!visited.has(cur)) {
        visited.add(cur)
        for (const nb of adj.get(cur) ?? []) queue.push(nb)
      }
    }
    if (createsLoop) {
      toast('Loop detected — make sure your flow has an exit path', { icon: '🔁' })
    }

    set((state) => ({
      edges: addEdge(
        {
          ...connection,
          type: 'smoothstep',
          animated: true,
          style: { stroke: '#9CA3AF', strokeWidth: 2 },
          markerEnd: { type: 'arrowclosed', color: '#6B7280' },
        },
        state.edges
      ),
      currentWorkflow: { ...state.currentWorkflow, isDirty: true },
    }))
    get().saveDraft()
  },

  // ── SYNCHRONOUS addNode — no async, no lazy loading ──────────
  addNode: (nodeType, position) => {
    const componentType = getComponentType(nodeType)
    const label = getLabel(nodeType)
    const isTrigger = isTriggerType(nodeType)

    const newNode = {
      id: uuidv4(),
      type: componentType,
      position,
      data: {
        label,
        nodeType,
        config: {},
        isConfigured: false,
        isTrigger,
      },
    }

    set((state) => {
      const newNodes = [...state.nodes, newNode]
      return {
        nodes: newNodes,
        currentWorkflow: { ...state.currentWorkflow, isDirty: true },
      }
    })
    get().saveDraft()
  },

  // ── Node config ──────────────────────────────────────────────
  configModalNode: null,
  selectedNodeId: null,

  setSelectedNodeId: (id) => set({ selectedNodeId: id }),

  openConfigModal: (nodeId) => {
    const node = get().nodes.find((n) => n.id === nodeId) ?? null
    set({ configModalNode: node, selectedNodeId: nodeId })
  },

  closeConfigModal: () => set({ configModalNode: null }),

  saveNodeConfig: (nodeId, config, label) => {
    set((state) => ({
      nodes: state.nodes.map((node) => {
        if (node.id !== nodeId) return node
        const newLabel = label || getLabelFromConfig(node.data.nodeType, config, node.data.label)
        return {
          ...node,
          data: { ...node.data, config, isConfigured: true, label: newLabel },
        }
      }),
      currentWorkflow: { ...state.currentWorkflow, isDirty: true },
    }))
    get().saveDraft()
  },

  deleteNodeById: (nodeId) => {
    set((state) => ({
      nodes: state.nodes.filter((n) => n.id !== nodeId),
      edges: state.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
      currentWorkflow: { ...state.currentWorkflow, isDirty: true },
    }))
    get().saveDraft()
  },

  // ── Undo / Redo ──────────────────────────────────────────────
  _history: [],
  _future: [],
  canUndo: false,
  canRedo: false,

  _pushHistory: () => {
    const { nodes, edges } = get()
    set((state) => ({
      _history: [...state._history.slice(-49), { nodes, edges }],
      _future: [],
      canUndo: true,
      canRedo: false,
    }))
  },

  undo: () => {
    const { _history } = get()
    if (_history.length === 0) return
    const prev = _history[_history.length - 1]
    set((state) => ({
      _history: state._history.slice(0, -1),
      _future: [{ nodes: state.nodes, edges: state.edges }, ...state._future],
      nodes: prev.nodes,
      edges: prev.edges,
      canUndo: state._history.length > 1,
      canRedo: true,
    }))
  },

  redo: () => {
    const { _future } = get()
    if (_future.length === 0) return
    const next = _future[0]
    set((state) => ({
      _future: state._future.slice(1),
      _history: [...state._history, { nodes: state.nodes, edges: state.edges }],
      nodes: next.nodes,
      edges: next.edges,
      canUndo: true,
      canRedo: state._future.length > 1,
    }))
  },

  // ── Draft ────────────────────────────────────────────────────
  saveDraft: () => {
    clearTimeout(draftTimer)
    draftTimer = setTimeout(() => {
      const { nodes, edges, currentWorkflow } = get()
      const key = `flow_draft_${currentWorkflow.id ?? 'new'}`
      try {
        sessionStorage.setItem(key, JSON.stringify({ nodes, edges, name: currentWorkflow.name }))
      } catch { /* storage full */ }
    }, 500)
  },

  restoreDraft: () => {
    const { currentWorkflow } = get()
    const key = `flow_draft_${currentWorkflow.id ?? 'new'}`
    const raw = sessionStorage.getItem(key)
    if (!raw) return
    try {
      const draft = JSON.parse(raw)
      set((state) => ({
        nodes: draft.nodes ?? state.nodes,
        edges: draft.edges ?? state.edges,
        currentWorkflow: {
          ...state.currentWorkflow,
          name: draft.name ?? state.currentWorkflow.name,
        },
      }))
      sessionStorage.removeItem(key)
    } catch {
      sessionStorage.removeItem(key)
    }
  },

  discardDraft: () => {
    const { currentWorkflow } = get()
    sessionStorage.removeItem(`flow_draft_${currentWorkflow.id ?? 'new'}`)
    if (currentWorkflow.id) {
      get().loadWorkflow(currentWorkflow.id)
    } else {
      get().initNewWorkflow(currentWorkflow.wabaId)
    }
  },
}))

export default useWorkflowStore
