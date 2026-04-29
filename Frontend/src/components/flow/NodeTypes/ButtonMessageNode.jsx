import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function ButtonMessageNode({ id, data, selected }) {
  const buttons = data.config?.buttons || []

  return (
    <BaseNode id={id} selected={selected} headerColor="#7C3AED" headerLabel="Button Message">
      <Handle type="target" position={Position.Left} style={{ background: '#7C3AED' }} />
      {buttons.length === 0 ? (
        <p className="text-gray-400 italic">No buttons configured</p>
      ) : (
        <div className="space-y-1">
          {buttons.map((btn, i) => (
            <div key={i} className="relative">
              <div className="bg-purple-50 border border-purple-200 rounded px-2 py-1 text-purple-700 text-xs truncate pr-6">
                {btn || `Button ${i + 1}`}
              </div>
              <Handle
                type="source"
                position={Position.Right}
                id={`btn-${i}`}
                style={{ top: '50%', right: -8, background: '#7C3AED' }}
              />
            </div>
          ))}
        </div>
      )}
      {buttons.length === 0 && (
        <Handle type="source" position={Position.Right} style={{ background: '#7C3AED' }} />
      )}
    </BaseNode>
  )
}
