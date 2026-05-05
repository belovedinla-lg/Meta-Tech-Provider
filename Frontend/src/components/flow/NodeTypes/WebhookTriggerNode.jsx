import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function WebhookTriggerNode({ id, data, selected }) {
  const triggerType = data.config?.triggerType
  const keyword = data.config?.keyword
  return (
    <BaseNode id={id} selected={selected} headerColor="#16A34A" headerLabel="Webhook Trigger" hideCopy={true}>
      <div className="space-y-1">
        <p className="truncate">
          {triggerType
            ? (triggerType === 'KEYWORD_MATCH' && keyword
                ? `Keyword: ${keyword}`
                : triggerType.replace(/_/g, ' '))
            : 'Not configured'}
        </p>
        {triggerType && (
          <span className="inline-block bg-green-100 text-green-700 text-xs rounded px-1.5 py-0.5">
            {triggerType}
          </span>
        )}
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#16A34A' }} />
    </BaseNode>
  )
}
