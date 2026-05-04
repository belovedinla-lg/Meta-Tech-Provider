import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function TagUserNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#0D9488" headerLabel="Tag User">
      <Handle type="target" position={Position.Left} style={{ background: '#0D9488' }} />
      <p className="text-gray-500 truncate">
        {data.config?.tagName ? `Tag: ${data.config.tagName}` : 'No tag set'}
      </p>
      <Handle type="source" position={Position.Right} style={{ background: '#0D9488' }} />
    </BaseNode>
  )
}
