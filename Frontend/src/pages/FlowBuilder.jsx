import { useEffect, useState, useRef } from 'react'
import { useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import useWorkflowStore from '../store/workflowStore'
import Toolbar from '../components/Toolbar'
import ComponentLibrary from '../components/ComponentLibrary'
import FlowCanvas from '../components/flow/FlowCanvas'
import NodeConfigPanel from '../components/NodeConfigPanel'
import ChatSimulator from '../components/ChatSimulator'
import LoadingSpinner from '../components/LoadingSpinner'

function FlowBuilder() {
  const params = useParams()
  const [showDraftBanner, setShowDraftBanner] = useState(false)
  const [isLoadingWorkflow, setIsLoadingWorkflow] = useState(false)
  const [showChatSimulator, setShowChatSimulator] = useState(false)
  const initializedRef = useRef(false)

  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId)
  const restoreDraft = useWorkflowStore((s) => s.restoreDraft)
  const discardDraft = useWorkflowStore((s) => s.discardDraft)
  const initNewWorkflow = useWorkflowStore((s) => s.initNewWorkflow)
  const loadWorkflow = useWorkflowStore((s) => s.loadWorkflow)
  const undo = useWorkflowStore((s) => s.undo)
  const redo = useWorkflowStore((s) => s.redo)

  useEffect(() => {
    function handleKeyDown(e) {
      const tag = document.activeElement?.tagName
      // Don't fire when typing in an input/textarea
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'z') {
        e.preventDefault()
        undo()
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'z'))) {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [undo, redo])

  useEffect(() => {
    if (initializedRef.current) return
    initializedRef.current = true

    const init = async () => {
      const wabaId = localStorage.getItem('wabaId') ||
                     localStorage.getItem('waba_id') ||
                     localStorage.getItem('smartx_waba_id') ||
                     'default-waba'

      if (params.id) {
        setIsLoadingWorkflow(true)
        try {
          await loadWorkflow(params.id)
        } finally {
          setIsLoadingWorkflow(false)
        }
      } else {
        initNewWorkflow(wabaId)
      }
      const draftKey = `flow_draft_${params.id ?? 'new'}`
      setShowDraftBanner(sessionStorage.getItem(draftKey) !== null)
    }

    init()
  }, [])

  function handleRestoreDraft() {
    restoreDraft()
    setShowDraftBanner(false)
    toast.success('Draft restored')
  }

  function handleDiscardDraft() {
    discardDraft()
    setShowDraftBanner(false)
    toast.success('Draft discarded')
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ background: '#f8fafc' }}>
      {/* ── Loading overlay ── */}
      {isLoadingWorkflow && (
        <div
          className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4"
          style={{ background: 'rgba(15,15,30,0.7)', backdropFilter: 'blur(6px)' }}
        >
          <div className="relative w-14 h-14">
            <div className="absolute inset-0 rounded-full border-4" style={{ borderColor: 'rgba(124,58,237,0.2)' }} />
            <div className="absolute inset-0 rounded-full border-4 border-t-transparent animate-spin" style={{ borderColor: '#7C3AED', borderTopColor: 'transparent' }} />
          </div>
          <p className="text-sm font-medium" style={{ color: '#94a3b8' }}>Loading workflow…</p>
        </div>
      )}

      {/* ── Draft restore banner (floating toast-style) ── */}
      {showDraftBanner && (
        <div
          className="absolute top-16 left-1/2 z-40 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl"
          style={{
            transform: 'translateX(-50%)',
            background: '#1e1e2e',
            border: '1px solid rgba(249,115,22,0.35)',
            animation: 'slideDown 0.3s ease-out',
            minWidth: 360,
          }}
        >
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(249,115,22,0.15)' }}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" style={{ color: '#F97316' }} viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
          </div>
          <p className="text-sm flex-1" style={{ color: '#cbd5e1' }}>
            You have unsaved changes. Restore them?
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors"
              style={{ background: '#F97316' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#ea6c00' }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#F97316' }}
            >
              Restore
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
              style={{ background: 'rgba(255,255,255,0.08)', color: '#94a3b8' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.12)' }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)' }}
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* ── Toolbar ── */}
      <Toolbar onTestFlow={() => setShowChatSimulator(true)} />

      {/* ── Main 3-panel layout ── */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* Left: Component Library */}
        <ComponentLibrary />

        {/* Center: Canvas */}
        <div className="flex-1 relative overflow-hidden">
          <FlowCanvas />

          {/* Chat Simulator overlay */}
          {showChatSimulator && (
            <ChatSimulator onClose={() => setShowChatSimulator(false)} />
          )}
        </div>

        {/* Right: Node Config Panel */}
        {selectedNodeId && (
          <NodeConfigPanel />
        )}
      </div>

      {/* Slide-down animation keyframe */}
      <style>{`
        @keyframes slideDown {
          from { opacity: 0; transform: translateX(-50%) translateY(-12px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>
    </div>
  )
}

export default FlowBuilder
