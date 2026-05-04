import { useNavigate } from 'react-router-dom'
import { currentClaims, isImpersonating } from '../utils/auth'
import { adminService } from '../services/adminService'

/**
 * Pinned banner that appears across all pages when an admin has swapped in
 * an impersonation token. Click "Stop" → restore the saved admin token and
 * land back on the customers page.
 */
export default function ImpersonationBanner() {
  const navigate = useNavigate()
  if (!isImpersonating()) return null

  const claims = currentClaims()
  const targetWaba = claims?.wabaId
  const adminEmail = claims?.originalSub ?? claims?.sub

  async function stop() {
    const eventId = localStorage.getItem('smartx_impersonation_event_id')
    // Best-effort audit-close. Use the impersonation token (still in smartx_auth_token)
    // since WABA_OWNER also has access to this endpoint. Don't block if it fails —
    // the row is still on the ledger from the start; just won't have ended_at filled.
    if (eventId) {
      try { await adminService.stopImpersonation(eventId) } catch { /* ignore */ }
    }

    const adminToken = localStorage.getItem('smartx_admin_token')
    if (adminToken) {
      localStorage.setItem('smartx_auth_token', adminToken)
      localStorage.removeItem('smartx_admin_token')
    } else {
      localStorage.removeItem('smartx_auth_token')
    }
    localStorage.removeItem('smartx_impersonation_event_id')

    navigate('/admin/customers', { replace: true })
    // Force a hard reload so every component (subscriptions, websockets, etc.)
    // re-reads the new identity from scratch.
    window.location.reload()
  }

  return (
    <div className="bg-amber-600 text-white px-4 py-2 text-xs flex items-center justify-between gap-4 sticky top-0 z-[60]">
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-bold uppercase tracking-wide">Impersonating</span>
        <span className="truncate">
          WABA <span className="font-mono">{targetWaba}</span>
          {adminEmail && <> as <span className="font-medium">{adminEmail}</span></>}
        </span>
      </div>
      <button
        onClick={stop}
        className="flex-shrink-0 px-3 py-1 rounded bg-white/20 hover:bg-white/30 text-white text-xs font-semibold"
      >
        Stop impersonation
      </button>
    </div>
  )
}
