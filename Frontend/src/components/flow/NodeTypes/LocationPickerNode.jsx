import { Handle, Position } from '@xyflow/react'
import BaseNode from './BaseNode'

export default function LocationPickerNode({ id, data, selected }) {
  return (
    <BaseNode id={id} selected={selected} headerColor="#2563EB" headerLabel="Location Picker">
      <Handle type="target" position={Position.Left} style={{ background: '#2563EB' }} />
      <p className="text-gray-500 italic truncate">
        {data.config?.promptMessage || 'Please share your location'}
      </p>
      <Handle type="source" position={Position.Right} style={{ background: '#2563EB' }} />
    </BaseNode>
  )
}
