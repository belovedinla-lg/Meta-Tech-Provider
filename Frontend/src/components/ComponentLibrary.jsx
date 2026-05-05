import { useState } from 'react'

// Icons as SVG components — bumped to h-5 w-5 for better visibility
const icons = {
  textMessage: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
    </svg>
  ),
  buttonMessage: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />
    </svg>
  ),
  mediaMessage: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  listMessage: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
    </svg>
  ),
  templateMessage: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  productMessage: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
    </svg>
  ),
  webhookTrigger: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  ),
  apiRequest: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
    </svg>
  ),
  condition: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l4-4 4 4m0 6l-4 4-4-4" />
    </svg>
  ),
  delay: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  tagUser: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
    </svg>
  ),
  assignAgent: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  askQuestion: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  captureInput: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  ),
  locationPicker: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  setAttribute: (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
    </svg>
  ),
}

const SECTIONS = [
  {
    title: 'MESSAGE COMPONENTS',
    color: '#a78bfa',
    items: [
      { type: 'textMessage',      label: 'Text Message',       desc: 'Send a plain text message',        icon: icons.textMessage,      iconBg: 'rgba(124,58,237,0.2)',  iconColor: '#a78bfa' },
      { type: 'buttonMessage',    label: 'Button Message',     desc: 'Message with quick-reply buttons', icon: icons.buttonMessage,    iconBg: 'rgba(124,58,237,0.2)',  iconColor: '#a78bfa' },
      { type: 'mediaMessage',     label: 'Media Message',      desc: 'Image, video or document',         icon: icons.mediaMessage,     iconBg: 'rgba(124,58,237,0.2)',  iconColor: '#a78bfa' },
      { type: 'listMessage',      label: 'List Message',       desc: 'Scrollable list of options',       icon: icons.listMessage,      iconBg: 'rgba(124,58,237,0.2)',  iconColor: '#a78bfa' },
      { type: 'templateMessage',  label: 'Template Message',   desc: 'Pre-approved message template',    icon: icons.templateMessage,  iconBg: 'rgba(124,58,237,0.2)',  iconColor: '#a78bfa' },
      { type: 'productMessage',   label: 'Product Message',    desc: 'Showcase a catalog product',       icon: icons.productMessage,   iconBg: 'rgba(124,58,237,0.2)',  iconColor: '#a78bfa' },
    ],
  },
  {
    title: 'ACTION COMPONENTS',
    color: '#34d399',
    items: [
      { type: 'webhookTrigger',   label: 'Webhook Trigger',    desc: 'Start flow on incoming event',     icon: icons.webhookTrigger,   iconBg: 'rgba(52,211,153,0.15)', iconColor: '#34d399' },
      { type: 'apiRequest',       label: 'API Request',        desc: 'Call an external HTTP endpoint',   icon: icons.apiRequest,       iconBg: 'rgba(239,68,68,0.15)',  iconColor: '#f87171' },
      { type: 'condition',        label: 'Condition',          desc: 'Branch flow on true/false',        icon: icons.condition,        iconBg: 'rgba(249,115,22,0.15)', iconColor: '#fb923c' },
      { type: 'delayWait',        label: 'Delay / Wait',       desc: 'Pause before next step',           icon: icons.delay,            iconBg: 'rgba(20,184,166,0.15)', iconColor: '#2dd4bf' },
      { type: 'tagUser',          label: 'Tag User',           desc: 'Apply a label to the contact',     icon: icons.tagUser,          iconBg: 'rgba(20,184,166,0.15)', iconColor: '#2dd4bf' },
      { type: 'assignAgent',      label: 'Assign Agent',       desc: 'Hand off to a human agent',        icon: icons.assignAgent,      iconBg: 'rgba(20,184,166,0.15)', iconColor: '#2dd4bf' },
      { type: 'setAttribute',     label: 'Set Attribute',      desc: 'Assign a value to a variable',     icon: icons.setAttribute,     iconBg: 'rgba(20,184,166,0.15)', iconColor: '#2dd4bf' },
    ],
  },
  {
    title: 'INPUT COMPONENTS',
    color: '#60a5fa',
    items: [
      { type: 'askQuestion',       label: 'Ask Question',       desc: 'Prompt user for a response',      icon: icons.askQuestion,      iconBg: 'rgba(96,165,250,0.15)', iconColor: '#60a5fa' },
      { type: 'captureEmailPhone', label: 'Capture Email/Phone',desc: 'Collect contact information',     icon: icons.captureInput,     iconBg: 'rgba(96,165,250,0.15)', iconColor: '#60a5fa' },
      { type: 'locationPicker',    label: 'Location Picker',    desc: 'Request user location',           icon: icons.locationPicker,   iconBg: 'rgba(96,165,250,0.15)', iconColor: '#60a5fa' },
    ],
  },
]

