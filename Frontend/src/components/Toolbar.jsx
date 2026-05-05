import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import useWorkflowStore from '../store/workflowStore'
import FallbackIntentsModal from './FallbackIntentsModal'

export default function Toolbar({ onTestFlow }) {
  const currentWorkflow = useWorkflowStore((s) => s.currentWorkflow)
  const nodes = useWorkflowStore((s) => s.nodes)
  const edges = useWorkflowStore((s) => s.edges)
  const setFlowName = useWorkflowStore((s) => s.setFlowName)
  const setFallbackMessage = useWorkflowStore((s) => s.setFallbackMessage)
  const saveWorkflow = useWorkflowStore((s) => s.saveWorkflow)
  const deleteWorkflow = useWorkflowStore((s) => s.deleteWorkflow)
  const toggleActive = useWorkflowStore((s) => s.toggleActive)
  const setWabaId = useWorkflowStore((s) => s.setWabaId)
  const undo = useWorkflowStore((s) => s.undo)
  const redo = useWorkflowStore((s) => s.redo)
  const canUndo = useWorkflowStore((s) => s.canUndo)
  const canRedo = useWorkflowStore((s) => s.canRedo)

  const [nameInput, setNameInput] = useState(currentWorkflow.name)
  const [nameError, setNameError] = useState('')
  const [showConfirmDialog, setShowConfirmDialog] = useState(false)
  const [showFallbackDialog, setShowFallbackDialog] = useState(false)
  const [fallbackDraft, setFallbackDraft] = useState(currentWorkflow.fallbackMessage ?? '')
  const [showFallbackModal, setShowFallbackModal] = useState(false)
  const prevNameRef = useRef(currentWorkflow.name)

  useEffect(() => {
    setNameInput(currentWorkflow.name)
    prevNameRef.current = currentWorkflow.name
  }, [currentWorkflow.name])

  const hasTrigger = nodes.some(
    (n) =>
      n.data?.isTrigger === true ||
      n.type === 'webhookTriggerNode' ||
      n.type === 'startNode' ||
      n.data?.nodeType === 'webhookTrigger' ||
      n.data?.nodeType === 'START'
  )
  const hasAction = nodes.some(
    (n) =>
      n.data?.isTrigger !== true &&
      n.type !== 'webhookTriggerNode' &&
      n.type !== 'startNode' &&
      n.data?.nodeType !== 'webhookTrigger' &&
      n.data?.nodeType !== 'START'
  )
  const hasEdge = edges.length > 0
  const canSave = hasTrigger && hasAction && hasEdge && !!currentWorkflow.wabaId && !currentWorkflow.isSaving

  function handleNameBlur() {
    const trimmed = nameInput.trim()
    if (!trimmed) {
      setNameError('Flow name is required')
      setNameInput(prevNameRef.current)
    } else {
      setNameError('')
      prevNameRef.current = trimmed
      setFlowName(trimmed)
    }
  }

  function handleNameChange(e) {
    setNameInput(e.target.value)
    if (nameError) setNameError('')
  }

  function handleToggle() {
    if (currentWorkflow.id !== null) {
      toggleActive()
    }
  }

  function handleSave() {
    if (canSave) {
      saveWorkflow()
    }
  }

  return (
    <>
      {/* ── Toolbar bar ── */}
      <div
        className="flex items-center gap-2 px-4 z-10 flex-shrink-0"
        style={{ background: '#1e1e2e', height: 56, borderBottom: '1px solid rgba(255,255,255,0.06)' }}
      >
        {/* Back to flows */}
        <Link
          to="/flows"
          aria-label="Back to flows"
          className="flex items-center gap-1 px-2 py-1 rounded text-xs font-medium mr-1 hover:bg-white/10 transition-colors"
          style={{ color: 'rgba(255,255,255,0.7)' }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Flows
        </Link>

        {/* Logo mark */}
        <div className="flex items-center gap-2.5 mr-1">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'linear-gradient(135deg, #25D366, #128C7E)' }}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-white" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
              <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.558 4.122 1.532 5.855L.057 23.428a.5.5 0 00.609.61l5.652-1.48A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.693-.5-5.24-1.375l-.376-.214-3.894 1.02 1.04-3.793-.234-.389A9.96 9.96 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
            </svg>
          </div>
          {/* Divider */}
          <div className="w-px h-5" style={{ background: 'rgba(255,255,255,0.12)' }} />
        </div>

        {/* Flow name inline edit */}
        <div className="flex flex-col min-w-0">
          <input
            type="text"
            value={nameInput}
            onChange={handleNameChange}
            aria-label="Flow name"
            className="bg-transparent border-0 border-b px-1 py-0.5 text-sm font-semibold focus:outline-none transition-colors"
            style={{
              color: '#f1f5f9',
              borderBottomColor: nameError ? '#DC2626' : 'transparent',
              minWidth: 120,
              maxWidth: 200,
            }}
            onFocus={(e) => { e.target.style.borderBottomColor = '#7C3AED' }}
            onBlur={(e) => { handleNameBlur(); e.target.style.borderBottomColor = nameError ? '#DC2626' : 'transparent' }}
          />
          {nameError && (
            <span className="text-xs mt-0.5" style={{ color: '#DC2626' }} role="alert">{nameError}</span>
          )}
        </div>

        {/* Node / edge count badges */}
        <div className="flex items-center gap-1.5 ml-1">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium" style={{ background: 'rgba(124,58,237,0.2)', color: '#a78bfa' }}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6z" />
            </svg>
            {nodes.length}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium" style={{ background: 'rgba(20,184,166,0.15)', color: '#5eead4' }}>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
            {edges.length}
          </span>
        </div>

        <div className="flex-1" />

        {/* WABA ID input */}
        {!currentWorkflow.id && (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <span className="text-xs whitespace-nowrap" style={{ color: '#94a3b8' }}>WABA:</span>
            <input
              type="text"
              value={currentWorkflow.wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              aria-label="WABA ID"
              placeholder="Enter WABA ID"
              className="bg-transparent focus:outline-none text-xs w-28"
              style={{ color: '#e2e8f0' }}
            />
          </div>
        )}

        {/* Unsaved indicator */}
        {currentWorkflow.isDirty && (
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: '#F97316' }} />
            <span className="text-xs" style={{ color: '#F97316' }}>Unsaved</span>
          </div>
        )}

        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo"
            className="p-1.5 rounded-lg transition-colors focus:outline-none"
            style={{ color: canUndo ? '#94a3b8' : '#3f3f5a' }}
            onMouseEnter={(e) => { if (canUndo) e.currentTarget.style.background = 'rgba(255,255,255,0.08)' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            aria-label="Redo"
            className="p-1.5 rounded-lg transition-colors focus:outline-none"
            style={{ color: canRedo ? '#94a3b8' : '#3f3f5a' }}
            onMouseEnter={(e) => { if (canRedo) e.currentTarget.style.background = 'rgba(255,255,255,0.08)' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 10H11a8 8 0 00-8 8v2M21 10l-6 6m6-6l-6-6" />
            </svg>
          </button>
        </div>

        {/* Divider */}
        <div className="w-px h-5 mx-1" style={{ background: 'rgba(255,255,255,0.1)' }} />

        {/* Fallback & Intents button */}
        <button
          type="button"
          onClick={() => setShowFallbackModal(true)}
          aria-label="Fallback and Intents"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all focus:outline-none"
          style={{ background: 'rgba(255,255,255,0.08)', color: '#cbd5e1', border: '1px solid rgba(255,255,255,0.12)' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.14)' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)' }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
          </svg>
          Fallback &amp; Intents
        </button>

        {/* Save button */}
        <div className="relative group">
          <button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            aria-label="Save workflow"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white transition-all focus:outline-none"
            style={{
              background: canSave ? 'linear-gradient(135deg, #7C3AED, #6d28d9)' : 'rgba(124,58,237,0.3)',
              cursor: canSave ? 'pointer' : 'not-allowed',
            }}
          >
            {currentWorkflow.isSaving ? (
              <>
                <svg className="animate-spin h-3.5 w-3.5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Saving…
              </>
            ) : (
              <>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                </svg>
                Save
              </>
            )}
          </button>
          {!canSave && (
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block text-xs rounded-lg px-2.5 py-1.5 whitespace-nowrap z-50 shadow-lg" style={{ background: '#1e1e2e', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.1)' }}>
              {!currentWorkflow.wabaId ? 'Enter WABA ID' : 'Add trigger + action + edge'}
            </div>
          )}
        </div>

        {/* Fallback message button */}
        <button
          type="button"
          onClick={() => { setFallbackDraft(currentWorkflow.fallbackMessage ?? ''); setShowFallbackDialog(true) }}
          aria-label="Configure flow fallback"
          title={currentWorkflow.fallbackMessage ? 'Fallback configured' : 'No fallback configured'}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors focus:outline-none"
          style={{
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.08)',
            color: currentWorkflow.fallbackMessage ? '#a78bfa' : '#94a3b8',
          }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Fallback
          {currentWorkflow.fallbackMessage && (
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: '#a78bfa' }} />
          )}
        </button>

        {/* Publish toggle */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}>
          <span className="text-xs font-medium" style={{ color: '#94a3b8' }}>Publish</span>
          <button
            type="button"
            role="switch"
            aria-checked={currentWorkflow.isActive}
            aria-label="Toggle publish status"
            onClick={handleToggle}
            disabled={currentWorkflow.id === null}
            className="relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none"
            style={{
              background: currentWorkflow.isActive ? '#16A34A' : 'rgba(255,255,255,0.15)',
              opacity: currentWorkflow.id === null ? 0.4 : 1,
              cursor: currentWorkflow.id === null ? 'not-allowed' : 'pointer',
            }}
          >
            <span
              className="inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform"
              style={{ transform: currentWorkflow.isActive ? 'translateX(18px)' : 'translateX(3px)' }}
            />
          </button>
        </div>

        {/* Test Flow button */}
        <button
          type="button"
          onClick={onTestFlow}
          aria-label="Test flow"
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white transition-all focus:outline-none"
          style={{ background: 'linear-gradient(135deg, #0d9488, #0f766e)' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'linear-gradient(135deg, #0f766e, #115e59)' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'linear-gradient(135deg, #0d9488, #0f766e)' }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Test Flow
        </button>

        {/* Delete button */}
        {currentWorkflow.id !== null && (
          <button
            type="button"
            onClick={() => setShowConfirmDialog(true)}
            aria-label="Delete workflow"
            className="p-1.5 rounded-lg transition-colors focus:outline-none"
            style={{ color: '#6b7280' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(220,38,38,0.15)'; e.currentTarget.style.color = '#DC2626' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#6b7280' }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        )}
      </div>

      {/* ── Fallback message dialog (backend-integrated) ── */}
      {showFallbackDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} role="dialog" aria-modal="true" aria-labelledby="fallback-dialog-title">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-lg w-full mx-4">
            <h2 id="fallback-dialog-title" className="text-base font-semibold text-gray-900">Flow fallback message</h2>
            <p className="text-xs text-gray-500 mt-1">
              Sent when this flow is paused on a step that expects a button tap, list pick,
              location, or email/phone, and the user replies with something else. The flow stays
              on the same step so they can try again. Leave blank to disable for this flow.
            </p>
            <textarea
              value={fallbackDraft}
              maxLength={1024}
              onChange={(e) => setFallbackDraft(e.target.value)}
              placeholder="Sorry, I didn't catch that. Please tap one of the buttons above to continue."
              rows={4}
              className="mt-4 w-full px-3 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
            />
            <div className="mt-1 flex justify-end text-xs text-gray-400">{fallbackDraft.length} / 1024</div>
            <div className="flex justify-end gap-2 mt-4">
              <button type="button" onClick={() => setShowFallbackDialog(false)} className="px-4 py-2 rounded-xl text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors focus:outline-none">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => { setFallbackMessage(fallbackDraft.trim()); setShowFallbackDialog(false) }}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white transition-colors focus:outline-none"
                style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
              >
                Apply
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-3">Don't forget to save the flow afterwards.</p>
          </div>
        </div>
      )}

      {/* ── Fallback & Intents modal ── */}
      {showFallbackModal && (
        <FallbackIntentsModal onClose={() => setShowFallbackModal(false)} />
      )}

      {/* ── Confirm delete dialog ── */}
      {showConfirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(220,38,38,0.1)' }}>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" style={{ color: '#DC2626' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </div>
              <div>
                <h2 id="confirm-dialog-title" className="text-sm font-semibold text-gray-900">
                  Delete &ldquo;{currentWorkflow.name}&rdquo;?
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">This action cannot be undone.</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowConfirmDialog(false)} className="px-4 py-2 rounded-xl text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors focus:outline-none">
                Cancel
              </button>
              <button type="button" onClick={() => { setShowConfirmDialog(false); deleteWorkflow() }} className="px-4 py-2 rounded-xl text-sm font-medium text-white transition-colors focus:outline-none" style={{ background: '#DC2626' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#b91c1c' }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#DC2626' }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
