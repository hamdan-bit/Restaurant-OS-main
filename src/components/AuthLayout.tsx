import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import '../pages/Auth.css'
import './AuthLayout.css'

const BACKDROP_IMAGES = [
  '/images/auth-kitchen-pass.jpg',
  '/images/auth-table-service.jpg',
  '/images/auth-dining-room.jpg',
]

type Props = { label: string; children: ReactNode; signup?: boolean; invitation?: boolean }

export default function AuthLayout({ label, children, signup, invitation }: Props) {
  const brand = signup ? 'signup-brand' : 'login-brand'
  return (
    <main className={signup ? 'signup-page' : 'login-page'}>
      <div className="auth-video-backdrop" aria-hidden="true">
        {BACKDROP_IMAGES.map((src, index) => (
          <div
            key={src}
            className={`auth-backdrop-slide auth-backdrop-slide--${index + 1}`}
            style={{ backgroundImage: `url(${src})` }}
          />
        ))}
      </div>
      <section className={signup ? 'signup-card' : 'login-surface'} aria-label={label}>
        <Link className={brand} to={invitation ? '/dashboard' : '/'} aria-label={invitation ? 'FairPrice dashboard' : 'FairPrice Restaurant OS home'}>
          <span className={`${brand}-mark`} aria-hidden="true">F</span>
          <span className={`${brand}-name`}>FairPrice <small>Restaurant OS</small></span>
        </Link>
        {children}
      </section>
    </main>
  )
}
