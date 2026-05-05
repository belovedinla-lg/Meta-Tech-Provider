import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function APIRequestNode({ id, data, selected }) {
  const method = data.config?.method || 'GET'
  const url = data.config?.url || 'https://api.example.com'
  const displayUrl = url.length > 28 ? url.slice(0, 28) + '...' : url

  const methodColors = {
    GET: 'bg-blue-100 text-blue-700',
    POST: 'bg-green-100 text-green-700',
    PUT: 'bg-yellow-100 text-yellow-700',
    DELETE: 'bg-red-100 text-red-700',
  }

  return (
    <BaseNode id={id} selected={selected} headerColor="#DC2626" headerLabel="API Request">
      <Handle type="target" position={Position.Left} style={{ background: '#DC2626' }} />
      <div className="flex items-center gap-1.5">
        <span className={`text-xs font-bold rounded px-1.5 py-0.5 flex-shrink-0 ${methodColors[method] || 'bg-gray-100 text-gray-700'}`}>
          {method}
        </span>
        <span className="text-gray-500 truncate text-xs">{displayUrl}</span>
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#DC2626' }} />
    </BaseNode>
  )
}
