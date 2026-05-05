import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function ButtonMessageNode({ id, data, selected }) {
  const text    = data.config?.messageContent || ''
  const buttons = data.config?.buttons || []

  return (
    <BaseNode id={id} selected={selected} headerColor="#7C3AED" headerLabel="Button Message" showAddContent={true}>
      <Handle type="target" position={Position.Left} style={{ background: '#7C3AED' }} />

      {/* Message preview */}
      <div className="bg-gray-50 rounded-lg px-2.5 py-2 min-h-[32px] mb-2">
        <p className={text ? 'text-gray-700 line-clamp-2 break-words' : 'text-gray-400 italic'}>
          {text || 'Enter message...'}
        </p>
      </div>

      {/* Buttons */}
      {buttons.length === 0 ? (
        <p className="text-gray-400 italic text-center py-1">No buttons configured</p>
      ) : (
        <div className="space-y-1.5">
          {buttons.map((btn, i) => (
            <div key={i} className="relative">
              <div className="bg-purple-50 border border-purple-200 rounded-lg px-2.5 py-1.5 text-purple-700 font-medium truncate pr-5 text-center text-[11px]">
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
