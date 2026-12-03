import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Form, Message } from 'semantic-ui-react'
import PasswordVisibilityToggle from '../components/PasswordVisibilityToggle'
import { useAuth } from '../contexts/AuthContext'
import { createAndSubmitRegistrationApplication } from '../lib/data-services'
import './Auth.css'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { signIn } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const { error } = await signIn(email, password)

    if (error) {
      setError(error.message)
      setLoading(false)
    } else {
      const draft = localStorage.getItem('fairprice-registration-draft')
      if (draft) {
        try {
          const parsed = JSON.parse(draft) as {
            business_name: string
            public_slug: string
            owner_name: string
            contact_email: string
            contact_phone: string | null
          }
          await createAndSubmitRegistrationApplication(parsed)
          localStorage.removeItem('fairprice-registration-draft')
        } catch (registrationError: unknown) {
          setError(registrationError instanceof Error ? registrationError.message : 'Account created, but registration could not be submitted.')
          setLoading(false)
          return
        }
      }
      navigate('/dashboard', { replace: true })
    }
  }

  return (
    <div className="auth-container">
      <div className="auth-card">
        <Link className="auth-brand" to="/" aria-label="FairPrice Restaurant OS home">
          <span className="auth-brand-mark" aria-hidden="true">F</span>
          <span className="auth-brand-name">FairPrice <small>Restaurant OS</small></span>
        </Link>

        <h1>Welcome back</h1>
        <p className="auth-subtitle">Sign in to Restaurant OS</p>

        {error && <Message className="auth-error" negative role="alert">{error}</Message>}

        <Form onSubmit={handleSubmit} className="auth-form">
          <Form.Field>
            <label htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
              required
              autoComplete="email"
            />
          </Form.Field>

          <Form.Field className="auth-password-field">
            <label htmlFor="password">Password</label>
            <div className="auth-password-wrap">
              <input
                id="password"
                name="password"
                type={passwordVisible ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
                required
                minLength={6}
                autoComplete="current-password"
              />
              <PasswordVisibilityToggle
                visible={passwordVisible}
                onToggle={() => setPasswordVisible((visible) => !visible)}
              />
            </div>
          </Form.Field>

          <Button primary type="submit" className="auth-button" disabled={loading} loading={loading} aria-busy={loading}>
            {loading ? 'Signing in…' : 'Sign In'}
          </Button>
        </Form>

        <p className="auth-footer">
          Don't have an account? <Link to="/signup">Sign up</Link>
        </p>
      </div>
    </div>
  )
}
