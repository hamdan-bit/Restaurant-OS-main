import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Icon } from 'semantic-ui-react'
import './Landing.css'

const highlights = [
  ['01', 'One calm command center', 'Bring orders, menus, tables, payments, and reporting into one focused workspace.'],
  ['02', 'Built for every service', 'Give owners, managers, and platform teams the right view without losing the bigger picture.'],
  ['03', 'Ready for your guests', 'Turn every table into a polished digital ordering experience with QR-powered menus.'],
]

function getPreviewRestaurantName() {
  const draft = window.localStorage.getItem('fairprice-registration-draft')
  if (!draft) return 'your restaurant'

  try {
    const parsed = JSON.parse(draft) as { business_name?: unknown }
    return typeof parsed.business_name === 'string' && parsed.business_name.trim()
      ? parsed.business_name.trim()
      : 'your restaurant'
  } catch {
    return 'your restaurant'
  }
}

export default function Landing() {
  const [previewRestaurantName] = useState(getPreviewRestaurantName)

  return (
    <div className="landing-page">
      <header className="landing-header">
        <nav className="landing-nav" aria-label="Main navigation">
          <Link className="landing-brand" to="/">
            <span>FairPrice <em>Restaurant OS</em></span>
          </Link>
          <div className="landing-nav-links">
            <a href="#features">Features</a>
            <a href="#workflow">Workflow</a>
            <a href="#pricing">Pricing</a>
          </div>
          <div className="landing-nav-actions">
            <Button as={Link} to="/login" className="landing-signin">Sign in</Button>
            <Button as={Link} to="/signup" className="landing-nav-cta">Get started <Icon name="arrow right" /></Button>
          </div>
        </nav>
      </header>

      <main className="landing-main">
        <section className="landing-hero">
          <div className="landing-copy">
            <p className="landing-eyebrow"><span /> The operating system for modern restaurants</p>
            <h1>Make every service feel <i>effortless.</i></h1>
            <p className="landing-intro">
              FairPrice Restaurant OS brings the moving parts of your restaurant together,
              so your team can spend less time managing systems and more time creating memorable experiences.
            </p>
            <div className="landing-hero-actions">
              <Button as={Link} to="/signup" className="landing-primary-cta">Start your restaurant <Icon name="arrow right" /></Button>
              <a className="landing-secondary-cta" href="#workflow">Explore live workflow</a>
            </div>
            <div className="landing-trust"><span aria-hidden="true">✦</span> Designed for ambitious hospitality teams</div>
          </div>
          <div className="landing-visual" id="workflow" aria-label="Restaurant operations dashboard preview">
            <div className="landing-glow" aria-hidden="true" />
            <div className="landing-dashboard-card">
              <div className="preview-top"><span className="preview-logo">fairprice</span><span className="preview-status"><i aria-hidden="true" /> Live service</span></div>
              <div className="preview-heading"><span>Good evening, {previewRestaurantName}</span><strong>Today’s overview</strong></div>
              <div className="preview-metrics">
                <span><small>Revenue today</small><strong>$4,284</strong><em>+18.4%</em></span>
                <span><small>Orders</small><strong>128</strong><em>+12.8%</em></span>
              </div>
              <div className="preview-chart" aria-hidden="true"><span /><span /><span /><span /><span /><span /><span /></div>
              <div className="preview-footer"><span>Service performance</span><b>Excellent</b></div>
            </div>
            <div className="landing-float landing-float-orders"><small>Orders today</small><strong>128</strong><span>+12.8%</span></div>
            <div className="landing-float landing-float-table"><span className="float-check" aria-hidden="true">✓</span><span><small>Table 08</small><strong>Order ready</strong></span></div>
          </div>
        </section>

        <section className="landing-highlights" id="features" aria-labelledby="features-title">
          <div className="landing-section-heading">
            <p className="landing-eyebrow">One connected operation</p>
            <h2 id="features-title">A calmer way to run service.</h2>
          </div>
          <Card.Group itemsPerRow={3} stackable className="landing-highlight-cards">
            {highlights.map(([number, title, description]) => <Card key={number}><Card.Content><span className="highlight-number">{number}</span><Card.Header>{title}</Card.Header><Card.Description>{description}</Card.Description></Card.Content></Card>)}
          </Card.Group>
        </section>

        <section className="landing-pricing" id="pricing" aria-labelledby="pricing-title">
          <div>
            <p className="landing-eyebrow">The right fit for your restaurant</p>
            <h2 id="pricing-title">A thoughtful setup starts with your service.</h2>
            <p>Plan details are confirmed as part of restaurant onboarding, so your workspace is set up for the way your team works.</p>
          </div>
          <Button as={Link} to="/signup" className="landing-secondary-cta">Explore plans <Icon name="arrow right" /></Button>
        </section>
      </main>

      <footer className="landing-footer"><span>FAIRPRICE RESTAURANT OS</span><span>© 2026 · Better service, beautifully managed.</span></footer>
    </div>
  )
}
