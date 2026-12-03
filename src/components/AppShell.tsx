import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { Button, Icon } from 'semantic-ui-react'
import { useAuth } from '../contexts/AuthContext'
import { listMyRestaurants } from '../lib/data-services'
import { supabase } from '../lib/supabase'
import './AppShell.css'

export type AppRole = 'owner' | 'manager' | 'platform'

type NavItem = { label: string; to: string; action?: boolean }
type NavGroup = { label: string; items: NavItem[] }

const navigation: Record<AppRole, NavItem[]> = {
  owner: [
    { label: 'Overview', to: '/owner' },
    { label: 'Orders & Customers', to: '/owner/orders' },
    { label: 'Menu & Categories', to: '/owner/menu' },
    { label: 'Tables & Seats', to: '/owner/tables' },
    { label: 'QR Codes', to: '/owner/qr-codes' },
    { label: 'Staff & Managers', to: '/owner/staff' },
    { label: 'Payments', to: '/owner/payments' },
    { label: 'Sales Reports', to: '/owner/reports' },
    { label: 'Subscription & Billing', to: '/owner/billing' },
    { label: 'Settings', to: '/owner/settings' },
  ],
  manager: [
    { label: 'Operations Overview', to: '/manager' },
    { label: 'Incoming Orders', to: '/manager/orders/incoming' },
    { label: 'Active Orders', to: '/manager/orders/active' },
    { label: 'Order History', to: '/manager/orders/history' },
    { label: 'Kitchen Coordination', to: '/manager/kitchen' },
    { label: 'Ready to Serve', to: '/manager/ready' },
    { label: 'Table & Seat Monitor', to: '/manager/tables' },
    { label: 'Payment Recording', to: '/manager/payments' },
    { label: 'Customer Lookup', to: '/manager/customers' },
    { label: 'My Account', to: '/manager/account' },
  ],
  platform: [
    { label: 'Platform Overview', to: '/platform' },
    { label: 'Registration Approvals', to: '/platform/registrations' },
    { label: 'Tenant Accounts', to: '/platform/tenants' },
    { label: 'Subscription Plans', to: '/platform/plans' },
    { label: 'Subscriptions', to: '/platform/subscriptions' },
    { label: 'Billing & Revenue', to: '/platform/billing' },
    { label: 'Platform Users', to: '/platform/users' },
    { label: 'Support', to: '/platform/support' },
    { label: 'System Health', to: '/platform/health' },
    { label: 'Security & Audit', to: '/platform/audit' },
  ],
}

const roleLabels: Record<AppRole, string> = {
  owner: 'Restaurant Owner',
  manager: 'Restaurant Manager',
  platform: 'Platform Administrator',
}

const navigationGroups: Record<AppRole, NavGroup[]> = {
  owner: [
    { label: 'Workspace', items: navigation.owner.slice(0, 1) },
    { label: 'Service', items: navigation.owner.slice(1, 3) },
    { label: 'Dining room', items: navigation.owner.slice(3, 5) },
    { label: 'Team & finance', items: navigation.owner.slice(5, 8) },
    { label: 'Account', items: navigation.owner.slice(8) },
  ],
  manager: [
    { label: 'Shift', items: navigation.manager.slice(0, 4) },
    { label: 'Kitchen & floor', items: navigation.manager.slice(4, 7) },
    { label: 'Guests & payments', items: navigation.manager.slice(7, 9) },
    { label: 'Account', items: navigation.manager.slice(9) },
  ],
  platform: [
    { label: 'Workspace', items: navigation.platform.slice(0, 3) },
    { label: 'Revenue', items: navigation.platform.slice(3, 6) },
    { label: 'Platform', items: navigation.platform.slice(6) },
  ],
}

function displayName(user: User | null) {
  const fullName = user?.user_metadata.full_name
  if (typeof fullName === 'string' && fullName.trim()) return fullName.trim()

  const name = user?.user_metadata.name
  if (typeof name === 'string' && name.trim()) return name.trim()

  return user?.email?.split('@')[0] ?? 'Your profile'
}

function initials(name: string) {
  return name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'FP'
}

