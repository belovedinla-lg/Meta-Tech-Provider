import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function ConditionNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#F97316" headerLabel="Condition">
      <Handle type="target" position={Position.Left} style={{ background: '#F97316' }} />
      <div className="space-y-2">
        <p className="text-gray-500 italic truncate">
          {data.config?.condition || 'If user input equals...'}
        </p>
        <div className="bg-orange-50 border border-orange-200 rounded px-2 py-1.5 text-[10px] text-orange-700">
          Define the condition that will determine which path to take. Connect the True and False outputs to different nodes.
        </div>
        <div className="flex justify-between text-[10px] font-semibold">
          <span className="text-green-600">True</span>
          <span className="text-red-600">False</span>
        </div>
      </div>
      <Handle type="source" id="true" position={Position.Bottom} style={{ left: '30%', background: '#16A34A' }} />
      <Handle type="source" id="false" position={Position.Bottom} style={{ left: '70%', background: '#DC2626' }} />
    </BaseNode>
  )
}
