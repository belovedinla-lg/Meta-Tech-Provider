import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function ListMessageNode({ id, data, selected }) {
  const items = data.config?.listItems || []

  return (
    <BaseNode id={id} selected={selected} headerColor="#7C3AED" headerLabel="List Message">
      <Handle type="target" position={Position.Left} style={{ background: '#7C3AED' }} />
      {items.length === 0 ? (
        <p className="text-gray-400 italic">Select from list</p>
      ) : (
        <div className="space-y-1">
          {items.slice(0, 3).map((item, i) => (
            <div key={i} className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-400 flex-shrink-0" />
              <span className="truncate">{item.title || `Item ${i + 1}`}</span>
            </div>
          ))}
          {items.length > 3 && (
            <p className="text-gray-400">+{items.length - 3} more</p>
          )}
        </div>
      )}
      <Handle type="source" position={Position.Right} style={{ background: '#7C3AED' }} />
    </BaseNode>
  )
}
