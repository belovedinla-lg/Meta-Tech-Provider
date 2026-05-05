import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function ProductMessageNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#7C3AED" headerLabel="Product Message" showAddContent={true}>
      <Handle type="target" position={Position.Left} style={{ background: '#7C3AED' }} />
      <div className="space-y-1">
        <p className="truncate">Product: {data.config?.productId || 'Not set'}</p>
        <p className="text-gray-400 truncate">Catalog: {data.config?.catalogId || 'Not set'}</p>
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#7C3AED' }} />
    </BaseNode>
  )
}
