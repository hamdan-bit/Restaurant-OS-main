import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Form, Message } from 'semantic-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { createAndSubmitRegistrationApplication } from '../lib/data-services'
import './Auth.css'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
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
        <h1>Welcome back</h1>
        <p className="auth-subtitle">Sign in to Restaurant OS</p>

        {error && <Message className="auth-error" negative role="alert">{error}</Message>}

        <Form onSubmit={handleSubmit} className="auth-form">
          <Form.Input
            id="email"
            label="Email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(_, data) => setEmail(String(data.value))}
            required
            autoComplete="email"
          />

          <Form.Input
            id="password"
            label="Password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(_, data) => setPassword(String(data.value))}
            required
            minLength={6}
            autoComplete="current-password"
          />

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
