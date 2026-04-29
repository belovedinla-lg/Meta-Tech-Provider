import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function WebhookTriggerNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#16A34A" headerLabel="Webhook Trigger">
      <div className="space-y-1">
        <p className="truncate">{data.config?.webhookUrl || 'No URL configured'}</p>
        {data.config?.eventType && (
          <span className="inline-block bg-green-100 text-green-700 text-xs rounded px-1.5 py-0.5">
            {data.config.eventType}
          </span>
        )}
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#16A34A' }} />
    </BaseNode>
  )
}
