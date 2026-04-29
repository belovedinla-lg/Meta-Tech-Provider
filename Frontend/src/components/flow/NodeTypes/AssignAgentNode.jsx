import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function AssignAgentNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#0D9488" headerLabel="Assign Agent">
      <Handle type="target" position={Position.Left} style={{ background: '#0D9488' }} />
      <p className="text-gray-500 truncate">
        {data.config?.agentId ? `Agent: ${data.config.agentId}` : 'No agent selected'}
      </p>
      <Handle type="source" position={Position.Right} style={{ background: '#0D9488' }} />
    </BaseNode>
  )
}
