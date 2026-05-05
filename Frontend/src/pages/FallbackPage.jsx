import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import UserMenu from '../components/UserMenu'
import { fallbackService } from '../services/fallbackService'

const MAX_LEN = 1024

function FallbackPage() {
  const navigate = useNavigate()
  const [enabled, setEnabled] = useState(false)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [savedNote, setSavedNote] = useState('')

  useEffect(() => {
    fallbackService.get()
      .then((res) => {
        setEnabled(!!res.data?.enabled)
        setMessage(res.data?.message ?? '')
      })
      .catch((err) => setError(err.response?.data?.message ?? 'Failed to load fallback settings'))
      .finally(() => setLoading(false))
  }, [])

  const onSave = async () => {
    if (enabled && !message.trim()) {
      setError('Add a fallback message, or turn the toggle off.')
      return
    }
    setSaving(true)
    setError('')
    setSavedNote('')
    try {
      await fallbackService.update({ enabled, message: message.trim() })
      setSavedNote('Saved')
      setTimeout(() => setSavedNote(''), 2500)
    } catch (err) {
      setError(err.response?.data?.message ?? 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50">
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/flows')} className="text-sm font-medium text-gray-500 hover:text-gray-900">← Flows</button>
            <span className="text-base font-bold text-gray-900">Fallback message</span>
          </div>
          <UserMenu />
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-6 py-8">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="text-lg font-semibold text-gray-900">When the bot doesn't know what to say</h2>
          <p className="text-sm text-gray-500 mt-1">
            If an inbound message doesn't match any active flow trigger and the bot is still
            handling the conversation, send this message instead of going silent. Once a flow
            does start (or a human takes over), the fallback stops firing.
          </p>

          {loading ? (
            <div className="py-12 text-sm text-gray-500">Loading…</div>
          ) : (
            <>
              <div className="mt-6 flex items-start gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => setEnabled((v) => !v)}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 rounded-full transition-colors mt-0.5 ${enabled ? 'bg-purple-600' : 'bg-gray-300'}`}
                >
                  <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-5' : 'translate-x-0.5'} mt-0.5`} />
                </button>
                <div>
                  <div className="text-sm font-medium text-gray-900">Fallback enabled</div>
                  <div className="text-xs text-gray-500">Off means we stay silent on unmatched inbound messages.</div>
                </div>
              </div>

              <div className="mt-6">
                <label className="block text-sm font-medium text-gray-700 mb-1">Fallback message</label>
                <textarea
                  value={message}
                  maxLength={MAX_LEN}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Sorry, I didn't understand that. Try sending 'menu' to see what I can help with."
                  rows={5}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100"
                />
                <div className="mt-1 flex justify-between text-xs text-gray-400">
                  <span>Plain text only — no buttons or templates here.</span>
                  <span>{message.length} / {MAX_LEN}</span>
                </div>
              </div>

              {error && (
                <div className="mt-4 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
              )}

              <div className="mt-6 flex items-center gap-3">
                <button
                  onClick={onSave}
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-sm font-semibold text-white shadow-sm disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
                {savedNote && <span className="text-sm font-medium text-green-600">{savedNote}</span>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default FallbackPage
