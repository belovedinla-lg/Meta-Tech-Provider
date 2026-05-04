import { Handle, Position } from '@xyflow/react'
import useWorkflowStore from '../../../store/workflowStore'

export default function APINode({ id, data, selected }) {
  const openConfigModal = useWorkflowStore((s) => s.openConfigModal)
  const rawUrl = data.config?.url || ''
  const displayUrl = rawUrl.length > 30 ? rawUrl.slice(0, 30) + '...' : rawUrl

  return (
    <div
      className={`border-2 border-purple-400 rounded-lg bg-white p-3 min-w-[160px] ${
        selected ? 'ring-2 ring-purple-200' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="flex items-center justify-between mb-1">
        <span className="font-bold text-sm text-gray-800">Webhook</span>
        <button
          aria-label="Configure node"
          onClick={() => openConfigModal(id)}
          className="text-gray-400 hover:text-gray-600 transition-colors"
        >
          ⚙️
        </button>
      </div>
      {displayUrl && (
        <p className="text-xs text-gray-500 break-all">{displayUrl}</p>
      )}
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
}
