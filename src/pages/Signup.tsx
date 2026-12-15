import { useEffect, useState, type ChangeEventHandler, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import AuthVideoBackdrop from '../components/AuthVideoBackdrop'
import GoogleMapPicker from '../components/GoogleMapPicker'
import PasswordVisibilityToggle from '../components/PasswordVisibilityToggle'
import { useAuth } from '../contexts/AuthContext'
import './Signup.css'

type SignupStep = 1 | 2 | 3
type SignupDirection = 'forward' | 'backward'

interface SignupFormData {
  restaurantName: string
  businessType: string
  city: string
  latitude: number | null
  longitude: number | null
  fullName: string
  phone: string
  email: string
  password: string
  confirmPassword: string
  acceptedTerms: boolean
}

type SignupFieldName = keyof SignupFormData
type SignupErrors = Partial<Record<SignupFieldName, string>>

interface SignupFieldProps {
  id: string
  name: string
  label: string
  value: string
  type?: 'text' | 'email' | 'tel' | 'password'
  placeholder: string
  autoComplete: string
  required?: boolean
  error?: string
  onChange: ChangeEventHandler<HTMLInputElement>
}

const initialFormData: SignupFormData = {
  restaurantName: '',
  businessType: '',
  city: '',
  latitude: null,
  longitude: null,
  fullName: '',
  phone: '',
  email: '',
  password: '',
  confirmPassword: '',
  acceptedTerms: false,
}

const stepContent: Record<SignupStep, { title: string; description: string; caption: string }> = {
  1: {
    title: 'Tell us about your restaurant',
    description: 'Start with the details guests and your team will recognize.',
    caption: 'Restaurant profile',
  },
  2: {
    title: 'Who should we contact?',
    description: 'Add the owner details for this restaurant workspace.',
    caption: 'Owner & contact',
  },
  3: {
    title: 'Secure your account',
    description: 'Choose a password and review the terms to get started.',
    caption: 'Security & launch',
  },
}

const firstFieldByStep: Record<SignupStep, string> = {
  1: 'restaurant-name',
  2: 'owner-name',
  3: 'signup-password',
}

function createPublicSlug(restaurantName: string) {
  const base = restaurantName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  return `${base || 'restaurant'}-${window.crypto.randomUUID().slice(0, 8)}`
}

function getPasswordStrength(password: string) {
  if (!password) return { score: 0, label: 'Not set', tone: 'empty' }

  const checks = [
    password.length >= 8,
    password.length >= 12,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ]
  const score = Math.min(4, checks.filter(Boolean).length)
  const label = password.length < 6
    ? 'Too short'
    : score <= 1
      ? 'Weak'
      : score === 2
        ? 'Fair'
        : score === 3
          ? 'Good'
          : 'Strong'

  return { score, label, tone: score <= 1 ? 'weak' : score === 2 ? 'fair' : score === 3 ? 'good' : 'strong' }
}

function SignupField({
  id,
  name,
  label,
  value,
  type = 'text',
  placeholder,
  autoComplete,
  required = false,
  error,
  onChange,
}: SignupFieldProps) {
  return (
    <div className={`signup-field${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && <span className="signup-required" aria-hidden="true"> *</span>}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && <span className="signup-field-error" id={`${id}-error`} role="alert">{error}</span>}
    </div>
  )
}

export default function Signup() {
  const [formData, setFormData] = useState<SignupFormData>(initialFormData)
  const [step, setStep] = useState<SignupStep>(1)
  const [direction, setDirection] = useState<SignupDirection>('forward')
  const [panelVersion, setPanelVersion] = useState(0)
  const [fieldErrors, setFieldErrors] = useState<SignupErrors>({})
  const [requestError, setRequestError] = useState<string | null>(null)
  const [persistenceNotice, setPersistenceNotice] = useState<string | null>(null)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [isShaking, setIsShaking] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const { signUp, signInWithGoogle } = useAuth()
  const passwordStrength = getPasswordStrength(formData.password)
  const { title, description, caption } = stepContent[step]

  useEffect(() => {
    if (success) {
      document.getElementById('signup-success-title')?.focus()
    }
  }, [success])

  function updateField<Field extends SignupFieldName>(
    field: Field,
    value: SignupFormData[Field],
  ) {
    setFormData((current) => ({ ...current, [field]: value }))
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
    setRequestError(null)
    setIsShaking(false)
  }

  function validateCurrentStep() {
    const errors: SignupErrors = {}

    if (step === 1) {
      if (!formData.restaurantName.trim()) errors.restaurantName = 'Enter your restaurant name.'
      if (!formData.businessType.trim()) errors.businessType = 'Add a business type or cuisine.'
      if (!formData.city.trim()) errors.city = 'Enter a city or location.'
    }

    if (step === 2) {
      if (!formData.fullName.trim()) errors.fullName = 'Enter your full name.'
      if (!formData.email.trim()) {
        errors.email = 'Enter your email address.'
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
        errors.email = 'Enter a valid email address.'
      }
    }

    if (step === 3) {
      if (formData.password.length < 6) errors.password = 'Use at least 6 characters.'
      if (!formData.confirmPassword) {
        errors.confirmPassword = 'Confirm your password.'
      } else if (formData.password !== formData.confirmPassword) {
        errors.confirmPassword = 'Passwords do not match.'
      }
      if (!formData.acceptedTerms) errors.acceptedTerms = 'Accept the Terms of Service & Privacy Policy to continue.'
    }

    return errors
  }

  function focusFirstInvalidField() {
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLInputElement>('.signup-page [aria-invalid="true"]')?.focus({ preventScroll: true })
    })
  }

  function showValidationErrors(errors: SignupErrors) {
    setFieldErrors(errors)
    setIsShaking(true)
    setPanelVersion((version) => version + 1)
    focusFirstInvalidField()
  }

  function moveToStep(nextStep: SignupStep, nextDirection: SignupDirection) {
    setDirection(nextDirection)
    setStep(nextStep)
    setPanelVersion((version) => version + 1)
    setFieldErrors({})
    setRequestError(null)
    setIsShaking(false)
    window.requestAnimationFrame(() => {
      document.getElementById(firstFieldByStep[nextStep])?.focus({ preventScroll: true })
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return

    setRequestError(null)
    const errors = validateCurrentStep()
    if (Object.keys(errors).length > 0) {
      showValidationErrors(errors)
      return
    }

    setFieldErrors({})
    setIsShaking(false)

    if (step === 1) {
      moveToStep(2, 'forward')
      return
    }

    if (step === 2) {
      moveToStep(3, 'forward')
      return
    }

    setLoading(true)

    try {
      const publicSlug = createPublicSlug(formData.restaurantName)
      const { error } = await signUp(formData.email.trim(), formData.password, {
        business_name: formData.restaurantName.trim(),
        business_type: formData.businessType.trim(),
        city: formData.city.trim(),
        address: formData.city.trim(),
        ...(formData.latitude != null ? { latitude: String(formData.latitude) } : {}),
        ...(formData.longitude != null ? { longitude: String(formData.longitude) } : {}),
        full_name: formData.fullName.trim(),
        owner_name: formData.fullName.trim(),
        contact_phone: formData.phone.trim(),
        public_slug: publicSlug,
      })

      if (error) {
        setRequestError(error.message)
        setIsShaking(true)
        setPanelVersion((version) => version + 1)
        return
      }

      try {
        window.localStorage.setItem('fairprice-registration-draft', JSON.stringify({
          business_name: formData.restaurantName.trim(),
          business_type: formData.businessType.trim(),
          city: formData.city.trim(),
          address: formData.city.trim(),
          latitude: formData.latitude,
          longitude: formData.longitude,
          public_slug: publicSlug,
          owner_name: formData.fullName.trim(),
          contact_email: formData.email.trim(),
          contact_phone: formData.phone.trim() || null,
        }))
      } catch {
        setPersistenceNotice('Your account was created, but this browser could not save the restaurant setup. You can continue it after signing in.')
      }

      setSuccess(true)
    } catch (reason: unknown) {
      setRequestError(reason instanceof Error ? reason.message : 'Account creation failed. Please try again.')
      setIsShaking(true)
      setPanelVersion((version) => version + 1)
    } finally {
      setLoading(false)
    }
  }

  function handleBack() {
    if (step === 2) {
      moveToStep(1, 'backward')
    } else if (step === 3) {
      moveToStep(2, 'backward')
    }
  }

  async function handleGoogleSignup() {
    if (loading || googleLoading) return
    setRequestError(null)
    setGoogleLoading(true)
    try {
      const { error } = await signInWithGoogle()
      if (error) {
        setRequestError(error.message)
        setIsShaking(true)
        setPanelVersion((version) => version + 1)
        setGoogleLoading(false)
      }
    } catch (reason: unknown) {
      setRequestError(reason instanceof Error ? reason.message : 'Google sign up failed. Please try again.')
      setIsShaking(true)
      setPanelVersion((version) => version + 1)
      setGoogleLoading(false)
    }
  }

  return (
    <main className="signup-page">
      <AuthVideoBackdrop />
      <section className="signup-card" aria-label="Create a restaurant account">
        <Link className="signup-brand" to="/" aria-label="FairPrice Restaurant OS home">
          <span className="signup-brand-mark" aria-hidden="true">F</span>
          <span className="signup-brand-name">FairPrice <small>Restaurant OS</small></span>
        </Link>

        {success ? (
          <div className="signup-success">
            <span className="signup-success-mark" aria-hidden="true">✓</span>
            <h1 id="signup-success-title" tabIndex={-1}>Check your email</h1>
            <p className="signup-success-copy">
              We sent a confirmation link to <strong>{formData.email.trim()}</strong>. Open it to activate your account.
            </p>
            {persistenceNotice && <p className="signup-notice" role="status">{persistenceNotice}</p>}
            <Link className="signup-button signup-button--secondary signup-success-link" to="/login">
              Back to sign in <span aria-hidden="true">→</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="signup-progress">
              <div className="signup-progress-heading">
                <span key={`step-${step}`} className="signup-step-label">Step {step} of 3</span>
                <span key={`caption-${step}`} className="signup-progress-caption">{caption}</span>
              </div>
              <div className="signup-progress-track" role="progressbar" aria-label="Signup progress" aria-valuemin={0} aria-valuemax={3} aria-valuenow={step}>
                {[1, 2, 3].map((segment) => (
                  <span
                    className={`signup-progress-segment${step > segment ? ' is-complete' : step === segment ? ' is-active' : ''}`}
                    key={segment}
                  >
                    <i />
                  </span>
                ))}
              </div>
            </div>

            <form className="signup-form" onSubmit={handleSubmit} noValidate aria-labelledby="signup-step-title">
              <div className={`signup-step${isShaking ? ' signup-step--invalid' : ''}`} key={`${step}-${panelVersion}`}>
                <section className={`signup-step-panel signup-step-panel--${direction}`} aria-labelledby="signup-step-title">
                  <div className="signup-step-heading">
                    <h1 id="signup-step-title">{title}</h1>
                    <p>{description}</p>
                  </div>

                  {step === 1 && (
                    <div className="signup-fields">
                      <SignupField
                        id="restaurant-name"
                        name="restaurantName"
                        label="Restaurant name"
                        value={formData.restaurantName}
                        placeholder="e.g. Savanna Table"
                        autoComplete="organization"
                        required
                        error={fieldErrors.restaurantName}
                        onChange={(event) => updateField('restaurantName', event.currentTarget.value)}
                      />
                      <SignupField
                        id="business-type"
                        name="businessType"
                        label="Business type / cuisine"
                        value={formData.businessType}
                        placeholder="e.g. Contemporary African"
                        autoComplete="organization-title"
                        required
                        error={fieldErrors.businessType}
                        onChange={(event) => updateField('businessType', event.currentTarget.value)}
                      />
                      <SignupField
                        id="restaurant-city"
                        name="city"
                        label="City / location"
                        value={formData.city}
                        placeholder="e.g. Kampala"
                        autoComplete="address-level2"
                        required
                        error={fieldErrors.city}
                        onChange={(event) => updateField('city', event.currentTarget.value)}
                      />
                      <GoogleMapPicker
                        address={formData.city}
                        latitude={formData.latitude}
                        longitude={formData.longitude}
                        onChange={(next) => {
                          setFormData((current) => ({
                            ...current,
                            ...(next.address !== undefined ? { city: next.address } : {}),
                            latitude: next.latitude,
                            longitude: next.longitude,
                          }))
                          if (next.address !== undefined) {
                            setFieldErrors((current) => {
                              if (!current.city) return current
                              const updated = { ...current }
                              delete updated.city
                              return updated
                            })
                          }
                        }}
                      />
                    </div>
                  )}

                  {step === 2 && (
                    <div className="signup-fields">
                      <SignupField
                        id="owner-name"
                        name="fullName"
                        label="Your full name"
                        value={formData.fullName}
                        placeholder="e.g. Jane Doe"
                        autoComplete="name"
                        required
                        error={fieldErrors.fullName}
                        onChange={(event) => updateField('fullName', event.currentTarget.value)}
                      />
                      <SignupField
                        id="owner-phone"
                        name="phone"
                        label="Contact phone"
                        type="tel"
                        value={formData.phone}
                        placeholder="+256 700 000 000"
                        autoComplete="tel"
                        error={fieldErrors.phone}
                        onChange={(event) => updateField('phone', event.currentTarget.value)}
                      />
                      <SignupField
                        id="owner-email"
                        name="email"
                        label="Email"
                        type="email"
                        value={formData.email}
                        placeholder="you@restaurant.com"
                        autoComplete="email"
                        required
                        error={fieldErrors.email}
                        onChange={(event) => updateField('email', event.currentTarget.value)}
                      />
                    </div>
                  )}

                  {step === 3 && (
                    <div className="signup-fields">
                      <div className={`signup-field signup-password-field${fieldErrors.password ? ' has-error' : ''}`}>
                        <label htmlFor="signup-password">Password<span className="signup-required" aria-hidden="true"> *</span></label>
                        <div className={`signup-password-wrap${fieldErrors.password ? ' has-error' : ''}`}>
                          <input
                            id="signup-password"
                            name="password"
                            type={passwordVisible ? 'text' : 'password'}
                            value={formData.password}
                            onChange={(event) => updateField('password', event.currentTarget.value)}
                            placeholder="Create a password"
                            autoComplete="new-password"
                            minLength={6}
                            required
                            aria-invalid={Boolean(fieldErrors.password)}
                            aria-describedby={fieldErrors.password ? 'signup-password-error signup-password-strength' : 'signup-password-strength'}
                          />
                          <PasswordVisibilityToggle
                            visible={passwordVisible}
                            onToggle={() => setPasswordVisible((visible) => !visible)}
                          />
                        </div>
                        {fieldErrors.password && <span className="signup-field-error" id="signup-password-error" role="alert">{fieldErrors.password}</span>}
                        <div className={`signup-password-strength signup-password-strength--${passwordStrength.tone}`} id="signup-password-strength">
                          <div className="signup-strength-copy">
                            <span>Password strength</span>
                            <strong aria-live="polite">{passwordStrength.label}</strong>
                          </div>
                          <div className="signup-strength-meter" role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={4} aria-valuenow={passwordStrength.score} aria-valuetext={passwordStrength.label}>
                            {[1, 2, 3, 4].map((segment) => (
                              <span className={passwordStrength.score >= segment ? 'is-filled' : ''} key={segment} />
                            ))}
                          </div>
                        </div>
                      </div>

                      <SignupField
                        id="signup-confirm-password"
                        name="confirmPassword"
                        label="Confirm password"
                        type="password"
                        value={formData.confirmPassword}
                        placeholder="Enter your password again"
                        autoComplete="new-password"
                        required
                        error={fieldErrors.confirmPassword}
                        onChange={(event) => updateField('confirmPassword', event.currentTarget.value)}
                      />

                      <div className={`signup-terms-field${fieldErrors.acceptedTerms ? ' has-error' : ''}`}>
                        <label className="signup-terms">
                          <span className="signup-checkbox-control">
                            <input
                              className="signup-control signup-terms-input"
                              type="checkbox"
                              checked={formData.acceptedTerms}
                              onChange={(event) => updateField('acceptedTerms', event.currentTarget.checked)}
                              required
                              aria-invalid={Boolean(fieldErrors.acceptedTerms)}
                              aria-describedby={fieldErrors.acceptedTerms ? 'signup-terms-error' : undefined}
                            />
                            <span className="signup-checkbox-visual" aria-hidden="true">
                              <svg viewBox="0 0 16 16" focusable="false">
                                <path d="m3.25 8.25 3.1 3.1 6.4-6.7" />
                              </svg>
                            </span>
                          </span>
                          <span className="signup-terms-copy">
                            I agree to the Terms of Service &amp;{' '}
                            <span className="signup-terms-final">Privacy Policy.<span className="signup-required" aria-hidden="true"> *</span></span>
                          </span>
                        </label>
                        {fieldErrors.acceptedTerms && <span className="signup-field-error" id="signup-terms-error" role="alert">{fieldErrors.acceptedTerms}</span>}
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {requestError && <p className="signup-request-error" role="alert">{requestError}</p>}

              <div className={`signup-actions${step === 1 ? ' signup-actions--single' : ''}`}>
                {step > 1 && (
                  <button className="signup-control signup-button signup-button--secondary signup-back-button" type="button" onClick={handleBack}>
                    <span className="signup-back-arrow" aria-hidden="true">←</span> Back
                  </button>
                )}
                <button className="signup-control signup-button signup-button--primary" type="submit" disabled={loading} aria-busy={loading}>
                  {loading ? (
                    <>
                      <span className="signup-spinner" aria-hidden="true" />
                      <span>Creating your restaurant...</span>
                    </>
                  ) : step === 3 ? (
                    <span>Create restaurant account</span>
                  ) : (
                    <>
                      <span>Continue</span>
                      <span className="signup-button-arrow" aria-hidden="true">→</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {step === 1 && (
              <div className="signup-oauth-block">
                <div className="signup-oauth-divider" role="separator" aria-label="or">
                  <span>or</span>
                </div>
                <button
                  className="signup-control signup-oauth-button"
                  type="button"
                  onClick={handleGoogleSignup}
                  disabled={loading || googleLoading}
                  aria-busy={googleLoading}
                >
                  {googleLoading ? (
                    <>
                      <span className="signup-spinner" aria-hidden="true" />
                      <span>Connecting to Google...</span>
                    </>
                  ) : (
                    <>
                      <svg className="signup-oauth-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                      </svg>
                      <span>Continue with Google</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <p className="signup-footer">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </>
        )}
      </section>
    </main>
  )
}