export default function AppShell({
  role = 'owner',
  workspaceName = 'Restaurant workspace',
  workspaceLocation = 'Your workspace',
  children,
}: {
  role?: AppRole
  workspaceName?: string
  workspaceLocation?: string
  children: ReactNode
}) {
  const [stableWorkspaceName] = useState(() => {
    const stored = window.localStorage.getItem('fairprice-workspace-name')
    return stored || workspaceName
  })
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const stored = window.localStorage.getItem('fairprice-theme')
    return stored === 'dark' ? 'dark' : 'light'
  })
  const [profileOpen, setProfileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [actionCount, setActionCount] = useState(0)
  const { user, signOut } = useAuth()
  const { pathname } = useLocation()
  const sidebarRef = useRef<HTMLElement>(null)
  const menuToggleRef = useRef<HTMLButtonElement>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const profileButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!mobileNavOpen) return
    const menuToggle = menuToggleRef.current
    const closeOnEscape = (event: KeyboardEvent) => {
      const sidebar = sidebarRef.current
      if (!sidebar) return

      if (event.key === 'Escape') {
        setMobileNavOpen(false)
        menuToggle?.focus()
        return
      }

      if (event.key !== 'Tab') return
      const focusable = sidebar.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)')
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) return

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    sidebarRef.current?.querySelector<HTMLElement>('a[href]')?.focus()
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      menuToggle?.focus()
    }
  }, [mobileNavOpen])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    if (!profileOpen) return

    const closeProfileMenu = (event: PointerEvent) => {
      if (!profileMenuRef.current?.contains(event.target as Node)) {
        setProfileOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false)
        profileButtonRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', closeProfileMenu)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeProfileMenu)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [profileOpen])

  useEffect(() => {
    if (workspaceName !== 'Restaurant workspace') {
      window.localStorage.setItem('fairprice-workspace-name', workspaceName)
    }
  }, [workspaceName])

  useEffect(() => {
    let active = true
    const loadActions = async () => {
      if (role === 'platform') {
        const { count } = await supabase.from('registration_applications').select('id', { count: 'exact', head: true }).eq('status', 'PENDING_APPROVAL')
        if (active) setActionCount(count ?? 0)
        return
      }
      const restaurants = await listMyRestaurants()
      const restaurant = restaurants[0]
      if (!restaurant) return
      const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('restaurant_id', restaurant.id).is('read_at', null)
      if (active) setActionCount(count ?? 0)
    }
    loadActions().catch(() => { if (active) setActionCount(0) })
    return () => { active = false }
  }, [role])

  const handleSignOut = async () => {
    setSigningOut(true)
    setSignOutError(null)
    try {
      await signOut()
      window.location.replace('/')
    } catch (reason: unknown) {
      setSignOutError(reason instanceof Error ? reason.message : 'Unable to sign out. Please try again.')
      setSigningOut(false)
    }
  }

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    window.localStorage.setItem('fairprice-theme', next)
    document.documentElement.dataset.theme = next
  }
  const displayWorkspaceName = workspaceName === 'Restaurant workspace' ? stableWorkspaceName : workspaceName
  const accountName = displayName(user)
  const workspacePath = role === 'platform' ? '/platform' : `/${role}`
  const currentPageLabel = [...navigation[role]]
    .sort((first, second) => second.to.length - first.to.length)
    .find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))?.label ?? roleLabels[role]

  return (
    <div className="app-shell">
      <aside
        ref={sidebarRef}
        className={`app-sidebar${mobileNavOpen ? ' is-open' : ''}`}
        id="workspace-navigation"
        role={mobileNavOpen ? 'dialog' : undefined}
        aria-modal={mobileNavOpen || undefined}
        aria-label={mobileNavOpen ? 'Workspace navigation' : undefined}
      >
        <div className="sidebar-header">
          <Link className="shell-brand" to="/" aria-label="FairPrice Restaurant OS home">
            <span className="brand-mark">F</span>
            <span><strong>FairPrice</strong><small>Restaurant OS</small></span>
          </Link>
          <Link className="workspace-switcher" to={workspacePath}>
            <span className="workspace-avatar">{displayWorkspaceName.slice(0, 2).toUpperCase()}</span>
            <span className="workspace-copy"><strong>{displayWorkspaceName}</strong><small>{workspaceLocation}</small></span>
            <span className="workspace-chevron" aria-hidden="true">⌄</span>
          </Link>
        </div>
        <nav className="shell-nav" aria-label={`${roleLabels[role]} navigation`}>
          {navigationGroups[role].map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-group-label">{group.label}</span>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === `/${role}`}
                  onClick={() => setMobileNavOpen(false)}
                >
                  <span className="nav-indicator" aria-hidden="true" />
                  <span className="nav-label">{item.label}</span>
                  {(role === 'platform' && item.to === '/platform/registrations' || role !== 'platform' && item.to.includes('orders')) && actionCount > 0 && (
                    <b className="nav-badge">{actionCount > 9 ? '9+' : actionCount}</b>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <span className="sidebar-status"><i aria-hidden="true" />Workspace active</span>
        </div>
      </aside>
      {mobileNavOpen && <button className="shell-scrim" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <div className="shell-main">
        <header className="shell-topbar">
          <div className="shell-topbar-leading">
            <button
              className="ui button menu-toggle"
              ref={menuToggleRef}
              type="button"
              aria-expanded={mobileNavOpen}
              aria-controls="workspace-navigation"
              aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
              onClick={() => setMobileNavOpen((open) => !open)}
            >
              <Icon name={mobileNavOpen ? 'close' : 'bars'} aria-hidden="true" />
            </button>
            <div className="topbar-context">
              <span>{displayWorkspaceName}</span>
              <strong>{currentPageLabel}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <Button basic className="topbar-account" type="button" onClick={toggleTheme}>
              <Icon name={theme === 'light' ? 'moon' : 'sun'} aria-hidden="true" />
              {theme === 'light' ? 'Dark mode' : 'Light mode'}
            </Button>
            <div className="shell-user-menu" ref={profileMenuRef}>
              <button
                ref={profileButtonRef}
                className="ui basic button shell-user"
                type="button"
                onClick={() => {
                  setSignOutError(null)
                  setProfileOpen((open) => !open)
                }}
                aria-expanded={profileOpen}
                aria-label={`Profile for ${accountName}`}
              >
                <span className="user-avatar">{initials(accountName)}</span>
                <span className="shell-user-details">
                  <strong>{accountName}</strong>
                  <small>{roleLabels[role]}</small>
                </span>
                <span className="profile-chevron" aria-hidden="true">⌄</span>
              </button>
              {profileOpen && (
                <section className="profile-menu" aria-label="Profile details">
                  <small>Profile</small>
                  <strong>{accountName}</strong>
                  <span>{user?.email ?? 'Email unavailable'}</span>
                  <span className="profile-role">{roleLabels[role]}</span>
                  {signOutError && <p className="profile-error" role="alert">{signOutError}</p>}
                  <Button primary type="button" onClick={handleSignOut} disabled={signingOut} loading={signingOut}>
                    {signingOut ? 'Signing out…' : 'Sign out'}
                  </Button>
                </section>
              )}
            </div>
          </div>
        </header>
        <main className="shell-content">{children}</main>
      </div>
    </div>
  )
}
