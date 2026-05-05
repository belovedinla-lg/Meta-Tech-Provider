import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { authService } from '../services/authService'

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return null
  }
}

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') ?? ''

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      const res = await authService.resetPassword(token, password)
      const jwt = res.data?.token
      if (!jwt) throw new Error('No token returned')
      localStorage.setItem('smartx_auth_token', jwt)
      const claims = decodeJwt(jwt)
      const wabaId = claims?.wabaId || ''
      const role = claims?.roles?.[0] || ''
      if (wabaId) localStorage.setItem('wabaId', wabaId)
      localStorage.setItem('smartx_onboarding_status', 'COMPLETED')
      navigate(role === 'ADMIN' ? '/admin/customers' : '/flows', { replace: true })
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data || 'Could not reset password. The link may have expired.'
      setError(typeof msg === 'string' ? msg : JSON.stringify(msg))
    } finally {
      setLoading(false)
    }
  }

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 max-w-md w-full text-center">
          <h1 className="text-xl font-semibold text-gray-900 mb-2">Invalid reset link</h1>
          <p className="text-sm text-gray-500">This page requires a valid reset token.</p>
          <Link to="/forgot-password" className="block mt-4 text-sm text-purple-600 hover:text-purple-700 font-medium">
            Request a new link
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 max-w-md w-full">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Choose a new password</h1>
        <p className="text-sm text-gray-500 mb-6">After saving, you'll be signed in automatically.</p>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">New password</label>
            <input
              type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoFocus
              placeholder="At least 8 characters"
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Confirm password</label>
            <input
              type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required
              placeholder="Re-enter password"
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit" disabled={loading}
            className="w-full py-2.5 rounded-md text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
          >
            {loading ? 'Saving…' : 'Save and sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
