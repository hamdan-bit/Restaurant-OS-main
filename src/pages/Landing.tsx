import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, BarChart3, Check, ChefHat, CircleCheck, ClipboardList, QrCode, Users, Utensils } from 'lucide-react'
import './Landing.css'

const features = [
  { icon: QrCode, title: 'Digital menus & QR ordering', description: 'Publish menus, organize categories, and let guests order from their table or remotely.' },
  { icon: ChefHat, title: 'Kitchen and floor operations', description: 'Give your team a shared view of incoming orders, preparation, handoffs and table activity.' },
  { icon: BarChart3, title: 'Owner reporting', description: 'Review recorded orders, payments and menu performance with the data available to your workspace.' },
  { icon: Users, title: 'Staff and workspace access', description: 'Invite managers, assign existing access presets, and keep restaurant work separate from platform administration.' },
]

export default function Landing() {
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
            <a href="#features">Features</a>
            <a href="#workflow">Workflow</a>
            <a href="#pricing">Pricing</a>
          </div>
          <div className="landing-nav-actions">
            <Link className="landing-signin" to="/login">Sign in</Link>
            <Link className="landing-primary-cta" to="/signup">Get started <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </nav>
      </header>
      <main id="landing-main" className="landing-main">
        <section className="landing-hero" aria-labelledby="landing-hero-title">
          <div className="landing-copy">
            <p className="landing-kicker">Restaurant management software</p>
            <h1 id="landing-hero-title">Run your restaurant.<br /><em>Serve your guests.</em></h1>
            <p className="landing-intro">Manage digital menus, table orders, kitchen service, staff access and reports from one connected FairPrice workspace.</p>
            <div className="landing-hero-actions">
              <Link to="/signup" className="landing-primary-cta">Register your restaurant <ArrowRight size={18} aria-hidden="true" /></Link>
              <a className="landing-secondary-cta" href="#workflow">See how it works</a>
            </div>
            <p className="landing-approval-note"><CircleCheck size={18} aria-hidden="true" /> Restaurant registration is subject to platform approval.</p>
          </div>
          <figure className="landing-hero-visual">
            <img src="/images/auth-table-service.jpg" alt="Restaurant staff preparing a table for service" width={1000} height={790} fetchPriority="high" />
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
        <section className="landing-features" id="features" aria-labelledby="features-title">
          <div className="landing-section-heading"><h2 id="features-title">Tools for every part of service</h2><p>Built around the work your restaurant already does.</p></div>
          <div className="landing-feature-grid">
            {features.map(({ icon: Icon, title, description }) => <article className="landing-feature-card" key={title}><span className="landing-feature-icon"><Icon size={24} aria-hidden="true" /></span><h3>{title}</h3><p>{description}</p></article>)}
          </div>
        </section>
        <section className="landing-workflow" id="workflow" aria-labelledby="workflow-title">
          <div className="landing-section-heading"><h2 id="workflow-title">From registration to service</h2><p>Set up your restaurant with the existing FairPrice onboarding process.</p></div>
          <ol className="landing-steps">
            <li><BookOpen size={25} aria-hidden="true" /><h3>Create an account</h3><p>Sign up, verify your email and submit your restaurant details.</p></li>
            <li><ClipboardList size={25} aria-hidden="true" /><h3>Application review</h3><p>The platform team reviews your application and confirms the available plan.</p></li>
            <li><Check size={25} aria-hidden="true" /><h3>Set up your workspace</h3><p>Once approved, configure your menu, tables and staff access.</p></li>
          </ol>
        </section>
        <section className="landing-pricing" id="pricing" aria-labelledby="pricing-title">
          <div><h2 id="pricing-title">Plans and onboarding</h2><p>Plan availability, pricing and billing details are confirmed during restaurant onboarding. No public price is quoted here.</p></div>
          <Link className="landing-primary-cta" to="/signup">Start registration <ArrowRight size={18} aria-hidden="true" /></Link>
        </section>
      </main>
      <footer className="landing-footer"><span>FairPrice Restaurant OS</span><Link to="/login">Sign in to your workspace</Link></footer>
    </div>
  )
}
