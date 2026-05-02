import { useCallback, useRef } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  ReactFlowProvider,
  useReactFlow,
  BackgroundVariant,
  Panel,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import toast from 'react-hot-toast'
import { REACT_FLOW_NODE_TYPES, NODE_TYPE_REGISTRY } from './nodeTypeRegistry'
import useWorkflowStore from '../../store/workflowStore'

function FlowCanvasInner() {
  const nodes = useWorkflowStore((s) => s.nodes)
  const edges = useWorkflowStore((s) => s.edges)
  const onNodesChange = useWorkflowStore((s) => s.onNodesChange)
  const onEdgesChange = useWorkflowStore((s) => s.onEdgesChange)
  const onConnect = useWorkflowStore((s) => s.onConnect)
  const addNode = useWorkflowStore((s) => s.addNode)
  const setSelectedNodeId = useWorkflowStore((s) => s.setSelectedNodeId)

  const { screenToFlowPosition } = useReactFlow()
  const reactFlowWrapper = useRef(null)

  // ── Drag over: allow drop ──────────────────────────────────
  const onDragOver = useCallback((event) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }, [])

  // ── Drop: create node at cursor position ───────────────────
  const onDrop = useCallback(
    (event) => {
      event.preventDefault()

      const nodeType = event.dataTransfer.getData('nodeType')
      if (!nodeType) return

      // Block duplicate trigger nodes
      if (NODE_TYPE_REGISTRY[nodeType]?.isTrigger) {
        const hasTrigger = nodes.some(
          (n) => NODE_TYPE_REGISTRY[n.data?.nodeType]?.isTrigger === true
        )
        if (hasTrigger) {
          toast.error('Only one trigger node is allowed per flow')
          return
        }
      }

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      })

      // addNode is now fully synchronous — node appears immediately
      addNode(nodeType, position)
    },
    [nodes, screenToFlowPosition, addNode]
  )

  // ── Click node → open config panel ────────────────────────
  const onNodeClick = useCallback(
    (_event, node) => {
      setSelectedNodeId(node.id)
    },
    [setSelectedNodeId]
  )

  // ── Click canvas → deselect ────────────────────────────────
  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null)
  }, [setSelectedNodeId])

  // Drop a removed edge so onReconnectEnd cleans up properly.
  const onReconnect = useCallback(
    (oldEdge, newConnection) => {
      onEdgesChange([
        { type: 'remove', id: oldEdge.id },
        { type: 'add', item: { ...oldEdge, ...newConnection, id: `edge-${newConnection.source}-${newConnection.target}-${newConnection.sourceHandle ?? 'default'}-${Date.now()}` } },
      ])
    },
    [onEdgesChange]
  )

  return (
    <div
      ref={reactFlowWrapper}
      className="w-full h-full"
      style={{ outline: 'none' }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={REACT_FLOW_NODE_TYPES}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        deleteKeyCode={['Delete', 'Backspace']}
        multiSelectionKeyCode="Shift"
        edgesReconnectable
        onReconnect={onReconnect}
        defaultEdgeOptions={{
          type: 'smoothstep',
          animated: true,
          style: { stroke: '#9CA3AF', strokeWidth: 2 },
          markerEnd: { type: 'arrowclosed', color: '#6B7280' },
        }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1.5}
          color="#d1d5db"
        />
        <Controls showInteractive={false} />
        <MiniMap
          nodeStrokeWidth={3}
          zoomable
          pannable
          style={{ background: '#f9fafb' }}
        />
        <Panel position="top-center">
          <div className="bg-white/80 backdrop-blur-sm text-xs text-gray-400 px-3 py-1 rounded-full border border-gray-200 shadow-sm">
            Drag components from the left panel · Click node to configure · Connect handles to build flow
          </div>
        </Panel>
      </ReactFlow>
    </div>
  )
}

export default function FlowCanvas() {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner />
    </ReactFlowProvider>
  )
}
