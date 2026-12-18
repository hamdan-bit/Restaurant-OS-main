import { useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import { useAuth } from '../contexts/AuthContext'

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

interface ForgotPasswordLocationState {
  email?: string
}

export default function ForgotPassword() {
  const location = useLocation()
  const initialEmail = (location.state as ForgotPasswordLocationState | null)?.email ?? ''

  const [email, setEmail] = useState(initialEmail)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [isShaking, setIsShaking] = useState(false)
  const emailInputRef = useRef<HTMLInputElement>(null)

  const { resetPassword } = useAuth()

  function triggerShake() {
    setIsShaking(false)
    window.requestAnimationFrame(() => {
      setIsShaking(true)
      emailInputRef.current?.focus({ preventScroll: true })
    })
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setNotice(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Enter the email address for your account.')
      triggerShake()
      return
    }
    if (!isValidEmail(trimmedEmail)) {
      setError('Enter a valid email address.')
      triggerShake()
      return
    }

    setLoading(true)
    setIsShaking(false)

    try {
      const { error: resetError } = await resetPassword(trimmedEmail)
      if (resetError) {
        setError(resetError.message)
        triggerShake()
        return
      }
      setNotice('If an account exists for this email, a secure password reset link is on its way.')
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Could not send a reset link. Please try again.')
      triggerShake()
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout key={location.key} label="Reset your FairPrice Restaurant OS password">

        <div className={`login-content${isShaking ? ' login-content--invalid' : ''}`}>
          <div className="login-heading">
            <h1>Reset password</h1>

          </div>

          {error && (
            <p className="login-error" role="alert" id="forgot-password-error">
              {error}
            </p>
          )}

          {notice && (
            <p className="login-recovery-notice" role="status">
              {notice}
            </p>
          )}

          <form
            className="login-form"
            onSubmit={handleSubmit}
            noValidate
            aria-describedby={error ? 'forgot-password-error' : undefined}
          >
            <div className="login-field">
              <label htmlFor="forgot-email">Email <span aria-hidden="true">*</span></label>
              <input
                ref={emailInputRef}
                id="forgot-email"
                name="email"
                type="email"
                placeholder="you@restaurant.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.currentTarget.value)
                  setError(null)
                  setNotice(null)
                  setIsShaking(false)
                }}
                autoComplete="email"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'forgot-password-error' : undefined}
              />
            </div>

            <button className="login-submit" type="submit" disabled={loading} aria-busy={loading}>
              {loading ? (
                <>
                  <span>Sending reset link...</span>
                </>
              ) : (
                <>
                  <span>Send reset link</span>
                  <span className="login-submit-arrow" aria-hidden="true">→</span>
                </>
              )}
            </button>
          </form>

          <p className="login-footer">
            <Link to="/login">Back to sign in</Link>
          </p>
        </div>
      </AuthLayout>
  )
}