function NodeItem({ type, label, desc, icon, iconBg, iconColor, collapsed }) {
  function handleDragStart(e) {
    e.dataTransfer.setData('nodeType', type)
    e.dataTransfer.effectAllowed = 'copy'
  }

  if (collapsed) {
    return (
      <div
        draggable
        onDragStart={handleDragStart}
        title={label}
        aria-label={`Drag ${label} node`}
        className="w-11 h-11 rounded-xl flex items-center justify-center cursor-grab active:cursor-grabbing transition-all mx-auto mb-2 hover:scale-110"
        style={{ background: iconBg, color: iconColor }}
      >
        {icon}
      </div>
    )
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      aria-label={`Drag ${label} node`}
      className="group flex items-center gap-3 px-3 py-3 rounded-xl cursor-grab active:cursor-grabbing select-none transition-all duration-150 mb-1 relative"
      style={{ borderLeft: '3px solid transparent' }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'rgba(255,255,255,0.07)'
        e.currentTarget.style.borderLeftColor = iconColor
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent'
        e.currentTarget.style.borderLeftColor = 'transparent'
      }}
    >
      <div className="flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: iconBg, color: iconColor }}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate" style={{ color: '#f1f5f9' }}>{label}</p>
        <p className="text-xs truncate mt-0.5" style={{ color: '#7c8fa6' }}>{desc}</p>
      </div>
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 flex-shrink-0 opacity-0 group-hover:opacity-60 transition-opacity" style={{ color: '#94a3b8' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 8h16M4 16h16" />
      </svg>
    </div>
  )
}

export default function ComponentLibrary() {
  const [collapsed, setCollapsed] = useState(false)
  const [search, setSearch] = useState('')

  const filteredSections = SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) =>
      item.label.toLowerCase().includes(search.toLowerCase()) ||
      item.desc.toLowerCase().includes(search.toLowerCase())
    ),
  })).filter((section) => section.items.length > 0)

  return (
    <aside
      aria-label="Component library"
      className="flex flex-col h-full transition-all duration-300 flex-shrink-0"
      style={{ width: collapsed ? 64 : 300, background: '#1e1e2e', borderRight: '1px solid rgba(255,255,255,0.08)' }}
    >
      {/* Header */}
      <div
        className="flex items-center flex-shrink-0"
        style={{
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          padding: collapsed ? '18px 0' : '0 16px',
          justifyContent: collapsed ? 'center' : 'space-between',
          height: 64,
        }}
      >
        {!collapsed && (
          <span className="text-base font-bold uppercase tracking-widest" style={{ color: '#c4b5fd', letterSpacing: '0.14em' }}>
            Components
          </span>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="p-2 rounded-lg transition-colors focus:outline-none"
          style={{ color: '#94a3b8' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; e.currentTarget.style.color = '#e2e8f0' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#94a3b8' }}
        >
          {collapsed ? (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          )}
        </button>
      </div>

      {/* Search */}
      {!collapsed && (
        <div className="px-4 py-3 flex-shrink-0" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#64748b' }}>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search nodes…"
              className="w-full pl-9 pr-3 py-2 rounded-lg text-sm focus:outline-none transition-all"
              style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.1)', color: '#e2e8f0' }}
              onFocus={(e) => { e.target.style.borderColor = '#7C3AED'; e.target.style.boxShadow = '0 0 0 2px rgba(124,58,237,0.2)' }}
              onBlur={(e) => { e.target.style.borderColor = 'rgba(255,255,255,0.1)'; e.target.style.boxShadow = 'none' }}
            />
          </div>
        </div>
      )}

      {/* Sections — expanded */}
      {!collapsed && (
        <div className="flex-1 overflow-y-auto py-3 px-3">
          {filteredSections.length === 0 ? (
            <p className="text-sm text-center py-8" style={{ color: '#475569' }}>No components found</p>
          ) : (
            filteredSections.map((section) => (
              <div key={section.title} className="mb-5">
                <p className="text-xs font-bold uppercase tracking-widest mb-2 px-1" style={{ color: section.color, letterSpacing: '0.12em' }}>
                  {section.title}
                </p>
                {section.items.map((item) => (
                  <NodeItem key={item.type} {...item} collapsed={false} />
                ))}
              </div>
            ))
          )}
        </div>
      )}

      {/* Collapsed icon rail */}
      {collapsed && (
        <div className="flex-1 overflow-y-auto py-3 flex flex-col items-center">
          {SECTIONS.flatMap((s) => s.items).map((item) => (
            <NodeItem key={item.type} {...item} collapsed={true} />
          ))}
        </div>
      )}
    </aside>
  )
}
