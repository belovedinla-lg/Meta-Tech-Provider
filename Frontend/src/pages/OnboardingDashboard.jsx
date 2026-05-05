import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import useOnboardingStore from '../store/onboardingStore'

const FACEBOOK_ORIGIN = 'https://www.facebook.com'
const SDK_SCRIPT_ID = 'facebook-jssdk'
const SDK_SRC = 'https://connect.facebook.net/en_US/sdk.js'

function OnboardingDashboard() {
  const appId = import.meta.env.VITE_META_APP_ID
  const configId = import.meta.env.VITE_META_CONFIG_ID
  const graphApiVersion = import.meta.env.VITE_META_GRAPH_API_VERSION ?? 'v21.0'

  const envMissing = !appId || !configId

  const { isLoading: storeLoading, error, onboardingStatus, startSignup, submitOnboardingPayload } = useOnboardingStore()
  const navigate = useNavigate()

  const [sdkLoading, setSdkLoading] = useState(false)
  const [cancelMessage, setCancelMessage] = useState(null)

  // Navigate when onboarding status changes after submission
  useEffect(() => {
    if (onboardingStatus === 'IN_PROGRESS') {
      navigate('/onboarding/status')
    } else if (onboardingStatus === 'COMPLETED') {
      navigate('/flows')
    }
  }, [onboardingStatus, navigate])

  // Inject Facebook JS SDK and attach message listener on mount
  useEffect(() => {
    if (envMissing) return

    // Attach window message listener
    const handleMessage = (event) => {
      if (event.origin !== FACEBOOK_ORIGIN) return
      useOnboardingStore.getState().storeMetaResponse(event.data)
    }
    window.addEventListener('message', handleMessage)

    // Inject SDK script if not already present
    if (!document.getElementById(SDK_SCRIPT_ID)) {
      setSdkLoading(true)
      const script = document.createElement('script')
      script.id = SDK_SCRIPT_ID
      script.src = SDK_SRC
      script.async = true
      script.defer = true
      script.onload = () => {
        window.FB.init({
          appId,
          version: graphApiVersion,
          cookie: true,
          xfbml: true,
        })
        setSdkLoading(false)
      }
      document.body.appendChild(script)
    }

    return () => {
      window.removeEventListener('message', handleMessage)
      // Clean up SDK script on unmount
      const existingScript = document.getElementById(SDK_SCRIPT_ID)
      if (existingScript) {
        document.body.removeChild(existingScript)
      }
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleConnect = () => {
    setCancelMessage(null)
    startSignup()
    window.FB.login(
      (response) => {
        if (response.authResponse?.code) {
          submitOnboardingPayload(response.authResponse.code)
        } else {
          // User cancelled — reset loading and show message
          useOnboardingStore.setState({ isLoading: false })
          setCancelMessage("Signup was cancelled. Click 'Connect with Meta' to try again.")
        }
      },
      {
        config_id: configId,
        response_type: 'code',
        override_default_response_type: true,
        extras: { setup: {}, featureType: '', sessionInfoVersion: '3' },
      }
    )
  }

  const isButtonDisabled = sdkLoading || envMissing

  return (
    <div style={styles.page}>
      {/* Card */}
      <div style={styles.card}>
        {/* Icon */}
        <div style={styles.iconWrapper}>
          <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="white">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
            <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.558 4.122 1.532 5.855L.057 23.428a.5.5 0 00.609.61l5.652-1.48A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.693-.5-5.24-1.375l-.376-.214-3.894 1.02 1.04-3.793-.234-.389A9.96 9.96 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z" />
          </svg>
        </div>

        {/* Title */}
        <h1 style={styles.title}>Connect WhatsApp Business</h1>

        {/* Description */}
        <p style={styles.description}>
          Connect your WhatsApp Business Account to enable automated messaging workflows.
          Once connected, you can build and deploy powerful automation flows to engage
          your customers directly on WhatsApp.
        </p>

        {/* Config error banner */}
        {envMissing && (
          <div style={styles.errorBanner} role="alert">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ flexShrink: 0 }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <span>
              <strong>Configuration error:</strong> Missing required environment variables{' '}
              {!appId && <code style={styles.code}>VITE_META_APP_ID</code>}
              {!appId && !configId && ' and '}
              {!configId && <code style={styles.code}>VITE_META_CONFIG_ID</code>}.
              Please check your environment configuration.
            </span>
          </div>
        )}

        {/* Store error banner */}
        {error && (
          <div style={styles.errorBanner} role="alert">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ flexShrink: 0 }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {/* Cancellation message */}
        {cancelMessage && (
          <div style={styles.cancelBanner} role="status">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ flexShrink: 0 }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>{cancelMessage}</span>
          </div>
        )}

        {/* Connect button */}
        <button
          onClick={handleConnect}
          disabled={isButtonDisabled || storeLoading}
          style={{
            ...styles.button,
            ...(isButtonDisabled || storeLoading ? styles.buttonDisabled : {}),
          }}
          aria-label="Connect with Meta"
        >
          {sdkLoading ? (
            <>
              <span className="animate-spin" style={styles.spinner} aria-hidden="true" />
              Loading SDK…
            </>
          ) : storeLoading ? (
            <>
              <span className="animate-spin" style={styles.spinner} aria-hidden="true" />
              Connecting…
            </>
          ) : (
            <>
              {/* Meta "f" logo */}
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="white" aria-hidden="true">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
              Connect with Meta
            </>
          )}
        </button>

        {/* Helper text */}
        <p style={styles.helperText}>
          You will be redirected to Meta to authorize your WhatsApp Business Account.
        </p>
      </div>
    </div>
  )
}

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
    gap: '16px',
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
  description: {
    fontSize: '15px',
    color: '#6b7280',
    lineHeight: '1.6',
    textAlign: 'center',
    margin: '0',
  },
  errorBanner: {
    width: '100%',
    background: '#fef2f2',
    border: '1px solid #fecaca',
    borderRadius: '10px',
    padding: '12px 16px',
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    color: '#b91c1c',
    fontSize: '14px',
    lineHeight: '1.5',
    boxSizing: 'border-box',
  },
  cancelBanner: {
    width: '100%',
    background: '#fffbeb',
    border: '1px solid #fde68a',
    borderRadius: '10px',
    padding: '12px 16px',
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    color: '#92400e',
    fontSize: '14px',
    lineHeight: '1.5',
    boxSizing: 'border-box',
  },
  code: {
    fontFamily: 'monospace',
    background: 'rgba(185,28,28,0.1)',
    padding: '1px 4px',
    borderRadius: '4px',
    fontSize: '13px',
  },
  button: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    width: '100%',
    padding: '14px 24px',
    borderRadius: '12px',
    border: 'none',
    background: 'linear-gradient(135deg, #1877F2, #0d65d9)',
    color: '#ffffff',
    fontSize: '16px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'opacity 0.2s, transform 0.1s',
    marginTop: '4px',
  },
  buttonDisabled: {
    opacity: '0.55',
    cursor: 'not-allowed',
  },
  spinner: {
    display: 'inline-block',
    width: '16px',
    height: '16px',
    border: '2px solid rgba(255,255,255,0.4)',
    borderTopColor: '#ffffff',
    borderRadius: '50%',
  },
  helperText: {
    fontSize: '13px',
    color: '#9ca3af',
    textAlign: 'center',
    margin: '0',
  },
}

export default OnboardingDashboard
