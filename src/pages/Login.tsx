import { useState, type FormEvent, type MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthVideoBackdrop from '../components/AuthVideoBackdrop'
import PasswordVisibilityToggle from '../components/PasswordVisibilityToggle'
import { useAuth } from '../contexts/AuthContext'
import { createAndSubmitRegistrationApplication } from '../lib/data-services'
import './Auth.css'

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false)
  const [resetPassword, setResetPassword] = useState('')
  const [confirmResetPassword, setConfirmResetPassword] = useState('')
  const [keepSignedIn, setKeepSignedIn] = useState(
    () => window.localStorage.getItem('fairprice-keep-signed-in') === 'true',
  )
  const [error, setError] = useState<string | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingAction, setLoadingAction] = useState<'sign-in' | 'update' | 'google' | null>(null)
  const [isShaking, setIsShaking] = useState(false)
  const {
    signIn,
    signInWithGoogle,
    updatePassword,
    signOut,
    session,
    loading: authLoading,
    isPasswordRecovery,
    clearPasswordRecovery,
  } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const pageKey = location.key
  const searchParams = new URLSearchParams(location.search)
  const recoveryMode = searchParams.get('recovery') === '1' || isPasswordRecovery
  const emailVerified = searchParams.get('verified') === '1'
  const passwordReset = searchParams.get('reset') === '1'

  function triggerShake(focusInvalidField = true) {
    setIsShaking(false)
    window.requestAnimationFrame(() => {
      setIsShaking(true)
      if (focusInvalidField) {
        document.querySelector<HTMLInputElement>('.login-page [aria-invalid="true"]')?.focus({ preventScroll: true })
      }
    })
  }

  const handleExitRecovery = async (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    clearPasswordRecovery()
    if (session) {
      await signOut()
    }
    navigate('/login', { replace: true })
  }

  const handleGoogleSignIn = async () => {
    if (loading) return
    setError(null)
    setValidationError(null)
    setLoading(true)
    setLoadingAction('google')
    setIsShaking(false)

    try {
      const { error: oauthError } = await signInWithGoogle()
      if (oauthError) {
        setError(oauthError.message)
        triggerShake(false)
        setLoading(false)
        setLoadingAction(null)
      }
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Google sign in failed. Please try again.')
      triggerShake(false)
      setLoading(false)
      setLoadingAction(null)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setValidationError(null)

    if (recoveryMode) {
      if (resetPassword.length < 6) {
        setValidationError('Use at least 6 characters for your new password.')
        triggerShake()
        return
      }
      if (resetPassword !== confirmResetPassword) {
        setValidationError('Passwords do not match.')
        triggerShake()
        return
      }

      setLoading(true)
      setLoadingAction('update')
      try {
        const { error: updateError } = await updatePassword(resetPassword)
        if (updateError) {
          setError(updateError.message)
          triggerShake()
          return
        }
        await signOut()
        setResetPassword('')
        setConfirmResetPassword('')
        navigate('/login?reset=1', { replace: true })
      } catch (reason: unknown) {
        setError(reason instanceof Error ? reason.message : 'Password update failed. Please try again.')
        triggerShake()
      } finally {
        setLoading(false)
        setLoadingAction(null)
      }
      return
    }

    const trimmedEmail = email.trim()
    if (!isValidEmail(trimmedEmail) || !password) {
      setValidationError(!trimmedEmail ? 'Enter your email address.' : !isValidEmail(trimmedEmail) ? 'Enter a valid email address.' : 'Enter your password.')
      triggerShake()
      return
    }

    setLoading(true)
    setLoadingAction('sign-in')
    setIsShaking(false)

    try {
      const { error: signInError } = await signIn(trimmedEmail, password, keepSignedIn)

      if (signInError) {
        setError(signInError.message)
        triggerShake()
        return
      }

      const draft = localStorage.getItem('fairprice-registration-draft')
      if (draft) {
        try {
          const parsed = JSON.parse(draft) as {
            business_name: string
            public_slug: string
            owner_name: string
            contact_email: string
            contact_phone: string | null
            city?: string | null
            address?: string | null
            latitude?: number | null
            longitude?: number | null
          }
          await createAndSubmitRegistrationApplication({
            business_name: parsed.business_name,
            public_slug: parsed.public_slug,
            owner_name: parsed.owner_name,
            contact_email: parsed.contact_email,
            contact_phone: parsed.contact_phone,
            address: parsed.address ?? parsed.city ?? null,
            latitude: parsed.latitude ?? null,
            longitude: parsed.longitude ?? null,
          })
          localStorage.removeItem('fairprice-registration-draft')
        } catch (registrationError: unknown) {
          setError(registrationError instanceof Error ? registrationError.message : 'Account created, but registration could not be submitted.')
          triggerShake()
          return
        }
      }

      navigate('/dashboard', { replace: true })
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Sign in failed. Please try again.')
      triggerShake()
    } finally {
      setLoading(false)
      setLoadingAction(null)
    }
  }

  if (recoveryMode && !authLoading && !session) {
    return (
      <main className="login-page" key={pageKey}>
        <section className="login-surface" aria-label="Password reset link expired">
          <Link className="login-brand" to="/" aria-label="FairPrice Restaurant OS home">
            <span className="login-brand-mark" aria-hidden="true">F</span>
            <span className="login-brand-name">FairPrice <small>Restaurant OS</small></span>
          </Link>

          <div className="login-content">
            <div className="login-heading">
              <h1>Reset link <i>expired.</i></h1>
              <p className="login-subtitle">
                This password reset link is invalid or has expired. Request a new one to continue.
              </p>
            </div>

            <Link className="login-submit" to="/forgot-password">
              <span>Request a new link</span>
              <span className="login-submit-arrow" aria-hidden="true">→</span>
            </Link>

            <p className="login-footer">
              <a href="/login" onClick={handleExitRecovery}>Back to sign in</a>
            </p>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="login-page" key={pageKey}>
      <AuthVideoBackdrop />
      <section className="login-surface" aria-label="Sign in to FairPrice Restaurant OS">
        <Link className="login-brand" to="/" aria-label="FairPrice Restaurant OS home">
          <span className="login-brand-mark" aria-hidden="true">F</span>
          <span className="login-brand-name">FairPrice <small>Restaurant OS</small></span>
        </Link>

        <div className={`login-content${isShaking ? ' login-content--invalid' : ''}`}>
          <div className="login-heading">
            <h1>{recoveryMode ? <>Choose a new <i>password.</i></> : <>Welcome <i>back.</i></>}</h1>
          </div>

          {(emailVerified || passwordReset) && !recoveryMode && !error && !validationError && (
            <p className="login-success" role="status">
              {passwordReset
                ? 'Your password has been updated. Sign in with your new password.'
                : 'Your email is verified. Sign in below to continue.'}
            </p>
          )}

          {(error || validationError) && (
            <p className="login-error" role="alert" id="login-error">
              {error || validationError}
            </p>
          )}

          <form
            className="login-form"
            onSubmit={handleSubmit}
            noValidate
            aria-describedby={error || validationError ? 'login-error' : undefined}
          >
            {!recoveryMode ? (
              <>
                <div className="login-field">
                  <label htmlFor="email">Email <span aria-hidden="true">*</span></label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    placeholder="you@restaurant.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.currentTarget.value)
                      setValidationError(null)
                      setError(null)
                      setIsShaking(false)
                    }}
                    autoComplete="email"
                    required
                    aria-invalid={Boolean(validationError && (!email.trim() || !isValidEmail(email.trim())))}
                    aria-describedby={error || validationError ? 'login-error' : undefined}
                  />
                </div>

                <div className="login-field">
                  <div className="login-label-row">
                    <label htmlFor="password">Password <span aria-hidden="true">*</span></label>
                    <Link
                      className="login-forgot-link"
                      to="/forgot-password"
                      state={{ email: email.trim() }}
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="login-password-wrap">
                    <input
                      id="password"
                      name="password"
                      type={passwordVisible ? 'text' : 'password'}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(event) => {
                        setPassword(event.currentTarget.value)
                        setValidationError(null)
                        setError(null)
                        setIsShaking(false)
                      }}
                      autoComplete="current-password"
                      required
                      aria-invalid={Boolean(validationError && !password)}
                      aria-describedby={error || validationError ? 'login-error' : undefined}
                    />
                    <PasswordVisibilityToggle
                      visible={passwordVisible}
                      onToggle={() => setPasswordVisible((visible) => !visible)}
                    />
                  </div>
                </div>

                <label className="login-remember">
                  <span className="login-checkbox-control">
                    <input
                      type="checkbox"
                      checked={keepSignedIn}
                      onChange={(event) => setKeepSignedIn(event.currentTarget.checked)}
                      aria-label="Keep me signed in"
                    />
                    <span className="login-checkbox-visual" aria-hidden="true">
                      <svg viewBox="0 0 16 16" focusable="false">
                        <path d="m3.25 8.25 3.1 3.1 6.4-6.7" />
                      </svg>
                    </span>
                  </span>
                  <span>Keep me signed in</span>
                </label>
              </>
            ) : (
              <>
                <div className="login-field">
                  <label htmlFor="reset-password">New password <span aria-hidden="true">*</span></label>
                  <div className="login-password-wrap">
                    <input
                      id="reset-password"
                      name="new-password"
                      type={passwordVisible ? 'text' : 'password'}
                      placeholder="At least 6 characters"
                      value={resetPassword}
                      onChange={(event) => {
                        setResetPassword(event.currentTarget.value)
                        setValidationError(null)
                        setError(null)
                        setIsShaking(false)
                      }}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      aria-invalid={Boolean(validationError && resetPassword.length < 6)}
                      aria-describedby={error || validationError ? 'login-error' : undefined}
                    />
                    <PasswordVisibilityToggle
                      visible={passwordVisible}
                      onToggle={() => setPasswordVisible((visible) => !visible)}
                    />
                  </div>
                </div>
                <div className="login-field">
                  <label htmlFor="confirm-reset-password">Confirm new password <span aria-hidden="true">*</span></label>
                  <div className="login-password-wrap">
                    <input
                      id="confirm-reset-password"
                      name="confirm-new-password"
                      type={confirmPasswordVisible ? 'text' : 'password'}
                      placeholder="Enter your new password again"
                      value={confirmResetPassword}
                      onChange={(event) => {
                        setConfirmResetPassword(event.currentTarget.value)
                        setValidationError(null)
                        setError(null)
                        setIsShaking(false)
                      }}
                      autoComplete="new-password"
                      required
                      aria-invalid={Boolean(validationError && resetPassword !== confirmResetPassword)}
                      aria-describedby={error || validationError ? 'login-error' : undefined}
                    />
                    <PasswordVisibilityToggle
                      visible={confirmPasswordVisible}
                      onToggle={() => setConfirmPasswordVisible((visible) => !visible)}
                    />
                  </div>
                </div>
              </>
            )}

            <button className="login-submit" type="submit" disabled={loading} aria-busy={loading}>
              {loading ? (
                <>
                  <span className="login-spinner" aria-hidden="true" />
                  <span>
                    {loadingAction === 'update'
                      ? 'Updating password...'
                      : loadingAction === 'google'
                        ? 'Redirecting to Google...'
                        : 'Signing in...'}
                  </span>
                </>
              ) : (
                <>
                  <span>{recoveryMode ? 'Update password' : 'Sign in'}</span>
                  {!recoveryMode && <span className="login-submit-arrow" aria-hidden="true">→</span>}
                </>
              )}
            </button>
          </form>

          {!recoveryMode && (
            <>
              <div className="login-oauth-divider" role="separator" aria-label="or">
                <span>or</span>
              </div>

              <button
                className="login-oauth-button"
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                aria-busy={loadingAction === 'google'}
              >
                {loadingAction === 'google' ? (
                  <>
                    <span className="login-spinner login-spinner--dark" aria-hidden="true" />
                    <span>Connecting to Google...</span>
                  </>
                ) : (
                  <>
                    <svg className="login-oauth-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                    </svg>
                    <span>Continue with Google</span>
                  </>
                )}
              </button>
            </>
          )}

          <p className="login-footer">
            {recoveryMode ? (
              <a href="/login" onClick={handleExitRecovery}>Back to sign in</a>
            ) : (
              <>New to FairPrice? <Link to="/signup">Start your restaurant</Link></>
            )}
          </p>
        </div>
      </section>
    </main>
  )
}
