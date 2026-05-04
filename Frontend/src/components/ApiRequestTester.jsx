import { useState } from 'react'
import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

const api = axios.create({ baseURL: BASE_URL, timeout: 20000 })
api.interceptors.request.use((c) => {
  const t = localStorage.getItem('smartx_auth_token')
  if (t) c.headers.Authorization = `Bearer ${t}`
  return c
})

/**
 * Walk a parsed response and emit the dot-paths the flow author can
 * interpolate. Capped to keep the suggestion list scannable.
 */
function suggestPaths(value, prefix, acc = [], cap = 14) {
  if (acc.length >= cap) return acc
  if (value === null || typeof value !== 'object') {
    if (prefix !== 'response') acc.push(prefix)
    return acc
  }
  if (Array.isArray(value)) {
    if (value.length > 0) suggestPaths(value[0], `${prefix}.0`, acc, cap)
    return acc
  }
  for (const k of Object.keys(value)) {
    if (acc.length >= cap) break
    suggestPaths(value[k], `${prefix}.${k}`, acc, cap)
  }
  return acc
}

export default function ApiRequestTester({ config, responseVar }) {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  async function runTest() {
    setError('')
    setLoading(true)
    setResult(null)
    try {
      const res = await api.post('/api/v1/flow-test/api-request', {
        method: config.method || 'GET',
        url: config.url,
        headers: config.headers,
        body: config.body,
      })
      setResult(res.data)
    } catch (err) {
      setError(err.response?.data?.message ?? err.message ?? 'Test failed')
    } finally {
      setLoading(false)
    }
  }

  const varName = (responseVar || 'response').trim() || 'response'
  const paths = result?.response && typeof result.response === 'object'
    ? suggestPaths(result.response, varName)
    : []

  return (
    <div className="mt-4 rounded-xl px-3 py-3" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#94a3b8' }}>Test request</span>
        <button
          type="button"
          onClick={runTest}
          disabled={loading || !config.url}
          className="px-3 py-1 rounded-md text-xs font-semibold text-white disabled:opacity-50"
          style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
        >
          {loading ? 'Calling…' : 'Run'}
        </button>
      </div>

      {error && (
        <div className="text-xs px-2 py-1.5 rounded mb-2" style={{ background: 'rgba(239,68,68,0.12)', color: '#fca5a5' }}>
          {typeof error === 'string' ? error : JSON.stringify(error)}
        </div>
      )}

      {result && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs">
            <span
              className="px-1.5 py-0.5 rounded font-semibold"
              style={{
                background: result.statusCode >= 200 && result.statusCode < 300
                  ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)',
                color: result.statusCode >= 200 && result.statusCode < 300 ? '#86efac' : '#fca5a5',
              }}
            >
              {result.statusCode === -1 ? 'ERROR' : result.statusCode}
            </span>
            <span style={{ color: '#64748b' }}>{result.durationMs}ms</span>
            {result.error && <span style={{ color: '#fca5a5' }} className="truncate">{result.error}</span>}
          </div>

          <pre
            className="text-[11px] leading-relaxed p-2 rounded overflow-auto max-h-48"
            style={{ background: 'rgba(0,0,0,0.3)', color: '#cbd5e1' }}
          >{JSON.stringify(result.response, null, 2)}</pre>

          {paths.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide mb-1" style={{ color: '#94a3b8' }}>Click to copy</p>
              <div className="flex flex-wrap gap-1.5">
                {paths.map((p) => {
                  const tpl = `{{${p}}}`
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => navigator.clipboard.writeText(tpl)}
                      title="Copy to clipboard"
                      className="text-[11px] font-mono px-1.5 py-0.5 rounded hover:opacity-80"
                      style={{ background: 'rgba(124,58,237,0.15)', color: '#c4b5fd', border: '1px solid rgba(124,58,237,0.3)' }}
                    >
                      {tpl}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
