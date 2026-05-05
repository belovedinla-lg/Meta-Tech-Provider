import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiKeyService } from '../services/apiKeyService'
import UserMenu from '../components/UserMenu'

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

function formatTime(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

export default function ApiKeysPage() {
  const wabaId = useMemo(
    () => decodeJwt(localStorage.getItem('smartx_auth_token'))?.wabaId,
    []
  )

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [issuing, setIssuing] = useState(false)
  const [name, setName] = useState('')
  const [issuedToken, setIssuedToken] = useState('')          // shown ONCE after issue
  const [issuedFor, setIssuedFor] = useState('')

  function load() {
    if (!wabaId) return
    setLoading(true)
    apiKeyService.list(wabaId)
      .then((r) => setRows(Array.isArray(r.data) ? r.data : []))
      .catch((e) => setError(e.response?.data?.message ?? e.message))
      .finally(() => setLoading(false))
  }
  useEffect(load, [wabaId])

  async function handleIssue(e) {
    e.preventDefault()
    if (!name.trim() || !wabaId) return
    setIssuing(true)
    setError(null)
    try {
      const r = await apiKeyService.issue(wabaId, name.trim())
      setIssuedToken(r.data?.token ?? '')
      setIssuedFor(name.trim())
      setName('')
      load()
    } catch (e) {
      setError(e.response?.data?.message ?? e.message)
    } finally {
      setIssuing(false)
    }
  }

  async function handleRevoke(k) {
    if (!confirm(`Revoke "${k.name}"? Any external system using this key will start failing immediately.`)) return
    try {
      await apiKeyService.revoke(k.id)
      load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Revoke failed')
    }
  }

  function copyToken() {
    navigator.clipboard.writeText(issuedToken)
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/flows" className="text-sm text-gray-500 hover:text-gray-700">← Flows</Link>
          <h1 className="text-base font-bold text-gray-900">API Keys</h1>
          {wabaId && <span className="text-xs text-gray-400 font-mono">WABA: {wabaId}</span>}
        </div>
        <UserMenu />
      </header>

      <main className="max-w-5xl mx-auto px-6 py-6">
        <p className="text-sm text-gray-600 mb-4">
          Long-lived bearer tokens for external systems (PrismOS, finance, SMMS, etc.) to send messages on this WABA's behalf via <code className="text-xs bg-gray-100 px-1 rounded">/api/v2/messages/*</code>.
          {' '}<Link to="/api-docs" className="text-purple-600 hover:underline font-medium">Read the full docs →</Link>
        </p>

        {/* Token-once disclosure box */}
        {issuedToken && (
          <div className="bg-amber-50 border border-amber-200 rounded-md p-3 mb-4">
            <p className="text-sm font-semibold text-amber-900 mb-1">
              New key for "{issuedFor}" — copy now, you won't see it again
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-white border border-amber-200 rounded px-2 py-1.5 text-xs font-mono break-all">
                {issuedToken}
              </code>
              <button
                onClick={copyToken}
                className="px-3 py-1.5 text-xs font-medium bg-amber-700 text-white rounded hover:bg-amber-800"
              >Copy</button>
              <button
                onClick={() => { setIssuedToken(''); setIssuedFor('') }}
                className="px-3 py-1.5 text-xs font-medium text-amber-700 hover:underline"
              >Done</button>
            </div>
            <p className="text-[10px] text-amber-700 mt-2">
              Pass it as <code className="bg-amber-100 px-1 rounded">Authorization: Bearer {'<token>'}</code> on every request.
            </p>
          </div>
        )}

        <form onSubmit={handleIssue} className="bg-white border border-gray-200 rounded-lg p-3 mb-4 flex items-end gap-2">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-gray-600 mb-1">Generate new key</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='e.g. "PrismOS production"'
              maxLength={120}
              required
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
            />
          </div>
          <button
            type="submit"
            disabled={issuing}
            className="px-4 py-2 text-sm font-semibold text-white rounded-md disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
          >
            {issuing ? 'Generating…' : 'Generate'}
          </button>
        </form>

        {loading && <p className="text-sm text-gray-500">Loading…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!loading && !error && rows.length === 0 && (
          <p className="text-sm text-gray-400 italic">No API keys yet.</p>
        )}

        {rows.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-left">Prefix</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-left">Last used</th>
                  <th className="px-3 py-2 text-left">Created</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((k) => (
                  <tr key={k.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-medium text-gray-900">{k.name}</td>
                    <td className="px-3 py-2 font-mono text-xs text-gray-600">{k.keyPrefix}…</td>
                    <td className="px-3 py-2">
                      {k.revokedAt ? (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] uppercase font-semibold bg-red-100 text-red-700">Revoked</span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] uppercase font-semibold bg-green-100 text-green-700">Active</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-gray-600">{formatTime(k.lastUsedAt)}</td>
                    <td className="px-3 py-2 text-gray-600">{formatTime(k.createdAt)}</td>
                    <td className="px-3 py-2 text-right">
                      {!k.revokedAt && (
                        <button
                          onClick={() => handleRevoke(k)}
                          className="text-red-600 hover:underline text-xs font-medium"
                        >Revoke</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <details className="mt-6 bg-white border border-gray-200 rounded-lg p-4">
          <summary className="text-sm font-semibold text-gray-700 cursor-pointer">How to use</summary>
          <div className="mt-3 space-y-3 text-xs">
            <div>
              <p className="font-semibold text-gray-700">Send a template (most common)</p>
              <pre className="bg-gray-50 border border-gray-200 rounded p-3 overflow-x-auto font-mono text-[11px]">{`curl -X POST https://webhooks.armfy.in/api/v2/messages/template \\
  -H "Authorization: Bearer wsk_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "wabaId": "${wabaId ?? '<your-waba-id>'}",
    "to": "919885296195",
    "templateName": "order_dispatched",
    "languageCode": "en_US",
    "variables": ["John", "12345", "Tomorrow"]
  }'`}</pre>
            </div>
            <div>
              <p className="font-semibold text-gray-700">Send a free-form text (within 24h window)</p>
              <pre className="bg-gray-50 border border-gray-200 rounded p-3 overflow-x-auto font-mono text-[11px]">{`curl -X POST https://webhooks.armfy.in/api/v2/messages/text \\
  -H "Authorization: Bearer wsk_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "wabaId": "${wabaId ?? '<your-waba-id>'}",
    "to": "919885296195",
    "text": "Quick update from PrismOS: invoice #12345 is ready."
  }'`}</pre>
            </div>
          </div>
        </details>
      </main>
    </div>
  )
}
