import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function TextMessageNode({ id, data, selected }) {
  const text = data.config?.messageContent || ''

  return (
    <BaseNode id={id} selected={selected} headerColor="#7C3AED" headerLabel="Text Message" showAddContent={true}>
      <Handle type="target" position={Position.Left} style={{ background: '#7C3AED' }} />
      <div className="bg-gray-50 rounded-lg px-2.5 py-2 min-h-[32px]">
        <p className={text ? 'text-gray-700 line-clamp-3 break-words' : 'text-gray-400 italic'}>
          {text || 'Enter message content...'}
        </p>
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#7C3AED' }} />
    </BaseNode>
  )
}
