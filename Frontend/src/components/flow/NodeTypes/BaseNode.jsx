import useWorkflowStore from '../../../store/workflowStore'

/**
 * BaseNode — shared shell for all custom node types.
 * Uses `nopan` class on interactive elements so React Flow
 * doesn't swallow click events.
 */
export default function BaseNode({ id, selected, headerColor, headerLabel, children }) {
  const deleteNodeById = useWorkflowStore((s) => s.deleteNodeById)
  const openConfigModal = useWorkflowStore((s) => s.openConfigModal)
  const customLabel = useWorkflowStore((s) => s.nodes.find((n) => n.id === id)?.data?.label)
  const displayLabel = customLabel?.trim() || headerLabel

  return (
    <div
      className={`rounded-xl overflow-hidden bg-white min-w-[200px] max-w-[240px] transition-shadow ${
        selected
          ? 'shadow-lg ring-2 ring-offset-1 ring-blue-400'
          : 'shadow-md hover:shadow-lg'
      }`}
      style={{ border: '1px solid #e5e7eb' }}
    >
      {/* Colored header bar */}
      <div
        className="flex items-center justify-between px-3 py-2 gap-2"
        style={{ backgroundColor: headerColor }}
      >
        <span className="text-xs font-semibold text-white truncate flex-1" title={displayLabel}>{displayLabel}</span>

        <div className="flex items-center gap-1 flex-shrink-0 nopan">
          {/* Config button */}
          <button
            type="button"
            aria-label="Configure node"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); openConfigModal(id) }}
            className="text-white/70 hover:text-white transition-colors p-0.5 rounded focus:outline-none"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>

          {/* Delete button */}
          <button
            type="button"
            aria-label="Delete node"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); deleteNodeById(id) }}
            className="text-white/70 hover:text-white transition-colors p-0.5 rounded focus:outline-none"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Node content */}
      <div className="px-3 py-2.5 text-xs text-gray-600">
        {children}
      </div>
    </div>
  )
}
