import { useEffect, useRef, useState } from 'react'

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

function logout() {
  localStorage.removeItem('smartx_auth_token')
  localStorage.removeItem('wabaId')
  localStorage.removeItem('smartx_waba_id')
  localStorage.removeItem('smartx_onboarding_status')
  window.location.href = '/login'
}

export default function UserMenu() {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef(null)
  const claims = decodeJwt(localStorage.getItem('smartx_auth_token'))
  const email = claims?.sub ?? ''
  const role = claims?.roles?.[0] ?? ''

  useEffect(() => {
    function onClick(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  if (!email) return null

  const initial = (email[0] ?? '?').toUpperCase()

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="User menu"
        className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold text-white select-none hover:opacity-90"
        style={{ background: 'linear-gradient(135deg, #7C3AED, #4f46e5)' }}
      >
        {initial}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100">
            <p className="text-xs text-gray-500">Signed in as</p>
            <p className="text-sm font-medium text-gray-900 truncate">{email}</p>
            {role && (
              <span className="inline-block mt-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-100 text-purple-700">
                {role}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            Log out
          </button>
        </div>
      )}
    </div>
  )
}
