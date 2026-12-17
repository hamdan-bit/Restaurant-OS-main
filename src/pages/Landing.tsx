import { useEffect, useRef, useState } from 'react'
import FoodLoader from '../components/FoodLoader'
import { useLandingMotion } from '../internal/hooks/useLandingMotion'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, BarChart3, Check, ChefHat, CircleCheck, ClipboardList, QrCode, Users, Utensils } from 'lucide-react'
import './Landing.css'

const features = [
  { icon: QrCode, title: 'Digital menus & QR ordering', description: 'Publish menus and accept table or remote orders.' },
  { icon: ChefHat, title: 'Kitchen and floor operations', description: 'Track orders, kitchen prep and table service.' },
  { icon: BarChart3, title: 'Owner reporting', description: 'Review available sales, payment and menu records.' },
  { icon: Users, title: 'Staff and workspace access', description: 'Invite managers and assign the right access.' },
]

export default function Landing() {
  const [imagePending, setImagePending] = useState(true)
  const { active, anchor } = useLandingMotion()
  const content = useRef<HTMLElement>(null)
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches || !('IntersectionObserver' in window)) return
    const animations = new Set<Animation>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        observer.unobserve(entry.target)
        // Content starts visible. Scrolling never waits for a reveal.
        if (!motion.matches) {
          const animation = entry.target.animate(
            [{ opacity: .8, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
            { duration: 360, easing: 'cubic-bezier(.2, 0, 0, 1)' },
          )
          animations.add(animation)
          animation.finished.then(() => animations.delete(animation), () => animations.delete(animation))
        }
      }
    }, { threshold: .12 })
    content.current?.querySelectorAll('[data-scroll-reveal]').forEach(element => observer.observe(element))
    const cancel = () => { observer.disconnect(); animations.forEach(animation => animation.cancel()); animations.clear() }
    motion.addEventListener('change', cancel)
    return () => { cancel(); motion.removeEventListener('change', cancel) }
  }, [])
  return (
    <div className="landing-page">
      <a className="landing-skip" href="#landing-main">Skip to content</a>
      <header className="landing-header">
        <nav className="landing-nav" aria-label="Main navigation">
          <Link className="landing-brand" to="/" aria-label="FairPrice Restaurant OS home">
            <span className="landing-brand-mark" aria-hidden="true">F</span>
            <span>FairPrice <small>Restaurant OS</small></span>
          </Link>
          <div className="landing-nav-links">
            <a href="#features" aria-current={active === 'features' ? 'location' : undefined} onClick={event => anchor(event, 'features')}>Features</a>
            <a href="#workflow" aria-current={active === 'workflow' ? 'location' : undefined} onClick={event => anchor(event, 'workflow')}>Workflow</a>
            <a href="#pricing" aria-current={active === 'pricing' ? 'location' : undefined} onClick={event => anchor(event, 'pricing')}>Pricing</a>
            <Link to="/docs">Documentation</Link>
          </div>
          <div className="landing-nav-actions">
            <Link className="landing-signin" to="/login">Sign in</Link>
            <Link className="landing-primary-cta" to="/signup">Get started <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </nav>
      </header>
      <main id="landing-main" className="landing-main" ref={content}>
        <section className="landing-hero" aria-labelledby="landing-hero-title">
          <div className="landing-copy">
            
            <h1 id="landing-hero-title">Run your restaurant.<br /><em>Serve your guests.</em></h1>
            <p className="landing-intro">Menus, orders, kitchen service, staff and reports — in one place.</p>
            <div className="landing-hero-actions">
              <Link to="/signup" className="landing-primary-cta">Register your restaurant <ArrowRight size={18} aria-hidden="true" /></Link>
              <a className="landing-secondary-cta" href="#workflow" onClick={event => anchor(event, 'workflow')}>See how it works</a>
            </div>
            <p className="landing-approval-note"><CircleCheck size={18} aria-hidden="true" /> Restaurant registration requires approval.</p>
          </div>
          <figure className="landing-hero-visual">
            <div className="landing-image-frame" data-loading={imagePending} aria-busy={imagePending}>
              <img src="/images/auth-table-service.jpg" alt="Restaurant staff preparing a table for service" width={1000} height={790} fetchPriority="high" onLoad={() => setImagePending(false)} onError={() => setImagePending(false)} />
              {imagePending && <span className="landing-image-loading" role="status" aria-label="Loading restaurant image"><FoodLoader /></span>}
            </div>
            <figcaption className="landing-example">
              <div className="landing-example-head"><span><Utensils size={17} aria-hidden="true" /> Service workflow</span><small>Illustrative example</small></div>
              <div className="landing-example-flow">
                <span><ClipboardList size={21} aria-hidden="true" /><b>Order received</b></span>
                <ArrowRight size={16} aria-hidden="true" />
                <span><ChefHat size={21} aria-hidden="true" /><b>Preparing</b></span>
                <ArrowRight size={16} aria-hidden="true" />
                <span><CircleCheck size={21} aria-hidden="true" /><b>Ready</b></span>
              </div>
            </figcaption>
          </figure>
        </section>
        <section className="landing-features" data-scroll-reveal id="features" aria-labelledby="features-title">
          <div className="landing-section-heading"><h2 id="features-title" tabIndex={-1}>Tools for every part of service</h2></div>
          <div className="landing-feature-grid">
            {features.map(({ icon: Icon, title, description }) => <article className="landing-feature-card" key={title}><span className="landing-feature-icon"><Icon size={24} aria-hidden="true" /></span><h3>{title}</h3><p>{description}</p></article>)}
          </div>
        </section>
        <section className="landing-workflow" data-scroll-reveal id="workflow" aria-labelledby="workflow-title">
          <div className="landing-section-heading"><h2 id="workflow-title" tabIndex={-1}>From registration to service</h2></div>
          <ol className="landing-steps">
            <li><BookOpen size={25} aria-hidden="true" /><h3>Create an account</h3><p>Sign up, verify your email, and register.</p></li>
            <li><ClipboardList size={25} aria-hidden="true" /><h3>Application review</h3><p>We review your application and available plan.</p></li>
            <li><Check size={25} aria-hidden="true" /><h3>Set up your workspace</h3><p>After approval, set up your menu, tables and staff.</p></li>
          </ol>
        </section>
        <section className="landing-pricing" data-scroll-reveal id="pricing" aria-labelledby="pricing-title">
          <div><h2 id="pricing-title" tabIndex={-1}>Plans and onboarding</h2><p>We confirm available plans and pricing during onboarding.</p></div>
          <Link className="landing-primary-cta" to="/signup">Start registration <ArrowRight size={18} aria-hidden="true" /></Link>
        </section>
      </main>
      <footer className="landing-footer"><span>FairPrice Restaurant OS</span><Link to="/login">Sign in to your workspace</Link></footer>
    </div>
  )
}
