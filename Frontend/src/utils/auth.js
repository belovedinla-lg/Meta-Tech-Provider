/** Decode the payload section of a JWT — no signature verification. */
export function decodeJwt(token) {
  try {
    if (!token) return null
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return null
  }
}

/** Read the current JWT from localStorage and decode it. Null if absent/malformed. */
export function currentClaims() {
  return decodeJwt(localStorage.getItem('smartx_auth_token'))
}

export function isAdmin() {
  return (currentClaims()?.roles ?? []).includes('ADMIN')
}

export function isImpersonating() {
  return Boolean(localStorage.getItem('smartx_admin_token'))
}

export function currentEmail() {
  return currentClaims()?.sub ?? null
}

export function currentWabaId() {
  return currentClaims()?.wabaId ?? null
}
