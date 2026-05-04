import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminService } from '../services/adminService'
import UserMenu from '../components/UserMenu'

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [savedMsg, setSavedMsg] = useState('')
  const [settings, setSettings] = useState(null)

  // Form state — separate from `settings` so password fields can be left blank ("don't change")
  const [form, setForm] = useState({
    transport: 'NONE',
    smtpHost: '',
    smtpPort: 587,
    smtpUsername: '',
    smtpPassword: '',
    smtpStartTls: true,
    sendgridApiKey: '',
    fromAddress: '',
    fromName: '',
  })

  useEffect(() => {
    adminService.getEmailSettings()
      .then((r) => {
        const s = r.data
        setSettings(s)
        setForm({
          transport: s.transport ?? 'NONE',
          smtpHost: s.smtpHost ?? '',
          smtpPort: s.smtpPort ?? 587,
          smtpUsername: s.smtpUsername ?? '',
          smtpPassword: '',                 // never round-tripped
          smtpStartTls: Boolean(s.smtpStartTls),
          sendgridApiKey: '',               // never round-tripped
          fromAddress: s.fromAddress ?? '',
          fromName: s.fromName ?? '',
        })
      })
      .catch((e) => setError(e.response?.data?.message ?? e.message))
      .finally(() => setLoading(false))
  }, [])

  async function handleSave(e) {
    e.preventDefault()
    setError(null)
    setSavedMsg('')
    try {
      const res = await adminService.updateEmailSettings(form)
      setSettings(res.data)
      setForm((f) => ({ ...f, smtpPassword: '', sendgridApiKey: '' }))
      setSavedMsg('Saved')
      setTimeout(() => setSavedMsg(''), 3000)
    } catch (e) {
      setError(e.response?.data?.message ?? e.message)
    }
  }

  async function handleTest() {
    const to = prompt('Send a test email to which address?')
    if (!to) return
    try {
      const res = await adminService.sendTestEmail(to.trim())
      const { ok, statusCode, message } = res.data ?? {}
      if (ok) alert(`✓ Sent (${message}). Check inbox at ${to}.`)
      else if (statusCode === -2) alert('No transport configured. Save SMTP or SendGrid settings first.')
      else alert(`✗ Send failed (status ${statusCode}): ${message}`)
    } catch (e) {
      alert(`Request failed: ${e.response?.data?.message ?? e.message}`)
    }
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/admin/customers" className="text-sm text-gray-500 hover:text-gray-700">← Customers</Link>
          <h1 className="text-base font-bold text-gray-900">Settings</h1>
        </div>
        <UserMenu />
      </header>

      <main className="max-w-3xl mx-auto px-6 py-6">
        {loading && <p className="text-sm text-gray-500">Loading…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}

        {!loading && (
          <form onSubmit={handleSave} className="bg-white border border-gray-200 rounded-lg p-5 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Email transport</h2>
              <p className="text-xs text-gray-500 mt-1">
                Used for invitations, password resets, and any future notification emails.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-2">Transport</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { v: 'NONE',    label: 'Disabled', desc: 'Log only' },
                  { v: 'SMTP',    label: 'SMTP',     desc: 'Gmail / Workspace' },
                  { v: 'SENDGRID', label: 'SendGrid', desc: 'API-based' },
                ].map((opt) => (
                  <button
                    key={opt.v} type="button"
                    onClick={() => setForm({ ...form, transport: opt.v })}
                    className={`px-3 py-2 text-sm rounded-md border text-left ${form.transport === opt.v
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                  >
                    <div className="font-semibold">{opt.label}</div>
                    <div className={`text-[11px] ${form.transport === opt.v ? 'text-purple-100' : 'text-gray-500'}`}>{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {form.transport === 'SMTP' && (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Host</label>
                    <input
                      type="text" required
                      value={form.smtpHost}
                      onChange={(e) => setForm({ ...form, smtpHost: e.target.value })}
                      placeholder="smtp.gmail.com"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Port</label>
                    <input
                      type="number" min="1" required
                      value={form.smtpPort}
                      onChange={(e) => setForm({ ...form, smtpPort: parseInt(e.target.value, 10) || 587 })}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Username</label>
                  <input
                    type="text" required
                    value={form.smtpUsername}
                    onChange={(e) => setForm({ ...form, smtpUsername: e.target.value })}
                    placeholder="you@gmail.com"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">App password</label>
                  <input
                    type="password"
                    value={form.smtpPassword}
                    onChange={(e) => setForm({ ...form, smtpPassword: e.target.value })}
                    placeholder={settings?.smtpPasswordSet ? '•••••••••• (leave blank to keep existing)' : '16-char Gmail app password'}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">
                    Generate at Account → Security → App passwords (requires 2-Step Verification).
                  </p>
                </div>

                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.smtpStartTls}
                    onChange={(e) => setForm({ ...form, smtpStartTls: e.target.checked })}
                  />
                  Use STARTTLS (required for port 587; auto-disabled for 465 SSL)
                </label>
              </div>
            )}

            {form.transport === 'SENDGRID' && (
              <div className="pt-2">
                <label className="block text-xs font-semibold text-gray-600 mb-1">SendGrid API key</label>
                <input
                  type="password"
                  value={form.sendgridApiKey}
                  onChange={(e) => setForm({ ...form, sendgridApiKey: e.target.value })}
                  placeholder={settings?.sendgridApiKeySet ? '•••••••••• (leave blank to keep existing)' : 'SG.xxxxxxxx...'}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300 font-mono"
                />
                <p className="text-[10px] text-gray-400 mt-1">
                  Create at SendGrid → Settings → API Keys with Mail Send permission only.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 border-t border-gray-200 pt-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">From address</label>
                <input
                  type="email"
                  value={form.fromAddress}
                  onChange={(e) => setForm({ ...form, fromAddress: e.target.value })}
                  placeholder="noreply@yourdomain.com"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                />
                <p className="text-[10px] text-gray-400 mt-1">For Gmail, must match your username.</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">From name</label>
                <input
                  type="text"
                  value={form.fromName}
                  onChange={(e) => setForm({ ...form, fromName: e.target.value })}
                  placeholder="SmartX"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                />
              </div>
            </div>

            {savedMsg && (
              <div className="bg-green-50 border border-green-200 rounded-md px-3 py-2 text-sm text-green-700">
                {savedMsg}
              </div>
            )}

            <div className="flex justify-between items-center pt-2">
              <button
                type="button" onClick={handleTest}
                className="px-3 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md"
              >
                Send test email
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white rounded-md"
                style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
              >
                Save
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  )
}
