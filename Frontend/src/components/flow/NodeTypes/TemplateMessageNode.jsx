import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function TemplateMessageNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#7C3AED" headerLabel="Template Message" showAddContent={true}>
      <Handle type="target" position={Position.Left} style={{ background: '#7C3AED' }} />
      <div className="space-y-1">
        <p className="truncate">{data.config?.templateName || 'No template selected'}</p>
        {data.config?.variables?.length > 0 && (
          <p className="text-gray-400">{data.config.variables.length} variable(s)</p>
        )}
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#7C3AED' }} />
    </BaseNode>
  )
}
