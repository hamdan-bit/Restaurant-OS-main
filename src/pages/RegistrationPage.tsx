import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Form, Message } from 'semantic-ui-react'
import AppShell from '../components/AppShell'
import GoogleMapPicker from '../components/GoogleMapPicker'
import { useAuth } from '../contexts/AuthContext'
import { createAndSubmitRegistrationApplication } from '../lib/data-services'
import './Auth.css'

export default function RegistrationPage() {
  const [businessName, setBusinessName] = useState('')
  const [publicSlug, setPublicSlug] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [address, setAddress] = useState('')
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()
  const { user } = useAuth()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await createAndSubmitRegistrationApplication({
        business_name: businessName,
        public_slug: publicSlug,
        owner_name: ownerName,
        contact_email: user?.email ?? '',
        contact_phone: contactPhone || null,
        address: address.trim() || null,
        latitude,
        longitude,
      })
      navigate('/dashboard', { replace: true })
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Registration could not be submitted.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AppShell>
      <section className="auth-container">
        <div className="auth-card">
          <Link className="auth-brand" to="/" aria-label="FairPrice Restaurant OS home">
            <span className="auth-brand-mark" aria-hidden="true">F</span>
            <span className="auth-brand-name">FairPrice <small>Restaurant OS</small></span>
          </Link>

          <h1>Register your restaurant</h1>
          <p className="auth-subtitle">Submit your workspace for platform approval.</p>
          {error && <Message className="auth-error" negative role="alert">{error}</Message>}
          <Form onSubmit={submit} className="auth-form">
            <Form.Input
              id="registration-business"
              label="Restaurant name"
              value={businessName}
              onChange={(_, data) => setBusinessName(String(data.value))}
              required
            />
            <Form.Input
              id="registration-slug"
              label="Public URL slug"
              value={publicSlug}
              onChange={(_, data) => setPublicSlug(String(data.value).toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
              required
            />
            <Form.Input
              id="registration-owner"
              label="Owner name"
              value={ownerName}
              onChange={(_, data) => setOwnerName(String(data.value))}
              required
            />
            <Form.Input
              id="registration-phone"
              label="Contact phone"
              type="tel"
              value={contactPhone}
              onChange={(_, data) => setContactPhone(String(data.value))}
            />
            <Form.Input
              id="registration-address"
              label="Restaurant address / city"
              value={address}
              placeholder="e.g. Plot 12, Kampala Road"
              onChange={(_, data) => setAddress(String(data.value))}
            />
            <GoogleMapPicker
              address={address}
              latitude={latitude}
              longitude={longitude}
              onChange={(next) => {
                if (next.address !== undefined) setAddress(next.address)
                setLatitude(next.latitude)
                setLongitude(next.longitude)
              }}
            />
            <Button primary type="submit" className="auth-button" disabled={loading} loading={loading} aria-busy={loading}>
              {loading ? 'Submitting…' : 'Submit for approval'}
            </Button>
          </Form>
        </div>
      </section>
    </AppShell>
  )
}
