import { useState } from 'react'
import useWorkflowStore from '../store/workflowStore'

const MESSAGE_TYPES = ['TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT']

/**
 * Toggle switch component
 */
function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors focus:outline-none"
      style={{ background: checked ? '#2563EB' : '#d1d5db' }}
    >
      <span
        className="inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform"
        style={{ transform: checked ? 'translateX(18px)' : 'translateX(3px)' }}
      />
    </button>
  )
}

/**
 * A single intent row — title, description, toggle, type selector, message input
 */
function IntentRow({ title, description, value, onChange }) {
  return (
    <div className="mb-6">
      {/* Header row */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-sm font-semibold text-blue-600">{title}</p>
          <p className="text-xs text-gray-500 mt-0.5">{description}</p>
        </div>
        <Toggle
          checked={value.enabled}
          onChange={(v) => onChange({ ...value, enabled: v })}
        />
      </div>

      {/* Type + message — always visible but dimmed when disabled */}
      <div
        className="flex items-center gap-2 transition-opacity"
        style={{ opacity: value.enabled ? 1 : 0.4, pointerEvents: value.enabled ? 'auto' : 'none' }}
      >
        {/* Type selector */}
        <select
          value={value.type}
          onChange={(e) => onChange({ ...value, type: e.target.value })}
          className="flex-shrink-0 px-2 py-2 text-xs border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
          style={{ minWidth: 90 }}
        >
          {MESSAGE_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>

        {/* Message input */}
        <input
          type="text"
          value={value.message}
          onChange={(e) => onChange({ ...value, message: e.target.value })}
          placeholder="Type message..."
          className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-400"
        />
      </div>
    </div>
  )
}

export default function FallbackIntentsModal({ onClose }) {
  const fallbackIntents = useWorkflowStore((s) => s.fallbackIntents)
  const setFallbackIntents = useWorkflowStore((s) => s.setFallbackIntents)

  // Local copy so changes only commit on "Done"
  const [local, setLocal] = useState({ ...fallbackIntents })

  function handleDone() {
    setFallbackIntents(local)
    onClose()
  }

  function updateIntent(key, value) {
    setLocal((prev) => ({ ...prev, [key]: value }))
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(3px)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="fallback-modal-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full mx-4 overflow-hidden"
        style={{ maxWidth: 480 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 id="fallback-modal-title" className="text-base font-semibold text-gray-900">
            Fallback and Intents
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors focus:outline-none"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          <IntentRow
            title="Default Message"
            description="This message will trigger when the user does not respond as per the flow"
            value={local.defaultMessage}
            onChange={(v) => updateIntent('defaultMessage', v)}
          />

          {/* Divider */}
          <div className="border-t border-gray-100 mb-6" />

          <IntentRow
            title="Order Message"
            description="This message will trigger when the user places an order with checkout link"
            value={local.orderMessage}
            onChange={(v) => updateIntent('orderMessage', v)}
          />
        </div>

        {/* Footer */}
        <div className="flex justify-end px-6 py-4 border-t border-gray-100">
          <button
            type="button"
            onClick={handleDone}
            className="px-6 py-2 rounded-lg text-sm font-semibold text-white transition-colors focus:outline-none"
            style={{ background: '#2563EB' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#1d4ed8' }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#2563EB' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
