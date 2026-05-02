import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { inboxService } from '../services/inboxService'
import ConversationList from '../components/inbox/ConversationList'
import MessageThread from '../components/inbox/MessageThread'
import MessageComposer from '../components/inbox/MessageComposer'
import ContactPanel from '../components/inbox/ContactPanel'

const POLL_MS = 5000

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

export default function InboxPage() {
  const claims = decodeJwt(localStorage.getItem('smartx_auth_token'))
  const currentUserEmail = claims?.sub

  const [selected, setSelected] = useState(null)        // ConversationSummaryDto
  const [messages, setMessages] = useState([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)
  const pollRef = useRef(null)

  // Refresh selected conversation + its messages on tick.
  useEffect(() => {
    if (!selected) {
      setMessages([])
      return
    }
    let cancelled = false
    setMessagesLoading(messages.length === 0)
    Promise.all([
      inboxService.get(selected.id),
      inboxService.messages(selected.id, 0, 200),
    ])
      .then(([convRes, msgRes]) => {
        if (cancelled) return
        setSelected(convRes.data)
        setMessages(msgRes.data?.content ?? [])
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setMessagesLoading(false) })
    return () => { cancelled = true }
  }, [selected?.id, refreshTick])  // eslint-disable-line react-hooks/exhaustive-deps

  // Poll: refresh selection + list every POLL_MS.
  useEffect(() => {
    pollRef.current = setInterval(() => setRefreshTick((t) => t + 1), POLL_MS)
    return () => clearInterval(pollRef.current)
  }, [])

  function handleSelect(c) {
    setSelected(c)
    setMessages([])
  }

  function handleAfterAction() {
    setRefreshTick((t) => t + 1)
  }

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/flows" className="text-sm text-gray-500 hover:text-gray-700">← Flows</Link>
          <h1 className="text-base font-bold text-gray-900">Inbox</h1>
        </div>
        <div className="text-xs text-gray-500">{currentUserEmail}</div>
      </header>

      <div className="flex-1 flex min-h-0">
        <div className="w-80 flex-shrink-0">
          <ConversationList
            selectedId={selected?.id}
            onSelect={handleSelect}
            refreshTick={refreshTick}
            currentUserEmail={currentUserEmail}
          />
        </div>

        <div className="flex-1 flex flex-col min-w-0">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center text-sm text-gray-400 bg-gray-50">
              Pick a conversation to start.
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-gray-200 bg-white flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-gray-900">{selected.contactName || selected.contactPhone}</p>
                  <p className="text-xs text-gray-500">+{selected.contactPhone}</p>
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  {selected.botHandling ? (
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-semibold">BOT</span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-green-100 text-green-700 font-semibold">HUMAN</span>
                  )}
                </div>
              </div>
              <MessageThread messages={messages} loading={messagesLoading} />
              <MessageComposer conversation={selected} onSent={handleAfterAction} />
            </>
          )}
        </div>

        {selected && (
          <ContactPanel
            conversation={selected}
            currentUserEmail={currentUserEmail}
            onUpdate={handleAfterAction}
          />
        )}
      </div>
    </div>
  )
}
