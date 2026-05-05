import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminService } from '../services/adminService'
import UserMenu from '../components/UserMenu'

function formatTime(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  })
}

function durationOf(start, end) {
  if (!start) return '—'
  const startMs = new Date(start).getTime()
  const endMs = end ? new Date(end).getTime() : Date.now()
  const sec = Math.max(0, Math.round((endMs - startMs) / 1000))
  if (sec < 60) return `${sec}s`
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`
}

function StatusBadge({ row }) {
  if (row.endedAt) {
    return (
      <span className={`inline-block px-2 py-0.5 rounded text-[10px] uppercase font-semibold ${row.endReason === 'EXPIRED' ? 'bg-gray-200 text-gray-700' : 'bg-green-100 text-green-800'}`}>
        {row.endReason ?? 'Ended'}
      </span>
    )
  }
  // Open: distinguish "still active in JWT" vs "left dangling" using the 1h JWT lifetime.
  const ageMs = Date.now() - new Date(row.startedAt).getTime()
  const expired = ageMs > 60 * 60 * 1000
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-[10px] uppercase font-semibold ${expired ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>
      {expired ? 'Expired (no stop)' : 'Active'}
    </span>
  )
}

export default function ImpersonationLogPage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    setLoading(true)
    adminService.listImpersonations()
      .then((r) => setRows(Array.isArray(r.data) ? r.data : []))
      .catch((e) => setError(e.response?.data?.message ?? e.message))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/admin/customers" className="text-sm text-gray-500 hover:text-gray-700">← Customers</Link>
          <h1 className="text-base font-bold text-gray-900">Impersonation Audit Log</h1>
        </div>
        <UserMenu />
      </header>

      <main className="max-w-6xl mx-auto px-6 py-6">
        <p className="text-sm text-gray-600 mb-4">
          Every admin impersonation is recorded here. Rows are <strong>immutable</strong> — even direct database deletes are blocked by a Postgres trigger.
        </p>

        {loading && <p className="text-sm text-gray-500">Loading…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!loading && !error && rows.length === 0 && (
          <p className="text-sm text-gray-400 italic">No impersonations recorded yet.</p>
        )}

        {rows.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2 text-left">Started</th>
                  <th className="px-3 py-2 text-left">Admin</th>
                  <th className="px-3 py-2 text-left">Target</th>
                  <th className="px-3 py-2 text-left">WABA</th>
                  <th className="px-3 py-2 text-left">Duration</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-left">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{formatTime(r.startedAt)}</td>
                    <td className="px-3 py-2 text-gray-700">{r.adminEmail}</td>
                    <td className="px-3 py-2 text-gray-700">{r.targetBusinessName || <span className="italic text-gray-400">Unknown</span>}</td>
                    <td className="px-3 py-2 font-mono text-xs text-gray-600">{r.targetWabaId}</td>
                    <td className="px-3 py-2 text-gray-700">{durationOf(r.startedAt, r.endedAt)}</td>
                    <td className="px-3 py-2"><StatusBadge row={r} /></td>
                    <td className="px-3 py-2 font-mono text-[10px] text-gray-500">{r.ipAddress ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  )
}
