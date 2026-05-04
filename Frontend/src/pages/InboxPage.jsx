import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { inboxService } from '../services/inboxService'
import { createInboxClient } from '../services/inboxStomp'
import ConversationList from '../components/inbox/ConversationList'
import MessageThread from '../components/inbox/MessageThread'
import MessageComposer from '../components/inbox/MessageComposer'
import ContactPanel from '../components/inbox/ContactPanel'
import UserMenu from '../components/UserMenu'

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

export default function InboxPage() {
  const claims = useMemo(() => decodeJwt(localStorage.getItem('smartx_auth_token')), [])
  const currentUserEmail = claims?.sub
  const wabaId = claims?.wabaId
  const roles = claims?.roles ?? []
  const isAdmin = roles.includes('ADMIN')

  const [selected, setSelected] = useState(null)
  const [messages, setMessages] = useState([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [listRefreshTick, setListRefreshTick] = useState(0)
  const [onlineEmails, setOnlineEmails] = useState(new Set())
  const [typingEmail, setTypingEmail] = useState(null) // email currently typing in selected conv

  const clientRef = useRef(null)
  const typingTimerRef = useRef(null)

  // Open a single STOMP client for the page lifetime.
  useEffect(() => {
    clientRef.current = createInboxClient()
    return () => clientRef.current?.close()
  }, [])

  // Subscribe to the WABA-level conversation feed → bump list refresh.
  useEffect(() => {
    if (!wabaId || !clientRef.current) return
    const unsub = clientRef.current.subscribe(
      `/topic/waba/${wabaId}/conversations`,
      (summary) => {
        setListRefreshTick((t) => t + 1)
        // If the affected conversation is the one we have open, merge in fresh fields.
        setSelected((cur) => (cur && cur.id === summary.id ? summary : cur))
      }
    )
    return unsub
  }, [wabaId])

  // Load the selected conversation + its message history.
  useEffect(() => {
    if (!selected) { setMessages([]); return }
    let cancelled = false
    setMessagesLoading(true)
    inboxService.messages(selected.id, 0, 200)
      .then((res) => { if (!cancelled) setMessages(res.data?.content ?? []) })
      .catch(() => {})
      .finally(() => { if (!cancelled) setMessagesLoading(false) })
    return () => { cancelled = true }
  }, [selected?.id])

  // Subscribe to the active conversation's message feed.
  useEffect(() => {
    if (!selected || !clientRef.current) return
    const unsub = clientRef.current.subscribe(
      `/topic/conversation/${selected.id}/messages`,
      (msg) => {
        setMessages((prev) => prev.some((m) => m.id === msg.id) ? prev : [...prev, msg])
      }
    )
    return unsub
  }, [selected?.id])

  // Subscribe to WABA-level presence updates.
  useEffect(() => {
    if (!wabaId || !clientRef.current) return
    const unsub = clientRef.current.subscribe(
      `/topic/waba/${wabaId}/presence`,
      (emails) => setOnlineEmails(new Set(Array.isArray(emails) ? emails : []))
    )
    return unsub
  }, [wabaId])

  // Subscribe to typing events for the active conversation. Self-typing events
  // are ignored; everyone else's typing flips an indicator that auto-clears.
  useEffect(() => {
    if (!selected || !clientRef.current) return
    setTypingEmail(null)
    const unsub = clientRef.current.subscribe(
      `/topic/conversation/${selected.id}/typing`,
      (evt) => {
        if (!evt?.email || evt.email === currentUserEmail) return
        setTypingEmail(evt.email)
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current)
        typingTimerRef.current = setTimeout(() => setTypingEmail(null), 4000)
      }
    )
    return () => {
      unsub()
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current)
    }
  }, [selected?.id, currentUserEmail])

  function handleSelect(c) {
    setSelected(c)
    setMessages([])
  }

  function handleAfterAction() {
    // The action will also broadcast over STOMP, but kick the list once locally
    // so the user sees an immediate change while the round-trip is in flight.
    setListRefreshTick((t) => t + 1)
  }

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/flows" className="text-sm text-gray-500 hover:text-gray-700">← Flows</Link>
          <h1 className="text-base font-bold text-gray-900">Inbox</h1>
        </div>
        <UserMenu />
      </header>

      <div className="flex-1 flex min-h-0">
        <div className="w-80 flex-shrink-0">
          <ConversationList
            selectedId={selected?.id}
            onSelect={handleSelect}
            refreshTick={listRefreshTick}
            currentUserEmail={currentUserEmail}
            onlineEmails={onlineEmails}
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
              {typingEmail && (
                <div className="px-4 py-1 border-t border-gray-100 bg-gray-50 text-xs text-gray-500 italic">
                  {typingEmail} is typing…
                </div>
              )}
              <MessageComposer
                conversation={selected}
                onSent={handleAfterAction}
                readOnly={isAdmin}
                stompClient={clientRef.current}
              />
            </>
          )}
        </div>

        {selected && (
          <ContactPanel
            conversation={selected}
            currentUserEmail={currentUserEmail}
            onUpdate={handleAfterAction}
            readOnly={isAdmin}
            onlineEmails={onlineEmails}
          />
        )}
      </div>
    </div>
  )
}
