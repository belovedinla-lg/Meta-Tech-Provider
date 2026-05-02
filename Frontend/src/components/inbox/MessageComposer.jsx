import { useState } from 'react'
import { inboxService } from '../../services/inboxService'

const WINDOW_HOURS = 24

function windowState(lastInboundAt) {
  if (!lastInboundAt) return { open: false, remainingHours: 0 }
  const ms = Date.now() - new Date(lastInboundAt).getTime()
  const remainingHours = WINDOW_HOURS - ms / (60 * 60 * 1000)
  return { open: remainingHours > 0, remainingHours: Math.max(0, remainingHours) }
}

export default function MessageComposer({ conversation, onSent }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const { open, remainingHours } = windowState(conversation?.lastInboundAt)

  async function handleSend(e) {
    e.preventDefault()
    if (!text.trim() || !conversation) return
    setError('')
    setSending(true)
    try {
      await inboxService.send(conversation.id, text)
      setText('')
      onSent?.()
    } catch (err) {
      setError(err.response?.data?.message ?? 'Failed to send')
    } finally {
      setSending(false)
    }
  }

  if (!conversation) return null

  return (
    <div className="border-t border-gray-200 bg-white p-3">
      {!open && (
        <div className="mb-2 px-3 py-2 rounded-md bg-yellow-50 border border-yellow-200 text-xs text-yellow-800">
          Customer service window has closed (24h since last inbound). Free-form text is blocked by Meta — use a template message (Phase 2).
        </div>
      )}
      {open && remainingHours < 4 && (
        <div className="mb-2 px-3 py-2 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-700">
          {remainingHours.toFixed(1)}h left in the customer service window.
        </div>
      )}
      {error && (
        <div className="mb-2 px-3 py-2 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
          {typeof error === 'string' ? error : 'Send failed'}
        </div>
      )}
      <form onSubmit={handleSend} className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSend(e)
            }
          }}
          rows={2}
          disabled={!open || sending}
          placeholder={open ? 'Type a reply… (Shift+Enter for newline)' : 'Window closed — use a template'}
          className="flex-1 resize-none border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-50 disabled:text-gray-400"
        />
        <button
          type="submit"
          disabled={!open || sending || !text.trim()}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
      </form>
    </div>
  )
}
