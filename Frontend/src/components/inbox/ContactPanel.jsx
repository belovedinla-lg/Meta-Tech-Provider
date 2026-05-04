import { useState } from 'react'
import { inboxService } from '../../services/inboxService'

function PresenceDot({ online, title }) {
  return (
    <span
      title={title ?? (online ? 'Online' : 'Offline')}
      aria-label={online ? 'Online' : 'Offline'}
      className={`inline-block h-2 w-2 rounded-full ml-1 ${online ? 'bg-green-500' : 'bg-gray-300'}`}
    />
  )
}

export default function ContactPanel({ conversation, currentUserEmail, onUpdate, readOnly = false, onlineEmails }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!conversation) return null

  const ownedByMe = conversation.assignedAgentEmail === currentUserEmail
  const ownedBySomeoneElse = conversation.assignedAgentEmail && !ownedByMe
  const unowned = !conversation.assignedAgentEmail

  async function run(action) {
    setError('')
    setBusy(true)
    try {
      await action()
      onUpdate?.()
    } catch (err) {
      setError(err.response?.data?.message ?? 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="w-72 border-l border-gray-200 bg-white p-4 flex flex-col gap-4 overflow-y-auto">
      <div>
        <div className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-semibold text-white mx-auto" style={{ background: 'linear-gradient(135deg, #25D366, #128C7E)' }}>
          {(conversation.contactName || conversation.contactPhone)?.slice(0, 2).toUpperCase()}
        </div>
        <h3 className="text-center text-sm font-semibold text-gray-900 mt-2">
          {conversation.contactName || 'Unknown'}
        </h3>
        <p className="text-center text-xs text-gray-500">+{conversation.contactPhone}</p>
      </div>

      <div className="bg-gray-50 rounded-lg px-3 py-2 text-xs space-y-1">
        <div className="flex justify-between"><span className="text-gray-500">Status</span><span className="font-medium">{conversation.status}</span></div>
        <div className="flex justify-between"><span className="text-gray-500">Bot</span><span className="font-medium">{conversation.botHandling ? 'On' : 'Off'}</span></div>
        <div className="flex justify-between">
          <span className="text-gray-500">Assigned to</span>
          <span className="font-medium truncate ml-2 inline-flex items-center">
            {conversation.assignedAgentEmail ?? '—'}
            {conversation.assignedAgentEmail && (
              <PresenceDot
                online={onlineEmails?.has?.(conversation.assignedAgentEmail) ?? false}
                title={onlineEmails?.has?.(conversation.assignedAgentEmail) ? 'Agent online' : 'Agent offline'}
              />
            )}
          </span>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-xs text-red-700">
          {typeof error === 'string' ? error : 'Error'}
        </div>
      )}

      {readOnly && (
        <div className="bg-blue-50 border border-blue-200 rounded-md px-3 py-2 text-xs text-blue-700">
          Admin view (read-only). Log in as an agent to claim or reply.
        </div>
      )}

      <div className="flex flex-col gap-2">
        {!readOnly && unowned && (
          <button
            disabled={busy}
            onClick={() => run(() => inboxService.claim(conversation.id))}
            className="w-full px-3 py-2 rounded-md text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
          >Claim</button>
        )}
        {!readOnly && ownedByMe && (
          <button
            disabled={busy}
            onClick={() => run(() => inboxService.release(conversation.id))}
            className="w-full px-3 py-2 rounded-md text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 disabled:opacity-50"
          >Release</button>
        )}
        {!readOnly && ownedBySomeoneElse && (
          <button
            disabled={busy}
            onClick={() => run(() => inboxService.takeOver(conversation.id))}
            className="w-full px-3 py-2 rounded-md text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}
          >Take over from {conversation.assignedAgentName || 'agent'}</button>
        )}
      </div>
    </div>
  )
}
