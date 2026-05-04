import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function CaptureEmailPhoneNode({ id, data, selected }) {
  const captureType = data.config?.captureType || 'email'

  return (
    <BaseNode id={id} selected={selected} headerColor="#2563EB" headerLabel="Capture Email/Phone">
      <Handle type="target" position={Position.Left} style={{ background: '#2563EB' }} />
      <div className="space-y-1">
        <span className="inline-block bg-blue-50 text-blue-600 text-xs rounded px-1.5 py-0.5 capitalize">
          {captureType}
        </span>
        {data.config?.variableName && (
          <p className="text-gray-400 truncate">→ {data.config.variableName}</p>
        )}
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#2563EB' }} />
    </BaseNode>
  )
}
