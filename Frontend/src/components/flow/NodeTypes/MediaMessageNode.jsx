import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function MediaMessageNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#7C3AED" headerLabel="Media Message" showAddContent={true}>
      <Handle type="target" position={Position.Left} style={{ background: '#7C3AED' }} />
      <div className="space-y-1">
        <p className="text-gray-500 truncate">{data.config?.mediaUrl || 'No media URL set'}</p>
        {data.config?.caption && (
          <p className="text-gray-400 italic truncate">{data.config.caption}</p>
        )}
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#7C3AED' }} />
    </BaseNode>
  )
}
