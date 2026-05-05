import { useState } from 'react'
import useWorkflowStore from '../../../store/workflowStore'
import ContentBlockPicker from './ContentBlockPicker'

/**
 * BaseNode — shared shell for all custom node types.
 *
 * Props:
 *   id, selected, headerColor, headerLabel  — standard
 *   children                                — node body content
 *   showAddContent (bool, default false)    — show "+ Add Content" button
 *                                             Only true on Message Component nodes
 *
 * Behavior:
 *   Clicking "+ Add Content" opens ContentBlockPicker (message types only).
 *   Selecting a type calls store.addConnectedNode() which:
 *     1. Creates a new independent node (separate card)
 *     2. Positions it below the current node
 *     3. Auto-wires an edge: current → new
 *   This satisfies the node-based architecture requirement:
 *   every component is its own node, connected by edges.
 */
export default function BaseNode({
  id,
  selected,
  headerColor,
  headerLabel,
  children,
  showAddContent = false,
  hideCopy = false,
}) {
  const deleteNodeById    = useWorkflowStore((s) => s.deleteNodeById)
  const openConfigModal   = useWorkflowStore((s) => s.openConfigModal)
  const addConnectedNode  = useWorkflowStore((s) => s.addConnectedNode)
  const duplicateNode     = useWorkflowStore((s) => s.duplicateNode)
  const customLabel       = useWorkflowStore((s) => s.nodes.find((n) => n.id === id)?.data?.label)
  const displayLabel      = customLabel?.trim() || headerLabel

  const [pickerOpen, setPickerOpen] = useState(false)

  function handleAddContent(blockType) {
    // Creates a new separate node + edge atomically via the store
    addConnectedNode(id, blockType)
    setPickerOpen(false)
  }

  return (
    <div
      className={`rounded-xl overflow-visible bg-white transition-shadow ${
        selected
          ? 'shadow-xl ring-2 ring-offset-2 ring-purple-400'
          : 'shadow-md hover:shadow-lg'
      }`}
      style={{ border: '1px solid #e5e7eb', minWidth: '220px', maxWidth: '260px' }}
    >
      {/* ── Header ─────────────────────────────────────────── */}
      <div
        className="flex items-center justify-between px-3 py-2.5 gap-2 rounded-t-xl"
        style={{ backgroundColor: headerColor }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-white/40 flex-shrink-0" />
          <span className="text-xs font-bold text-white truncate" title={displayLabel}>
            {displayLabel}
          </span>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0 nopan">
          {/* Configure */}
          <button
            type="button"
            aria-label="Configure node"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); openConfigModal(id) }}
            className="w-6 h-6 flex items-center justify-center rounded text-white/70 hover:text-white hover:bg-white/20 transition-colors focus:outline-none"
            title="Configure"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>

          {/* Duplicate / Copy */}
          {!hideCopy && (
          <button
            type="button"
            aria-label="Duplicate node"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); duplicateNode(id) }}
            className="w-6 h-6 flex items-center justify-center rounded text-white/70 hover:text-white hover:bg-white/20 transition-colors focus:outline-none"
            title="Duplicate"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </button>
          )}

          {/* Delete */}
          <button
            type="button"
            aria-label="Delete node"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); deleteNodeById(id) }}
            className="w-6 h-6 flex items-center justify-center rounded text-white/70 hover:text-white hover:bg-white/20 transition-colors focus:outline-none"
            title="Delete"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* ── Body ───────────────────────────────────────────── */}
      <div className="px-3 py-3 text-xs text-gray-600">
        {children}
      </div>

      {/* ── + Add Content (MESSAGE NODES ONLY) ─────────────── */}
      {showAddContent && (
        <>
          <div className="mx-3 border-t border-gray-100" />
          <div
            className="relative px-3 py-2.5 nopan nodrag"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Add message component"
              onClick={(e) => {
                e.stopPropagation()
                e.preventDefault()
                setPickerOpen((v) => !v)
              }}
              className={`
                w-full flex items-center justify-center gap-1.5 py-2 rounded-lg
                border border-dashed text-[11px] font-semibold transition-all
                ${pickerOpen
                  ? 'border-purple-500 text-purple-600 bg-purple-50'
                  : 'border-gray-300 text-gray-400 hover:border-purple-400 hover:text-purple-600 hover:bg-purple-50'
                }
              `}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Add Content
            </button>

            {pickerOpen && (
              <ContentBlockPicker
                onSelect={handleAddContent}
                onClose={() => setPickerOpen(false)}
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}
