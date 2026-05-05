import { useEffect, useMemo, useState } from 'react'
import { templateService } from '../../services/templateService'
import { inboxService } from '../../services/inboxService'

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

/** Pulls {{1}}, {{2}}, … from a template body and returns sorted unique indices. */
function extractVariableIndices(body) {
  if (!body) return []
  const matches = body.matchAll(/\{\{(\d+)\}\}/g)
  const set = new Set()
  for (const m of matches) set.add(Number(m[1]))
  return Array.from(set).sort((a, b) => a - b)
}

export default function TemplatePicker({ conversation, onClose, onSent }) {
  const wabaId = useMemo(
    () => decodeJwt(localStorage.getItem('smartx_auth_token'))?.wabaId,
    []
  )

  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [selectedId, setSelectedId] = useState(null)
  const [vars, setVars] = useState({}) // { "1": "John", "2": "12345" }
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')

  useEffect(() => {
    if (!wabaId) return
    setLoading(true)
    templateService.list(wabaId)
      .then((res) => setTemplates(Array.isArray(res.data) ? res.data : []))
      .catch((e) => setError(e.response?.data?.error ?? e.message))
      .finally(() => setLoading(false))
  }, [wabaId])

  const approved = templates.filter((t) => t.metaStatus === 'APPROVED')
  const selected = approved.find((t) => t.id === selectedId)
  const indices = useMemo(() => extractVariableIndices(selected?.bodyText), [selected])

  // Live preview with variable substitutions.
  const preview = useMemo(() => {
    if (!selected) return ''
    let body = selected.bodyText
    for (const i of indices) {
      const v = vars[String(i)]
      if (v) body = body.replaceAll(`{{${i}}}`, v)
    }
    return body
  }, [selected, vars, indices])

  async function handleSend() {
    if (!selected) return
    setSendError('')
    setSending(true)
    try {
      const orderedVars = indices.map((i) => vars[String(i)] ?? '')
      await inboxService.sendTemplate(
        conversation.id,
        selected.name,
        selected.languageCode,
        orderedVars
      )
      onSent?.()
      onClose?.()
    } catch (err) {
      setSendError(err.response?.data?.message ?? err.message ?? 'Send failed')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Send a template message</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-xl leading-none" aria-label="Close">×</button>
        </div>

        <div className="flex-1 overflow-hidden flex">
          {/* Left: list of approved templates */}
          <div className="w-1/2 border-r border-gray-200 overflow-y-auto">
            {loading && <p className="p-4 text-sm text-gray-500">Loading…</p>}
            {error && <p className="p-4 text-sm text-red-600">{error}</p>}
            {!loading && !error && approved.length === 0 && (
              <p className="p-4 text-sm text-gray-400 italic">
                No APPROVED templates yet. Create one and wait for Meta approval, then come back.
              </p>
            )}
            {approved.map((t) => (
              <button
                key={t.id}
                onClick={() => { setSelectedId(t.id); setVars({}); setSendError('') }}
                className={`w-full text-left px-4 py-3 border-b border-gray-100 hover:bg-gray-50 ${
                  selectedId === t.id ? 'bg-purple-50' : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-mono font-semibold text-gray-900">{t.name}</span>
                  <span className="text-[10px] text-gray-500">{t.languageCode}</span>
                </div>
                <p className="text-xs text-gray-600 mt-0.5 truncate">{t.bodyText}</p>
                <p className="text-[10px] text-gray-400 mt-0.5">{t.category}</p>
              </button>
            ))}
          </div>

          {/* Right: variable inputs + preview */}
          <div className="w-1/2 overflow-y-auto p-4">
            {!selected && (
              <p className="text-sm text-gray-400 italic">Pick a template on the left.</p>
            )}
            {selected && (
              <>
                <p className="text-xs uppercase font-semibold text-gray-500 mb-2">Variables</p>
                {indices.length === 0 ? (
                  <p className="text-xs text-gray-500 italic mb-3">No variables in this template.</p>
                ) : (
                  <div className="space-y-2 mb-4">
                    {indices.map((i) => (
                      <div key={i}>
                        <label className="block text-[11px] font-mono text-gray-500 mb-0.5">{`{{${i}}}`}</label>
                        <input
                          type="text"
                          value={vars[String(i)] ?? ''}
                          onChange={(e) => setVars({ ...vars, [String(i)]: e.target.value })}
                          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                          placeholder={`value for {{${i}}}`}
                        />
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-xs uppercase font-semibold text-gray-500 mb-1">Preview</p>
                <div className="bg-gray-50 border border-gray-200 rounded-md p-3 text-sm whitespace-pre-wrap text-gray-800 mb-4">
                  {preview}
                </div>

                {sendError && (
                  <p className="text-xs text-red-600 mb-2">{sendError}</p>
                )}

                <button
                  onClick={handleSend}
                  disabled={sending}
                  className="w-full px-4 py-2 rounded-md text-sm font-semibold text-white disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
                >
                  {sending ? 'Sending…' : `Send "${selected.name}"`}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
