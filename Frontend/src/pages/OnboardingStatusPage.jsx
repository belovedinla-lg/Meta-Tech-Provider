import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import useOnboardingStore from '../store/onboardingStore'

// ─── Constants ────────────────────────────────────────────────────────────────

const TERMINAL_STATES = new Set([
  'COMPLETED',
  'TOKEN_EXCHANGE_FAILED',
  'PHONE_REGISTRATION_FAILED',
  'WEBHOOK_SUBSCRIPTION_FAILED',
])

const FAILED_STATES = new Set([
  'TOKEN_EXCHANGE_FAILED',
  'PHONE_REGISTRATION_FAILED',
  'WEBHOOK_SUBSCRIPTION_FAILED',
])

const POLL_INTERVAL_MS = 3000

// ─── Stage mapping ────────────────────────────────────────────────────────────
// Maps each backend OnboardingStatus enum value to an array of three stage
// states: [stage1, stage2, stage3]
// Possible stage states: 'pending' | 'in-progress' | 'completed' | 'failed'

const STATUS_TO_STAGES = {
  INITIATED:                   ['in-progress', 'pending',      'pending'],
  TOKEN_EXCHANGED:             ['completed',   'in-progress',  'pending'],
  PHONE_REGISTERED:            ['completed',   'completed',    'in-progress'],
  WEBHOOK_SUBSCRIBED:          ['completed',   'completed',    'completed'],
  COMPLETED:                   ['completed',   'completed',    'completed'],
  TOKEN_EXCHANGE_FAILED:       ['failed',      'pending',      'pending'],
  PHONE_REGISTRATION_FAILED:   ['completed',   'failed',       'pending'],
  WEBHOOK_SUBSCRIPTION_FAILED: ['completed',   'completed',    'failed'],
}

const STAGE_NAMES = ['Token Exchange', 'Phone Registration', 'Webhook Subscription']

// ─── Icons ────────────────────────────────────────────────────────────────────

function SpinnerIcon() {
  return (
    <span
      aria-label="in progress"
      role="status"
      style={{
        display: 'inline-block',
        width: '22px',
        height: '22px',
        border: '3px solid #e5e7eb',
        borderTopColor: '#3b82f6',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite',
        flexShrink: 0,
      }}
    />
  )
}

function CheckIcon() {
  return (
    <svg
      aria-label="completed"
      role="img"
      xmlns="http://www.w3.org/2000/svg"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#16a34a"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0 }}
    >
      <circle cx="12" cy="12" r="10" fill="#dcfce7" stroke="#16a34a" strokeWidth="1.5" />
      <path d="M7 12.5l3.5 3.5 6.5-7" />
    </svg>
  )
}

function ErrorIcon() {
  return (
    <svg
      aria-label="failed"
      role="img"
      xmlns="http://www.w3.org/2000/svg"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#dc2626"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0 }}
    >
      <circle cx="12" cy="12" r="10" fill="#fee2e2" stroke="#dc2626" strokeWidth="1.5" />
      <path d="M15 9l-6 6M9 9l6 6" />
    </svg>
  )
}

function PendingIcon() {
  return (
    <svg
      aria-label="pending"
      role="img"
      xmlns="http://www.w3.org/2000/svg"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      style={{ flexShrink: 0 }}
    >
      <circle cx="12" cy="12" r="10" fill="#f3f4f6" stroke="#d1d5db" strokeWidth="1.5" />
    </svg>
  )
}

// ─── Component ────────────────────────────────────────────────────────────────

