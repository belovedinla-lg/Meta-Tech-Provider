import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function DelayWaitNode({ id, data, selected }) {
  const duration = data.config?.duration || ''
  const unit = data.config?.unit || 'seconds'

  return (
    <BaseNode id={id} selected={selected} headerColor="#0D9488" headerLabel="Delay / Wait">
      <Handle type="target" position={Position.Left} style={{ background: '#0D9488' }} />
      <p className="text-gray-500">
        {duration ? `Wait ${duration} ${unit}` : 'Set delay duration'}
      </p>
      <Handle type="source" position={Position.Right} style={{ background: '#0D9488' }} />
    </BaseNode>
  )
}
