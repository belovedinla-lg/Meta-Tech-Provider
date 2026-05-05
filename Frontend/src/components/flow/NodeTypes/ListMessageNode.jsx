import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function ListMessageNode({ id, data, selected }) {
  const raw = data.config?.items ?? ''
  const rows = String(raw).split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 10)

  return (
    <BaseNode id={id} selected={selected} headerColor="#7C3AED" headerLabel="List Message" showAddContent={true}>
      <Handle type="target" position={Position.Left} style={{ background: '#7C3AED' }} />
      {rows.length === 0 ? (
        <p className="text-gray-400 italic">No rows configured</p>
      ) : (
        <div className="space-y-1">
          {rows.map((title, i) => (
            <div key={i} className="relative">
              <div className="bg-purple-50 border border-purple-200 rounded px-2 py-1 text-purple-700 text-xs truncate pr-6">
                {title}
              </div>
              <Handle
                type="source"
                position={Position.Right}
                id={`row-${i}`}
                style={{ top: '50%', right: -8, background: '#7C3AED' }}
              />
            </div>
          ))}
        </div>
      )}
      {rows.length === 0 && (
        <Handle type="source" position={Position.Right} style={{ background: '#7C3AED' }} />
      )}
    </BaseNode>
  )
}