function OnboardingStatusPage() {
  const navigate = useNavigate()
  const { onboardingStatus, error, fetchOnboardingStatus, resetError } = useOnboardingStore()
  const intervalRef = useRef(null)

  // Derive stage states from current backend status
  const stageStates = STATUS_TO_STAGES[onboardingStatus] ?? ['in-progress', 'pending', 'pending']
  const isFailed = FAILED_STATES.has(onboardingStatus)
  const isCompleted = onboardingStatus === 'COMPLETED'

  // Start / stop polling
  useEffect(() => {
    const wabaId = localStorage.getItem('smartx_waba_id')

    // Kick off an immediate fetch so the page isn't blank on first render
    fetchOnboardingStatus(wabaId)

    // Only poll while not in a terminal state
    if (!TERMINAL_STATES.has(onboardingStatus)) {
      intervalRef.current = setInterval(() => {
        fetchOnboardingStatus(wabaId)
      }, POLL_INTERVAL_MS)
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // React to status changes: stop polling when terminal, navigate on COMPLETED
  useEffect(() => {
    if (TERMINAL_STATES.has(onboardingStatus)) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }

    if (isCompleted) {
      navigate('/flows')
    }
  }, [onboardingStatus, isCompleted, navigate])

  const handleRetry = () => {
    resetError()
    navigate('/onboarding')
  }

  return (
    <div style={styles.page}>
      {/* Inject keyframe animation for spinner */}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      <div style={styles.card}>
        {/* Header */}
        <div style={styles.iconWrapper}>
          <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="white">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
            <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.558 4.122 1.532 5.855L.057 23.428a.5.5 0 00.609.61l5.652-1.48A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.693-.5-5.24-1.375l-.376-.214-3.894 1.02 1.04-3.793-.234-.389A9.96 9.96 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
          </svg>
        </div>

        <h1 style={styles.title}>Setting Up Your Account</h1>
        <p style={styles.subtitle}>
          We're connecting your WhatsApp Business Account. This usually takes a few seconds.
        </p>

        {/* Pipeline stages */}
        <div style={styles.stageList}>
          {STAGE_NAMES.map((name, index) => {
            const state = stageStates[index]
            const isThisStageFailed = state === 'failed'

            return (
              <div key={name} style={styles.stageRow}>
                <div style={styles.stageLeft}>
                  {state === 'in-progress' && <SpinnerIcon />}
                  {state === 'completed'   && <CheckIcon />}
                  {state === 'failed'      && <ErrorIcon />}
                  {state === 'pending'     && <PendingIcon />}

                  <div style={styles.stageInfo}>
                    <span
                      style={{
                        ...styles.stageName,
                        color: isThisStageFailed ? '#dc2626' : state === 'completed' ? '#16a34a' : '#111827',
                      }}
                    >
                      {name}
                    </span>

                    {/* Failure reason displayed alongside the failed stage (Req 10.4) */}
                    {isThisStageFailed && error && (
                      <span style={styles.failureReason} role="alert">
                        {error}
                      </span>
                    )}
                  </div>
                </div>

                <span style={{ ...styles.stageStatus, color: stateColor(state) }}>
                  {stateLabel(state)}
                </span>
              </div>
            )
          })}
        </div>

        {/* Retry button — shown only on failed terminal states */}
        {isFailed && (
          <button onClick={handleRetry} style={styles.retryButton}>
            Retry
          </button>
        )}
      </div>
    </div>
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function stateLabel(state) {
  switch (state) {
    case 'in-progress': return 'In Progress'
    case 'completed':   return 'Completed'
    case 'failed':      return 'Failed'
    default:            return 'Pending'
  }
}

function stateColor(state) {
  switch (state) {
    case 'in-progress': return '#3b82f6'
    case 'completed':   return '#16a34a'
    case 'failed':      return '#dc2626'
    default:            return '#9ca3af'
  }
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = {
  page: {
    minHeight: '100vh',
    background: '#f8fafc',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px 16px',
  },
  card: {
    background: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #e5e7eb',
    boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
    padding: '40px 36px',
    maxWidth: '480px',
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '20px',
  },
  iconWrapper: {
    width: '64px',
    height: '64px',
    borderRadius: '50%',
    background: 'linear-gradient(135deg, #25D366, #128C7E)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '4px',
  },
  title: {
    fontSize: '24px',
    fontWeight: '700',
    color: '#111827',
    margin: '0',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: '15px',
    color: '#6b7280',
    lineHeight: '1.6',
    textAlign: 'center',
    margin: '0',
  },
  stageList: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    marginTop: '8px',
  },
  stageRow: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: '14px 16px',
    borderRadius: '10px',
    background: '#f9fafb',
    border: '1px solid #e5e7eb',
    gap: '12px',
  },
  stageLeft: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '12px',
    flex: 1,
    minWidth: 0,
  },
  stageInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    flex: 1,
    minWidth: 0,
  },
  stageName: {
    fontSize: '15px',
    fontWeight: '600',
    lineHeight: '1.4',
  },
  failureReason: {
    fontSize: '13px',
    color: '#b91c1c',
    lineHeight: '1.4',
    wordBreak: 'break-word',
  },
  stageStatus: {
    fontSize: '13px',
    fontWeight: '500',
    whiteSpace: 'nowrap',
    paddingTop: '2px',
  },
  retryButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    padding: '14px 24px',
    borderRadius: '12px',
    border: 'none',
    background: 'linear-gradient(135deg, #ef4444, #dc2626)',
    color: '#ffffff',
    fontSize: '16px',
    fontWeight: '600',
    cursor: 'pointer',
    marginTop: '4px',
  },
}

export default OnboardingStatusPage
