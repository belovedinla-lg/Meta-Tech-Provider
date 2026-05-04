import { useState } from 'react'

// Message Types section — maps to sidebar labels and the nodeType string
// passed via dataTransfer on drag
const MESSAGE_TYPE_NODES = [
  { type: 'TEXT_BUTTONS',       label: 'Text Buttons',       icon: '💬' },
  { type: 'MEDIA_BUTTONS',      label: 'Media Buttons',      icon: '🖼️' },
  { type: 'LIST',               label: 'List',               icon: '📋' },
  { type: 'CATALOGUE_MESSAGE',  label: 'Catalogue Message',  icon: '🛍️' },
  { type: 'SINGLE_PRODUCT',     label: 'Single Product',     icon: '📦' },
  { type: 'MULTI_PRODUCT',      label: 'Multi Product',      icon: '🗂️' },
  { type: 'SEND_TEMPLATE_MESSAGE', label: 'Template',        icon: '📄' },
]

// Actions section
const ACTION_NODES = [
  { type: 'REQUEST_HANDOVER',       label: 'Request Handover',       icon: '🤝' },
  { type: 'META_CONVERSATIONS_API', label: 'Meta Conversations API', icon: '🔗' },
  { type: 'CONDITION',              label: 'Condition',              icon: '🔀' },
  { type: 'CONNECT_FLOW',           label: 'Connect Flow',           icon: '➡️' },
  { type: 'ASK_ADDRESS',            label: 'Ask Address',            icon: '📍' },
  { type: 'ASK_LOCATION',           label: 'Ask Location',           icon: '🗺️' },
  { type: 'ASK_QUESTION',           label: 'Ask Question',           icon: '❓' },
  { type: 'ASK_MEDIA',              label: 'Ask Media',              icon: '📎' },
  { type: 'GET_ATTRIBUTE',          label: 'Get Attribute',          icon: '🏷️' },
  { type: 'ADD_TAG',                label: 'Add Tag',                icon: '🔖' },
  { type: 'WEBHOOK_FORWARD',        label: 'API Request 2.0',        icon: '⚡' },
]

function NodeItem({ type, label, icon, collapsed }) {
  function handleDragStart(e) {
    e.dataTransfer.setData('nodeType', type)
    e.dataTransfer.effectAllowed = 'copy'
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      title={label}
      aria-label={`Drag ${label} node`}
      className={`
        flex items-center gap-2 px-2 py-2 rounded-md cursor-grab
        text-gray-700 hover:bg-blue-50 hover:text-blue-700
        active:cursor-grabbing select-none transition-colors duration-150
        ${collapsed ? 'justify-center' : ''}
      `}
    >
      <span className="text-lg leading-none shrink-0" aria-hidden="true">{icon}</span>
      {!collapsed && (
        <span className="text-xs font-medium truncate">{label}</span>
      )}
    </div>
  )
}

function SectionHeader({ title, collapsed }) {
  if (collapsed) return null
  return (
    <p className="px-2 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400 select-none">
      {title}
    </p>
  )
}

function NodePanel() {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <aside
      aria-label="Node panel"
      className={`
        flex flex-col bg-white border-r border-gray-200 h-full overflow-y-auto
        transition-all duration-300
        ${collapsed ? 'w-12' : 'w-56'}
      `}
    >
      {/* Collapse toggle */}
      <div className={`flex items-center border-b border-gray-100 py-2 ${collapsed ? 'justify-center px-0' : 'justify-end px-2'}`}>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          {collapsed ? (
            // Chevron right (expand)
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          ) : (
            // Chevron left (collapse)
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          )}
        </button>
      </div>

      {/* Node sections */}
      <div className="flex-1 overflow-y-auto py-1">
        {/* Message Types */}
        <SectionHeader title="Message Types" collapsed={collapsed} />
        {MESSAGE_TYPE_NODES.map((node) => (
          <NodeItem key={node.type} {...node} collapsed={collapsed} />
        ))}

        {/* Actions */}
        <SectionHeader title="Actions" collapsed={collapsed} />
        {ACTION_NODES.map((node) => (
          <NodeItem key={node.type} {...node} collapsed={collapsed} />
        ))}
      </div>
    </aside>
  )
}

export default NodePanel
