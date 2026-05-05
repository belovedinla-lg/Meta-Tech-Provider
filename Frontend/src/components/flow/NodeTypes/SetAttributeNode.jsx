import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function SetAttributeNode({ id, data, selected }) {
  const attribute = data.config?.attribute || ''
  const value     = data.config?.value || ''

  return (
    <BaseNode id={id} selected={selected} headerColor="#0D9488" headerLabel="Set Attribute">
      <Handle type="target" position={Position.Left} style={{ background: '#0D9488' }} />

      <div className="space-y-2">
        {/* Attribute row */}
        <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 text-teal-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span className="text-xs text-gray-700 truncate font-medium">
            {attribute || <span className="text-gray-400 italic font-normal">Select attribute</span>}
          </span>
        </div>

        {/* Value row */}
        {value ? (
          <div className="bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5">
            <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wide mb-0.5">Value</p>
            <p className="text-xs text-gray-700 truncate">{value}</p>
          </div>
        ) : (
          <div className="bg-gray-50 border border-dashed border-gray-300 rounded-lg px-2.5 py-1.5">
            <p className="text-xs text-gray-400 italic">Enter or paste value</p>
          </div>
        )}
      </div>

      <Handle type="source" position={Position.Right} style={{ background: '#0D9488' }} />
    </BaseNode>
  )
}
