import { Handle, Position } from '@xyflow/react'
import useWorkflowStore from '../../../store/workflowStore'

export default function StartNode({ id, data, selected }) {
  const openConfigModal = useWorkflowStore((s) => s.openConfigModal)
  const triggerType = data.config?.triggerType || 'KEYWORD_MATCH'

  return (
    <div
      className={`border-2 border-green-500 rounded-lg bg-white p-3 min-w-[160px] ${
        selected ? 'ring-2 ring-green-300' : ''
      }`}
    >
      <div className="flex items-center justify-between mb-1">
        <span className="font-bold text-sm text-gray-800">Start</span>
        <button
          aria-label="Configure node"
          onClick={() => openConfigModal(id)}
          className="text-gray-400 hover:text-gray-600 transition-colors"
        >
          ⚙️
        </button>
      </div>
      <span className="inline-block text-xs bg-green-100 text-green-700 rounded px-2 py-0.5">
        {triggerType}
      </span>
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
}
