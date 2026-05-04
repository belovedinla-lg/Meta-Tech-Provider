import { useEffect, useState } from 'react'
import { inboxService } from '../../services/inboxService'

function timeAgo(iso) {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  const d = Math.floor(h / 24)
  return `${d}d`
}

function initials(name, phone) {
  if (name) {
    return name.split(/\s+/).map((s) => s[0]).slice(0, 2).join('').toUpperCase()
  }
  return (phone ?? '?').slice(-2)
}

export default function ConversationList({ selectedId, onSelect, refreshTick, currentUserEmail, onlineEmails }) {
  const [conversations, setConversations] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('OPEN')
  const [filterAssigned, setFilterAssigned] = useState('all')
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    inboxService.list({ status: filterStatus, assignedTo: filterAssigned })
      .then((res) => { if (!cancelled) setConversations(res.data?.content ?? []) })
      .catch((err) => { if (!cancelled) setError(err.response?.data?.message ?? 'Failed to load conversations') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [filterStatus, filterAssigned, refreshTick])

  return (
    <div className="flex flex-col h-full bg-white border-r border-gray-200">
      <div className="px-4 py-3 border-b border-gray-200">
        <h2 className="text-sm font-bold text-gray-900 mb-3">Inbox</h2>
        <div className="flex gap-2">
          <select
            value={filterAssigned}
            onChange={(e) => setFilterAssigned(e.target.value)}
            className="text-xs border border-gray-200 rounded px-2 py-1 flex-1 focus:outline-none focus:ring-1 focus:ring-purple-500"
          >
            <option value="all">All</option>
            <option value="me">Mine</option>
            <option value="unassigned">Unassigned</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-purple-500"
          >
            <option value="OPEN">Open</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && <div className="p-6 text-center text-sm text-gray-500">Loading…</div>}
        {error && <div className="p-4 text-sm text-red-600">{typeof error === 'string' ? error : 'Error'}</div>}
        {!loading && !error && conversations.length === 0 && (
          <div className="p-6 text-center text-sm text-gray-500">No conversations match this filter.</div>
        )}
        {!loading && conversations.map((c) => {
          const isSelected = c.id === selectedId
          const ownedByMe = c.assignedAgentEmail === currentUserEmail
          return (
            <button
              key={c.id}
              onClick={() => onSelect(c)}
              className={`w-full text-left px-4 py-3 border-b border-gray-100 hover:bg-gray-50 transition-colors ${isSelected ? 'bg-purple-50' : ''}`}
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-semibold text-white" style={{ background: 'linear-gradient(135deg, #25D366, #128C7E)' }}>
                  {initials(c.contactName, c.contactPhone)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {c.contactName || c.contactPhone}
                    </p>
                    <span className="text-xs text-gray-400 flex-shrink-0">{timeAgo(c.lastMessageAt)}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <p className="text-xs text-gray-500 truncate flex-1">+{c.contactPhone}</p>
                    {c.botHandling && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">BOT</span>
                    )}
                    {c.assignedAgentEmail && (
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded inline-flex items-center gap-1 ${ownedByMe ? 'bg-purple-100 text-purple-700' : 'bg-gray-100 text-gray-600'}`}>
                        {ownedByMe ? 'YOU' : c.assignedAgentName || 'AGENT'}
                        <span
                          title={onlineEmails?.has?.(c.assignedAgentEmail) ? 'Online' : 'Offline'}
                          className={`inline-block h-1.5 w-1.5 rounded-full ${onlineEmails?.has?.(c.assignedAgentEmail) ? 'bg-green-500' : 'bg-gray-400'}`}
                        />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
