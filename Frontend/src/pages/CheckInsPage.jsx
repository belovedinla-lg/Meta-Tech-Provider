import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { checkInService } from '../services/checkInService'
import UserMenu from '../components/UserMenu'

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

function formatTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

function mapsUrl(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

const STATUS_STYLES = {
  OK:           { bg: 'bg-green-100',  text: 'text-green-800',  label: 'OK' },
  OUT_OF_ZONE:  { bg: 'bg-red-100',    text: 'text-red-800',    label: 'Out of zone' },
  NO_RULE:      { bg: 'bg-gray-100',   text: 'text-gray-600',   label: 'No rule' },
}

function StatusBadge({ status, distanceMeters }) {
  const s = STATUS_STYLES[status] ?? STATUS_STYLES.NO_RULE
  return (
    <div>
      <span className={`inline-block px-2 py-0.5 rounded text-[10px] uppercase font-semibold ${s.bg} ${s.text}`}>
        {s.label}
      </span>
      {distanceMeters != null && status !== 'NO_RULE' && (
        <div className="text-[10px] text-gray-500 mt-0.5">{distanceMeters} m</div>
      )}
    </div>
  )
}

export default function CheckInsPage() {
  const wabaId = useMemo(
    () => decodeJwt(localStorage.getItem('smartx_auth_token'))?.wabaId,
    []
  )
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    if (!wabaId) {
      setLoading(false)
      setError('No wabaId in your auth token. Try logging out and back in.')
      return
    }
    let cancelled = false
    setLoading(true)
    checkInService.recent(wabaId)
      .then((res) => { if (!cancelled) setRows(Array.isArray(res.data) ? res.data : []) })
      .catch((e) => { if (!cancelled) setError(e.response?.data?.error ?? e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [wabaId])

  const filtered = rows.filter((r) =>
    !filter ||
    r.agentPhone?.includes(filter) ||
    r.address?.toLowerCase().includes(filter.toLowerCase()) ||
    r.locationName?.toLowerCase().includes(filter.toLowerCase())
  )

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/flows" className="text-sm text-gray-500 hover:text-gray-700">← Flows</Link>
          <h1 className="text-base font-bold text-gray-900">Agent Check-ins</h1>
          <span className="text-xs text-gray-500">({filtered.length} of {rows.length})</span>
          {wabaId && <span className="text-xs text-gray-400 font-mono">WABA: {wabaId}</span>}
        </div>
        <UserMenu />
      </header>

      <main className="max-w-5xl mx-auto px-6 py-6">
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter by phone, address, or location name…"
          className="w-full mb-4 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-300"
        />

        {loading && <p className="text-sm text-gray-500">Loading…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!loading && !error && filtered.length === 0 && (
          <p className="text-sm text-gray-400 italic">
            No check-ins yet. Activate the "Template: Agent Check-in" flow and text "checkin" to your business number to log one.
          </p>
        )}

        {filtered.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2 text-left">When</th>
                  <th className="px-3 py-2 text-left">Agent</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-left">Coordinates</th>
                  <th className="px-3 py-2 text-left">Address / Place</th>
                  <th className="px-3 py-2 text-right">Map</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{formatTime(r.createdAt)}</td>
                    <td className="px-3 py-2 text-gray-700">+{r.agentPhone}</td>
                    <td className="px-3 py-2"><StatusBadge status={r.status} distanceMeters={r.distanceMeters} /></td>
                    <td className="px-3 py-2 font-mono text-xs text-gray-600">
                      {r.latitude?.toFixed(5)}, {r.longitude?.toFixed(5)}
                    </td>
                    <td className="px-3 py-2 text-gray-700">
                      {r.locationName && <span className="font-medium">{r.locationName}</span>}
                      {r.locationName && r.address ? ' — ' : ''}
                      {r.address || (!r.locationName && '—')}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <a
                        href={mapsUrl(r.latitude, r.longitude)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-purple-600 hover:underline text-xs font-medium"
                      >
                        View →
                      </a>
                    </td>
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
