import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, ClipboardList, MapPin, Store, UserRound, ChevronDown } from 'lucide-react'
import AppShell from '../components/AppShell'
import GoogleMapPicker from '../components/GoogleMapPicker'
import { useAuth } from '../contexts/AuthContext'
import { createAndSubmitRegistrationApplication } from '../lib/data-services'
import './Onboarding.css'

export default function RegistrationPage() {
  const [businessName, setBusinessName] = useState('')
  const [publicSlug, setPublicSlug] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [address, setAddress] = useState('')
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [showMap, setShowMap] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const pending = useRef(false)
  const navigate = useNavigate()
  const { user } = useAuth()

  const requiredComplete = Boolean(businessName.trim() && publicSlug.trim() && ownerName.trim())
  const publicPath = '/r/' + (publicSlug || 'your-restaurant')
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending.current) return
    setError(null)
    if (!requiredComplete) {
      setError('Enter the restaurant name, public URL slug and owner name.')
      return
    }
    pending.current = true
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
      pending.current = false
      setLoading(false)
    }
  }

  return (
    <AppShell>
      <section className="fp-onboarding">
        <header className="fp-onboarding-header">
          <Link to="/dashboard" className="fp-onboarding-back">← Back to dashboard</Link>
          <h1>Register your restaurant</h1>
          <p>Submit your restaurant details for platform review. These details do not activate your workspace automatically.</p>
        </header>
        <div className="fp-onboarding-grid">
          <form className="fp-onboarding-form" onSubmit={submit} aria-busy={loading}>
            {error && <div className="fp-onboarding-error" role="alert"><strong>Registration could not be submitted</strong><p>{error}</p><Link to="/dashboard">Check your application status before retrying.</Link></div>}
            <fieldset disabled={loading}>
              <legend><Store size={20} aria-hidden="true" /> Restaurant details</legend>
              <p className="fp-onboarding-hint">Fields marked with * are required.</p>
              <div className="fp-onboarding-fields">
                <label htmlFor="registration-business">Restaurant name *<input id="registration-business" type="text" autoComplete="organization" value={businessName} onChange={e=>setBusinessName(e.target.value)} required /></label>
                <label htmlFor="registration-slug">Public URL slug *<input id="registration-slug" type="text" autoCapitalize="none" spellCheck={false} aria-describedby="registration-slug-hint" value={publicSlug} onChange={e=>setPublicSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} required /></label>
              </div>
              <div id="registration-slug-hint" className="fp-onboarding-hint">Proposed menu address: <code>{publicPath}</code>. This is a preview, not a published menu.</div>
            </fieldset>
            <fieldset disabled={loading}>
              <legend><UserRound size={20} aria-hidden="true" /> Owner and contact</legend>
              <div className="fp-onboarding-fields">
                <label htmlFor="registration-owner">Owner name *<input id="registration-owner" type="text" autoComplete="name" value={ownerName} onChange={e=>setOwnerName(e.target.value)} required /></label>
                <label htmlFor="registration-phone">Contact phone (optional)<input id="registration-phone" type="tel" autoComplete="tel" value={contactPhone} onChange={e=>setContactPhone(e.target.value)} /></label>
                <label className="fp-onboarding-wide" htmlFor="registration-email">Account email<input id="registration-email" type="email" value={user?.email ?? ''} readOnly /></label>
              </div>
            </fieldset>
            <fieldset disabled={loading}>
              <legend><MapPin size={20} aria-hidden="true" /> Location (optional)</legend>
              <label htmlFor="registration-address">Restaurant address / city<input id="registration-address" type="text" autoComplete="street-address" placeholder="e.g. Plot 12, Kampala Road" value={address} onChange={e=>setAddress(e.target.value)} /></label>
              <button type="button" className="fp-onboarding-secondary fp-onboarding-map-toggle" aria-expanded={showMap} aria-controls="registration-map" onClick={()=>setShowMap(v=>!v)}>{showMap ? 'Hide map' : 'Choose a map pin'}<ChevronDown size={16} aria-hidden="true" /></button>
              {(latitude !== null || longitude !== null) && <p className="fp-onboarding-hint">Map coordinates: {latitude ?? 'Not set'}, {longitude ?? 'Not set'}</p>}
              <div id="registration-map" hidden={!showMap}>
                {showMap && <GoogleMapPicker address={address} latitude={latitude} longitude={longitude} onChange={next=>{
                  if (next.address !== undefined) setAddress(next.address)
                  setLatitude(next.latitude)
                  setLongitude(next.longitude)
                }} />}
              </div>
            </fieldset>
            <div className="fp-onboarding-submit">
              <p>Review the details before submitting. The platform makes the approval decision.</p>
              <button className="fp-onboarding-primary" type="submit" disabled={loading}>{loading ? 'Submitting…' : 'Submit for approval'} <ArrowRight size={17} aria-hidden="true" /></button>
            </div>
            {loading && <p role="status" className="fp-onboarding-hint">Submitting your application. Please wait.</p>}
          </form>
          <aside className="fp-onboarding-aside" aria-label="Application summary">
            <section className="fp-onboarding-card">
              <h2>Application summary</h2>
              <dl className="fp-onboarding-summary">
                <div><dt>Restaurant</dt><dd>{businessName.trim() || 'Not entered'}</dd></div>
                <div><dt>Owner</dt><dd>{ownerName.trim() || 'Not entered'}</dd></div>
                <div><dt>Proposed menu URL</dt><dd><code>{publicPath}</code></dd></div>
                <div><dt>Location</dt><dd>{address.trim() || 'Optional'}</dd></div>
              </dl>
              <p className="fp-onboarding-readiness"><CheckCircle2 size={18} aria-hidden="true" /> {requiredComplete ? 'Required details entered' : 'Required details still missing'}</p>
            </section>
            <section className="fp-onboarding-card fp-onboarding-next">
              <ClipboardList size={24} aria-hidden="true" /><h2>What happens next?</h2>
              <ol><li>Submit the restaurant application.</li><li>Platform team reviews the details.</li><li>Check the application status in your dashboard.</li></ol>
            </section>
          </aside>
        </div>
      </section>
    </AppShell>
  )
}
