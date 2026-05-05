import { Handle, Position } from '@xyflow/react'
import useWorkflowStore from '../../../store/workflowStore'

export default function MessageNode({ id, data, selected }) {
  const openConfigModal = useWorkflowStore((s) => s.openConfigModal)

  return (
    <div
      className={`border-2 border-blue-400 rounded-lg bg-white p-3 min-w-[160px] ${
        selected ? 'ring-2 ring-blue-200' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm text-gray-800 truncate max-w-[110px]">{data.label}</span>
        <button
          aria-label="Configure node"
          onClick={() => openConfigModal(id)}
          className="text-gray-400 hover:text-gray-600 transition-colors"
        >
          ⚙️
        </button>
      </div>
      {data.isConfigured === false && (
        <span className="inline-block text-xs bg-orange-100 text-orange-600 rounded px-2 py-0.5">
          Unconfigured
        </span>
      )}
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
}
