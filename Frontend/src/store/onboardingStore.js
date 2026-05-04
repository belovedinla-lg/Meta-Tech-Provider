import { create } from 'zustand'
import { onboardingService } from '../services/onboardingService'

// ─── Store ────────────────────────────────────────────────────────────────────
const useOnboardingStore = create((set, get) => ({

  // ── State ────────────────────────────────────────────────────
  wabaId: '',
  phoneNumberId: '',
  onboardingStatus: 'NOT_STARTED',
  isLoading: false,
  error: null,

  // ── Actions ──────────────────────────────────────────────────

  /**
   * Called when the user initiates the Meta Embedded Signup flow.
   * Sets loading state and clears any previous error.
   */
  startSignup: () => {
    set({ isLoading: true, error: null })
  },

  /**
   * Stores the WABA identifiers received from the Meta message event.
   * Meta sends `{ type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', data: { waba_id, phone_number_id } }`,
   * sometimes as a JSON string. Only the FINISH event yields identifiers.
   */
  storeMetaResponse: (raw) => {
    let payload = raw
    if (typeof raw === 'string') {
      try { payload = JSON.parse(raw) } catch { return }
    }
    if (payload?.type !== 'WA_EMBEDDED_SIGNUP') return
    if (payload.event && payload.event !== 'FINISH') return

    const wabaId = payload.data?.waba_id ?? payload.data?.wabaId ?? payload.wabaId
    const phoneNumberId = payload.data?.phone_number_id ?? payload.data?.phoneNumberId ?? payload.phoneNumberId
    if (!wabaId || !phoneNumberId) return

    set({ wabaId, phoneNumberId })
    localStorage.setItem('smartx_waba_id', wabaId)
    localStorage.setItem('wabaId', wabaId)
  },

  /**
   * Assembles the onboarding payload and submits it to the backend.
   * The code is held only as a local variable and never written to state or storage.
   * @param {string} code - The short-lived token code from Meta's authResponse
   */
  submitOnboardingPayload: async (code) => {
    const { wabaId, phoneNumberId } = get()
    const payload = { wabaId, phoneNumberId, code }

    // code is dispatched immediately and then discarded — never stored
    try {
      const res = await onboardingService.submitCallback(payload)

      // 2xx success
      localStorage.setItem('smartx_onboarding_status', 'IN_PROGRESS')

      // Invited owners get a refreshed JWT scoped to the just-attached WABA so
      // their session reflects the new wabaId without a forced re-login.
      const refreshedToken = res?.data?.refreshedToken
      if (refreshedToken) {
        localStorage.setItem('smartx_auth_token', refreshedToken)
        if (wabaId) localStorage.setItem('smartx_waba_id', wabaId)
      }

      set({ onboardingStatus: 'IN_PROGRESS', isLoading: false })
    } catch (error) {
      if (error.response?.status === 409) {
        // Already onboarded
        localStorage.setItem('smartx_onboarding_status', 'COMPLETED')
        set({ onboardingStatus: 'COMPLETED', isLoading: false })
      } else if (error.code === 'ECONNABORTED') {
        // Request timed out
        set({ error: 'The request timed out. Please try again.', isLoading: false })
      } else if (error.response) {
        // 4xx / 5xx
        const errorMessage =
          error.response?.data?.message || error.response?.data || 'An error occurred'
        set({ error: errorMessage, isLoading: false })
      } else {
        // Network error or other
        set({ error: 'An error occurred', isLoading: false })
      }
    }
  },

  /**
   * Fetches the current onboarding status from the backend.
   * On success, updates the store and persists to localStorage.
   * On error, resets status to NOT_STARTED.
   * @param {string} wabaId
   */
  fetchOnboardingStatus: async (wabaId) => {
    set({ isLoading: true })
    try {
      const response = await onboardingService.getStatus(wabaId)
      const status = response.data?.status ?? response.data
      localStorage.setItem('smartx_onboarding_status', status)
      set({ onboardingStatus: status, isLoading: false })
    } catch {
      set({ onboardingStatus: 'NOT_STARTED', isLoading: false })
    }
  },

  /**
   * Clears the error field.
   */
  resetError: () => {
    set({ error: null })
  },
}))

export default useOnboardingStore
