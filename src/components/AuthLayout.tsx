import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import '../pages/Auth.css'
import './AuthLayout.css'

type Props = { label: string; children: ReactNode; signup?: boolean; invitation?: boolean }

export default function AuthLayout({ label, children, signup, invitation }: Props) {
  return (
    <main className={`auth-split ${signup ? 'signup-page' : 'login-page'}`}>
      <div className="auth-photo" aria-hidden="true">
        <img src="/images/auth-table-service.jpg" alt="" fetchPriority="high" />
      </div>
      <section className={signup ? 'signup-card' : 'login-surface'} aria-label={label}>
        <Link className="login-brand" to={invitation ? '/dashboard' : '/'} aria-label={invitation ? 'FairPrice dashboard' : 'FairPrice Restaurant OS home'}>
          <span className="login-brand-mark" aria-hidden="true">F</span>
          <span className="login-brand-name">FairPrice <small>Restaurant OS</small></span>
        </Link>
        {children}
      </section>
    </main>
  )
}
