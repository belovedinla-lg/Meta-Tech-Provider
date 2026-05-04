import { Navigate, Outlet } from 'react-router-dom'
import { isAdmin } from '../utils/auth'

/**
 * Bounces admins to /admin/customers. Admins are platform operators with no
 * WABA scope; they shouldn't see Inbox / Flows / Templates / Check-ins / etc.
 * If they need to debug a customer, they impersonate first.
 */
export default function AdminBlock() {
  if (isAdmin()) return <Navigate to="/admin/customers" replace />
  return <Outlet />
}
