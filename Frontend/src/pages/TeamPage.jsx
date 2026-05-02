import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { agentService } from '../services/agentService'
import UserMenu from '../components/UserMenu'

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return null
  }
}

function formatDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function RoleBadge({ role }) {
  const styles = role === 'WABA_OWNER'
    ? 'bg-purple-100 text-purple-700'
    : 'bg-blue-100 text-blue-700'
  const label = role === 'WABA_OWNER' ? 'Owner' : 'Agent'
  return <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded ${styles}`}>{label}</span>
}

function StatusBadge({ active, accepted }) {
  if (!active) return <span className="text-xs font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-500">Revoked</span>
  if (!accepted) return <span className="text-xs font-semibold px-2 py-0.5 rounded bg-yellow-100 text-yellow-700">Pending invite</span>
  return <span className="text-xs font-semibold px-2 py-0.5 rounded bg-green-100 text-green-700">Active</span>
}

function InviteAgentModal({ onClose, onInvited }) {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await agentService.invite(email)
      setResult(res.data)
      onInvited?.()
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data || 'Failed to send invite')
    } finally {
      setLoading(false)
    }
  }

  function copyLink() {
    if (result?.inviteLink) navigator.clipboard.writeText(result.inviteLink)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Invite agent</h2>

        {!result ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Agent's email</label>
              <input
                type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus
                placeholder="agent@yourcompany.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            {error && <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-sm text-red-700">{typeof error === 'string' ? error : JSON.stringify(error)}</div>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md">Cancel</button>
              <button type="submit" disabled={loading} className="px-4 py-2 text-sm text-white rounded-md disabled:opacity-60" style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}>
                {loading ? 'Sending…' : 'Send invite'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <div className={`border rounded-md px-3 py-2 text-sm ${result.emailSent ? 'bg-green-50 border-green-200 text-green-700' : 'bg-yellow-50 border-yellow-200 text-yellow-800'}`}>
              {result.emailSent ? `Invitation sent to ${result.email}.` : 'Invitation created. Email not configured — share this link manually:'}
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-md px-3 py-2 text-xs text-gray-700 font-mono break-all">{result.inviteLink}</div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={copyLink} className="px-4 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md">Copy link</button>
              <button onClick={onClose} className="px-4 py-2 text-sm text-white rounded-md" style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}>Done</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function TeamPage() {
  const [agents, setAgents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showInvite, setShowInvite] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)

  const token = localStorage.getItem('smartx_auth_token')
  const claims = decodeJwt(token)
  const myEmail = claims?.sub
  const myRole = claims?.roles?.[0]
  const isOwner = myRole === 'WABA_OWNER' || myRole === 'ADMIN'

  useEffect(() => {
    setLoading(true)
    agentService.list()
      .then((res) => setAgents(res.data ?? []))
      .catch((err) => setError(err.response?.data?.message ?? 'Failed to load team'))
      .finally(() => setLoading(false))
  }, [refreshTick])

  async function handleRevoke(user) {
    if (!confirm(`Revoke access for ${user.email}? They won't be able to sign in.`)) return
    try {
      await agentService.revoke(user.id)
      setRefreshTick((t) => t + 1)
    } catch (err) {
      alert(err.response?.data?.message ?? 'Failed to revoke access')
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Team</h1>
            <p className="text-sm text-gray-500 mt-1">People with access to this WABA</p>
          </div>
          <div className="flex items-center gap-3">
            <Link to="/flows" className="text-sm text-purple-600 hover:text-purple-700 font-medium">← Back to flows</Link>
            {isOwner && (
              <button
                onClick={() => setShowInvite(true)}
                className="px-4 py-2 text-sm font-semibold text-white rounded-md"
                style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
              >
                Invite agent
              </button>
            )}
            <UserMenu />
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 mb-4 text-sm text-red-700">{error}</div>
        )}

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Name</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Email</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Role</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Status</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Joined</th>
                {isOwner && <th className="text-right px-4 py-3 font-semibold text-gray-700">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={isOwner ? 6 : 5} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
              )}
              {!loading && agents.length === 0 && (
                <tr><td colSpan={isOwner ? 6 : 5} className="px-4 py-8 text-center text-gray-500">No team members yet.</td></tr>
              )}
              {!loading && agents.map((u) => (
                <tr key={u.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-900">{u.displayName || <span className="text-gray-400 italic">—</span>}</td>
                  <td className="px-4 py-3 text-gray-700">{u.email}{u.email === myEmail && <span className="ml-1 text-xs text-gray-400">(you)</span>}</td>
                  <td className="px-4 py-3"><RoleBadge role={u.role} /></td>
                  <td className="px-4 py-3"><StatusBadge active={u.active} accepted={u.acceptedInvitation} /></td>
                  <td className="px-4 py-3 text-gray-600">{formatDate(u.createdAt)}</td>
                  {isOwner && (
                    <td className="px-4 py-3 text-right">
                      {u.email !== myEmail && u.active && u.role === 'WABA_AGENT' && (
                        <button
                          onClick={() => handleRevoke(u)}
                          className="text-xs font-medium text-red-600 hover:text-red-700"
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showInvite && (
        <InviteAgentModal
          onClose={() => setShowInvite(false)}
          onInvited={() => setRefreshTick((t) => t + 1)}
        />
      )}
    </div>
  )
}
