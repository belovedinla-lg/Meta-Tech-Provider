import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function TextMessageNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#7C3AED" headerLabel="Text Message">
      <Handle type="target" position={Position.Left} style={{ background: '#7C3AED' }} />
      <p className="text-gray-500 italic truncate">
        {data.config?.messageContent || 'Enter message content...'}
      </p>
      <Handle type="source" position={Position.Right} style={{ background: '#7C3AED' }} />
    </BaseNode>
  )
}
