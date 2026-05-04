import { useRef, useState } from 'react'
import { inboxService } from '../../services/inboxService'
import TemplatePicker from './TemplatePicker'

const WINDOW_HOURS = 24
const MAX_FILE_BYTES = 16 * 1024 * 1024 // Meta caps non-document at 16MB; document goes up to 100MB but keep simple.

function windowState(lastInboundAt) {
  if (!lastInboundAt) return { open: false, remainingHours: 0 }
  const ms = Date.now() - new Date(lastInboundAt).getTime()
  const remainingHours = WINDOW_HOURS - ms / (60 * 60 * 1000)
  return { open: remainingHours > 0, remainingHours: Math.max(0, remainingHours) }
}

function prettyBytes(n) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export default function MessageComposer({ conversation, onSent, readOnly = false, stompClient = null }) {
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [showTemplatePicker, setShowTemplatePicker] = useState(false)
  const fileInputRef = useRef(null)
  // Throttle typing pings: send at most one every 2.5 seconds while keys are coming in.
  const lastTypingPingRef = useRef(0)
  function pingTyping() {
    if (!stompClient || !conversation || readOnly) return
    const now = Date.now()
    if (now - lastTypingPingRef.current < 2500) return
    lastTypingPingRef.current = now
    stompClient.publish?.(`/app/conversation/${conversation.id}/typing`, {})
  }

  const { open, remainingHours } = windowState(conversation?.lastInboundAt)

  function pickFile(f) {
    if (!f) return
    if (f.size > MAX_FILE_BYTES) {
      setError(`File too large (${prettyBytes(f.size)}). Max 16 MB.`)
      return
    }
    setError('')
    setFile(f)
  }

  function clearFile() {
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleSend(e) {
    e.preventDefault()
    if (!conversation || sending) return
    if (!file && !text.trim()) return
    setError('')
    setSending(true)
    try {
      if (file) {
        await inboxService.sendMedia(conversation.id, file, text.trim() || null)
      } else {
        await inboxService.send(conversation.id, text)
      }
      setText('')
      clearFile()
      onSent?.()
    } catch (err) {
      setError(err.response?.data?.message ?? err.message ?? 'Failed to send')
    } finally {
      setSending(false)
    }
  }

  if (!conversation) return null

  if (readOnly) {
    return (
      <div className="border-t border-gray-200 bg-white p-3">
        <div className="px-3 py-2 rounded-md bg-blue-50 border border-blue-200 text-xs text-blue-700">
          Admin view (read-only). Log in as an agent to reply or send media.
        </div>
      </div>
    )
  }

  return (
    <div className="border-t border-gray-200 bg-white p-3">
      {showTemplatePicker && (
        <TemplatePicker
          conversation={conversation}
          onClose={() => setShowTemplatePicker(false)}
          onSent={() => onSent?.()}
        />
      )}
      {!open && (
        <div className="mb-2 px-3 py-2 rounded-md bg-yellow-50 border border-yellow-200 text-xs text-yellow-800 flex items-center justify-between">
          <span>Customer service window has closed (24h since last inbound). Free-form replies are blocked — send a template instead.</span>
          <button
            onClick={() => setShowTemplatePicker(true)}
            className="ml-3 px-2 py-1 text-[11px] font-semibold rounded bg-yellow-700 text-white hover:bg-yellow-800"
          >
            Send template
          </button>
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

      {file && (
        <div className="mb-2 flex items-center gap-2 px-3 py-2 rounded-md bg-purple-50 border border-purple-200 text-xs text-purple-800">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
          <span className="font-medium truncate flex-1">{file.name}</span>
          <span className="text-purple-600">{prettyBytes(file.size)}</span>
          <button type="button" onClick={clearFile} className="text-purple-600 hover:text-purple-800" aria-label="Remove file">×</button>
        </div>
      )}

      <form onSubmit={handleSend} className="flex items-end gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt"
          onChange={(e) => pickFile(e.target.files?.[0])}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={!open || sending}
          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Attach file"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => setShowTemplatePicker(true)}
          disabled={sending}
          className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Send template message"
          title="Send template (works even outside 24h window)"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
        </button>

        <textarea
          value={text}
          onChange={(e) => { setText(e.target.value); pingTyping() }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSend(e)
            }
          }}
          rows={2}
          disabled={!open || sending}
          placeholder={
            !open ? 'Window closed — use a template'
              : file ? 'Optional caption…'
              : 'Type a reply… (Shift+Enter for newline)'
          }
          className="flex-1 resize-none border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:bg-gray-50 disabled:text-gray-400"
        />
        <button
          type="submit"
          disabled={!open || sending || (!file && !text.trim())}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
        >
          {sending ? 'Sending…' : 'Send'}
        </button>
      </form>
    </div>
  )
}
