import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { adminService } from '../services/adminService'
import UserMenu from '../components/UserMenu'

function InviteOwnerModal({ wabaId, businessName, prefillEmail, onClose, onInvited }) {
  const [email, setEmail] = useState(prefillEmail ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [inviteLink, setInviteLink] = useState('')
  const [emailSent, setEmailSent] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await adminService.inviteOwner(wabaId, email)
      setInviteLink(res.data.inviteLink)
      setEmailSent(Boolean(res.data.emailSent))
      onInvited?.()
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data || 'Failed to send invite')
    } finally {
      setLoading(false)
    }
  }

  function copyLink() {
    navigator.clipboard.writeText(inviteLink)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Invite owner</h2>
        <p className="text-sm text-gray-500 mb-4">{businessName ?? wabaId}</p>

        {!inviteLink ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input
                type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus
                placeholder="owner@business.com"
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
            <div className={`border rounded-md px-3 py-2 text-sm ${emailSent ? 'bg-green-50 border-green-200 text-green-700' : 'bg-yellow-50 border-yellow-200 text-yellow-800'}`}>
              {emailSent
                ? `Invitation sent to ${email}.`
                : 'Invitation created. SendGrid not configured — share this link manually:'}
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-md px-3 py-2 text-xs text-gray-700 font-mono break-all">
              {inviteLink}
            </div>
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
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

function StatusBadge({ status }) {
  const styles = {
    ACTIVE: 'bg-green-100 text-green-700',
    PENDING: 'bg-yellow-100 text-yellow-700',
    SUSPENDED: 'bg-red-100 text-red-700',
  }
  return (
    <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded ${styles[status] ?? 'bg-gray-100 text-gray-700'}`}>
      {status}
    </span>
  )
}

export default function AdminCustomers() {
  const navigate = useNavigate()
  const [customers, setCustomers] = useState([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [inviteFor, setInviteFor] = useState(null)
  const [resubBusy, setResubBusy] = useState(null) // wabaId being resubscribed
  const [resubMsg, setResubMsg] = useState('')

  useEffect(() => {
    const token = localStorage.getItem('smartx_auth_token')
    const claims = decodeJwt(token)
    const isAdmin = claims?.roles?.includes('ADMIN')
    if (!isAdmin) {
      navigate('/flows', { replace: true })
    }
  }, [navigate])

  async function handleResubscribe(c) {
    if (!confirm(`Re-subscribe Meta webhook for ${c.businessName || c.wabaId}? Pushes the current set of subscribed_fields (including new ones).`)) return
    setResubBusy(c.wabaId)
    setResubMsg('')
    try {
      await adminService.resubscribeWebhook(c.wabaId)
      setResubMsg(`Re-subscribed ${c.wabaId}`)
      setTimeout(() => setResubMsg(''), 4000)
    } catch (e) {
      setResubMsg(`Failed: ${e.response?.data?.message ?? e.message}`)
    } finally {
      setResubBusy(null)
    }
  }

  async function handleRefreshName(c) {
    setResubBusy(c.wabaId)
    setResubMsg('')
    try {
      const res = await adminService.refreshBusinessName(c.wabaId)
      const newName = res.data?.businessName
      setResubMsg(newName ? `Updated business name to "${newName}"` : 'Meta returned no name to use')
      setTimeout(() => setResubMsg(''), 4000)
      // refresh the list so the row shows the new name
      adminService.listCustomers(page, 20).then((r) => setCustomers(r.data.content ?? []))
    } catch (e) {
      setResubMsg(`Failed: ${e.response?.data?.message ?? e.message}`)
    } finally {
      setResubBusy(null)
    }
  }

  useEffect(() => {
    setLoading(true)
    setError(null)
    adminService.listCustomers(page, 20)
      .then((res) => {
        setCustomers(res.data.content ?? [])
        setTotalPages(res.data.totalPages ?? 0)
      })
      .catch((err) => {
        setError(err.response?.data?.message ?? 'Failed to load customers')
      })
      .finally(() => setLoading(false))
  }, [page])

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
            <p className="text-sm text-gray-500 mt-1">All WABAs onboarded through this platform</p>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/flows" className="text-sm text-purple-600 hover:text-purple-700 font-medium">
              ← Back to flows
            </Link>
            <UserMenu />
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 mb-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {resubMsg && (
          <div className={`rounded-md px-4 py-2 mb-4 text-sm ${
            resubMsg.startsWith('Failed') ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-green-50 border border-green-200 text-green-700'
          }`}>
            {resubMsg}
          </div>
        )}

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Business Name</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">WABA ID</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Phone Number ID</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Status</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Workflows</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">Onboarded</th>
                <th className="text-right px-4 py-3 font-semibold text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-500">Loading…</td></tr>
              )}
              {!loading && customers.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-500">No customers yet.</td></tr>
              )}
              {!loading && customers.map((c) => (
                <tr key={c.wabaId} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-900">{c.businessName || <span className="text-gray-400 italic">Unknown</span>}</td>
                  <td className="px-4 py-3 text-gray-600 font-mono text-xs">{c.wabaId}</td>
                  <td className="px-4 py-3 text-gray-600 font-mono text-xs">{c.phoneNumberId ?? '—'}</td>
                  <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                  <td className="px-4 py-3 text-gray-700">{c.workflowCount}</td>
                  <td className="px-4 py-3 text-gray-600">{formatDate(c.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-3">
                      <button
                        onClick={() => handleRefreshName(c)}
                        disabled={resubBusy === c.wabaId}
                        className="text-xs font-medium text-gray-600 hover:text-gray-900 disabled:opacity-50"
                        title="Pull the latest business display name from Meta"
                      >
                        Refresh name
                      </button>
                      <button
                        onClick={() => handleResubscribe(c)}
                        disabled={resubBusy === c.wabaId}
                        className="text-xs font-medium text-gray-600 hover:text-gray-900 disabled:opacity-50"
                        title="Re-subscribe Meta webhook to pick up new subscribed_fields"
                      >
                        {resubBusy === c.wabaId ? 'Re-subscribing…' : 'Re-subscribe webhook'}
                      </button>
                      <button
                        onClick={() => setInviteFor(c)}
                        className="text-xs font-medium text-purple-600 hover:text-purple-700"
                      >
                        Invite owner
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 text-sm">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-3 py-1 rounded border border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100"
            >
              Previous
            </button>
            <span className="text-gray-500">Page {page + 1} of {totalPages}</span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page >= totalPages - 1}
              className="px-3 py-1 rounded border border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-100"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {inviteFor && (
        <InviteOwnerModal
          wabaId={inviteFor.wabaId}
          businessName={inviteFor.businessName}
          prefillEmail={inviteFor.fbEmail}
          onClose={() => setInviteFor(null)}
        />
      )}
    </div>
  )
}
