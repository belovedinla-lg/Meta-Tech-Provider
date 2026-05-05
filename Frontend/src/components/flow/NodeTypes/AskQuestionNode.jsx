import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function AskQuestionNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#2563EB" headerLabel="Ask Question">
      <Handle type="target" position={Position.Left} style={{ background: '#2563EB' }} />
      <div className="space-y-1">
        <p className="text-gray-500 truncate italic">
          {data.config?.questionText || 'Enter your question...'}
        </p>
        {data.config?.variableName && (
          <span className="inline-block bg-blue-50 text-blue-600 text-xs rounded px-1.5 py-0.5">
            → {data.config.variableName}
          </span>
        )}
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#2563EB' }} />
    </BaseNode>
  )
}
