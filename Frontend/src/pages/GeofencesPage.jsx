import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { geofenceService } from '../services/geofenceService'
import UserMenu from '../components/UserMenu'

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

function mapsUrl(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
}

export default function GeofencesPage() {
  const wabaId = useMemo(
    () => decodeJwt(localStorage.getItem('smartx_auth_token'))?.wabaId,
    []
  )

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [createBusy, setCreateBusy] = useState(false)
  const [createError, setCreateError] = useState('')

  const [form, setForm] = useState({
    name: '',
    agentPhone: '',
    centerLat: '',
    centerLng: '',
    radiusMeters: 500,
  })
  const [locating, setLocating] = useState(false)

  function load() {
    if (!wabaId) return
    setLoading(true)
    geofenceService.list(wabaId)
      .then((r) => setRows(Array.isArray(r.data) ? r.data : []))
      .catch((e) => setError(e.response?.data?.message ?? e.message))
      .finally(() => setLoading(false))
  }

  useEffect(load, [wabaId])

  function useMyLocation() {
    if (!navigator.geolocation) {
      setCreateError('Browser does not support geolocation')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          centerLat: pos.coords.latitude.toFixed(6),
          centerLng: pos.coords.longitude.toFixed(6),
        }))
        setLocating(false)
      },
      (err) => {
        setCreateError(`Geolocation failed: ${err.message}`)
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!wabaId) return
    setCreateBusy(true)
    setCreateError('')
    try {
      await geofenceService.create({
        wabaId,
        name: form.name,
        agentPhone: form.agentPhone || null,
        centerLat: parseFloat(form.centerLat),
        centerLng: parseFloat(form.centerLng),
        radiusMeters: parseInt(form.radiusMeters, 10),
      })
      setForm({ name: '', agentPhone: '', centerLat: '', centerLng: '', radiusMeters: 500 })
      setShowForm(false)
      load()
    } catch (err) {
      setCreateError(err.response?.data?.message ?? err.message ?? 'Failed to create')
    } finally {
      setCreateBusy(false)
    }
  }

  async function handleDelete(g) {
    if (!confirm(`Delete geofence "${g.name}"? Existing check-ins will keep their old status.`)) return
    try {
      await geofenceService.remove(g.id)
      load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Delete failed')
    }
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/flows" className="text-sm text-gray-500 hover:text-gray-700">← Flows</Link>
          <h1 className="text-base font-bold text-gray-900">Geofences</h1>
          {wabaId && <span className="text-xs text-gray-400 font-mono">WABA: {wabaId}</span>}
        </div>
        <UserMenu />
      </header>

      <main className="max-w-5xl mx-auto px-6 py-6">
        <div className="flex justify-between items-center mb-4">
          <p className="text-sm text-gray-600">
            Define allowed work zones as circles. Check-ins outside any matching zone are flagged <span className="font-semibold text-red-600">OUT_OF_ZONE</span>.
          </p>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="px-3 py-1.5 text-sm font-semibold text-white rounded-lg"
            style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
          >
            {showForm ? 'Cancel' : '+ New Geofence'}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="bg-white border border-gray-200 rounded-lg p-4 mb-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Mumbai Office"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Agent phone (optional)</label>
                <input
                  type="text"
                  value={form.agentPhone}
                  onChange={(e) => setForm({ ...form, agentPhone: e.target.value })}
                  placeholder="919885296195 — leave blank for all agents"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Latitude</label>
                <input
                  type="text"
                  value={form.centerLat}
                  onChange={(e) => setForm({ ...form, centerLat: e.target.value })}
                  placeholder="19.0760"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300 font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Longitude</label>
                <input
                  type="text"
                  value={form.centerLng}
                  onChange={(e) => setForm({ ...form, centerLng: e.target.value })}
                  placeholder="72.8777"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300 font-mono"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Radius (meters)</label>
                <input
                  type="number"
                  min="1"
                  value={form.radiusMeters}
                  onChange={(e) => setForm({ ...form, radiusMeters: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                  required
                />
              </div>
            </div>

            <button
              type="button"
              onClick={useMyLocation}
              disabled={locating}
              className="text-xs text-purple-600 hover:underline disabled:opacity-50"
            >
              {locating ? 'Getting location…' : '📍 Use my current location'}
            </button>

            {createError && <p className="text-xs text-red-600">{createError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowForm(false)} className="px-3 py-1.5 text-sm text-gray-600">Cancel</button>
              <button
                type="submit"
                disabled={createBusy}
                className="px-4 py-1.5 text-sm font-semibold text-white rounded-md disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
              >
                {createBusy ? 'Saving…' : 'Create geofence'}
              </button>
            </div>
          </form>
        )}

        {loading && <p className="text-sm text-gray-500">Loading…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!loading && !error && rows.length === 0 && (
          <p className="text-sm text-gray-400 italic">
            No geofences yet. Without any, check-ins are saved with status NO_RULE — no alerts.
          </p>
        )}

        {rows.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-left">Agent</th>
                  <th className="px-3 py-2 text-left">Center</th>
                  <th className="px-3 py-2 text-left">Radius</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((g) => (
                  <tr key={g.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-semibold text-gray-900">{g.name}</td>
                    <td className="px-3 py-2 text-gray-600 text-xs">
                      {g.agentPhone ? `+${g.agentPhone}` : <span className="italic text-gray-400">all agents</span>}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-gray-600">
                      <a href={mapsUrl(g.centerLat, g.centerLng)} target="_blank" rel="noopener noreferrer" className="text-purple-600 hover:underline">
                        {g.centerLat?.toFixed(5)}, {g.centerLng?.toFixed(5)}
                      </a>
                    </td>
                    <td className="px-3 py-2 text-gray-700 text-xs">{g.radiusMeters} m</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => handleDelete(g)}
                        className="text-red-600 hover:underline text-xs font-medium"
                      >
                        Delete
                      </button>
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
