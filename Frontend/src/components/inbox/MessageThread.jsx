import { useEffect, useRef } from 'react'
import MediaInline from './MediaInline'

function formatTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString(undefined, { hour: '2-digit', minute: '2-digit' })
}

const MEDIA_TYPES = new Set(['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT', 'STICKER'])

function MediaSummary({ message }) {
  // Phase 2b: render media inline by streaming bytes from /api/v1/messages/{id}/media.
  // Outbound was cached when we sent it; inbound is downloaded from Meta on first view.
  const content = message.content ?? {}
  const waType = (message.type || '').toLowerCase()
  const mediaPayload = content[waType] ?? {}
  const filename = mediaPayload.filename
  return (
    <MediaInline
      messageId={message.id}
      type={message.type}
      caption={message.textBody}
      filename={filename}
    />
  )
}

function MessageBubble({ message, isOutbound }) {
  const align = isOutbound ? 'justify-end' : 'justify-start'
  const bubbleClass = isOutbound
    ? 'bg-purple-600 text-white rounded-tr-sm'
    : 'bg-white text-gray-900 border border-gray-200 rounded-tl-sm'
  const isMedia = MEDIA_TYPES.has(message.type)
  return (
    <div className={`flex ${align} mb-2`}>
      <div className={`max-w-[70%] px-3 py-2 rounded-2xl ${bubbleClass}`}>
        {isMedia ? (
          <MediaSummary message={message} />
        ) : (
          <div className="text-sm whitespace-pre-wrap break-words">
            {message.textBody || <em className="opacity-70">[{message.type}]</em>}
          </div>
        )}
        <div className={`text-[10px] mt-1 ${isOutbound ? 'text-purple-100' : 'text-gray-400'}`}>
          {formatTime(message.createdAt)}
          {isOutbound && message.status && (
            <span className="ml-2">{message.status.toLowerCase()}</span>
          )}
        </div>
      </div>
    </div>
  )
}

export default function MessageThread({ messages, loading }) {
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  return (
    <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
      {loading && <div className="text-center text-sm text-gray-500 mt-8">Loading messages…</div>}
      {!loading && messages.length === 0 && (
        <div className="text-center text-sm text-gray-400 mt-8">No messages yet.</div>
      )}
      {!loading && messages.map((m) => (
        <MessageBubble key={m.id} message={m} isOutbound={m.direction !== 'INBOUND'} />
      ))}
      <div ref={endRef} />
    </div>
  )
}
