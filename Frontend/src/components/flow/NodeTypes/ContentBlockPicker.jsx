import { useEffect, useRef } from 'react'

/**
 * ContentBlockPicker — popover shown when "+ Add Content" is clicked.
 * Only lists MESSAGE COMPONENTS. No emojis — SVG icons only.
 *
 * Fix: item buttons use onClick (not onMouseDown) so the outside-click
 * close handler (which listens on mousedown) doesn't fire first and
 * swallow the selection before onSelect runs.
 */
const MESSAGE_BLOCKS = [
  {
    type: 'textMessage',
    label: 'Text Message',
    desc: 'Send a plain text message',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
      </svg>
    ),
  },
  {
    type: 'buttonMessage',
    label: 'Button Message',
    desc: 'Message with quick-reply buttons',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />
      </svg>
    ),
  },
  {
    type: 'mediaMessage',
    label: 'Media Message',
    desc: 'Image, video or document',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
  },
  {
    type: 'listMessage',
    label: 'List Message',
    desc: 'Scrollable list of options',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
    ),
  },
  {
    type: 'templateMessage',
    label: 'Template Message',
    desc: 'Pre-approved message template',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
  },
  {
    type: 'productMessage',
    label: 'Product Message',
    desc: 'Showcase a catalog product',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    ),
  },
]

export default function ContentBlockPicker({ onSelect, onClose }) {
  const ref = useRef(null)

  // Close when clicking OUTSIDE the picker.
  // Uses mousedown so it fires before click, but we check containment
  // so clicks INSIDE (on items) are not affected.
  useEffect(() => {
    function handleOutsideClick(e) {
      if (ref.current && !ref.current.contains(e.target)) {
        onClose()
      }
    }
    // Use capture phase so we catch events before React Flow does
    document.addEventListener('mousedown', handleOutsideClick, true)
    return () => document.removeEventListener('mousedown', handleOutsideClick, true)
  }, [onClose])

  function handleItemClick(e, blockType) {
    // Stop propagation so React Flow doesn't deselect the node
    e.stopPropagation()
    e.preventDefault()
    onSelect(blockType)
    onClose()
  }

  return (
    <div
      ref={ref}
      className="absolute left-0 bottom-full mb-2 z-50 bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden nopan nodrag"
      style={{ width: '220px' }}
      role="menu"
      aria-label="Add message component"
      // Prevent React Flow from treating clicks on the picker as canvas events
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-purple-600">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 text-white/80" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
        </svg>
        <span className="text-[11px] font-bold text-white uppercase tracking-wider">
          Message Components
        </span>
      </div>

      {/* Items — use onClick, NOT onMouseDown, so outside-click handler doesn't race */}
      <div className="py-1">
        {MESSAGE_BLOCKS.map((block) => (
          <button
            key={block.type}
            type="button"
            role="menuitem"
            onClick={(e) => handleItemClick(e, block.type)}
            className="w-full flex items-center gap-3 px-3 py-2 hover:bg-purple-50 transition-colors text-left group"
          >
            <div className="flex-shrink-0 w-7 h-7 rounded-md bg-purple-50 text-purple-600 flex items-center justify-center group-hover:bg-purple-100 transition-colors">
              {block.icon}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-gray-800 group-hover:text-purple-700 leading-tight">
                {block.label}
              </p>
              <p className="text-[10px] text-gray-400 leading-tight mt-0.5 truncate">
                {block.desc}
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
