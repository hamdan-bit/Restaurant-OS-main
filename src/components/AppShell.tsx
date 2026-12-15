import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { useAuth } from '../contexts/AuthContext'
import { listMyRestaurants, type Restaurant } from '../lib/data-services'
import { supabase } from '../lib/supabase'
import ProfileAvatarManager from './ProfileAvatarManager'
import './AppShell.css'
import WorkspaceTheme from '../internal/theme/WorkspaceTheme'
import GlassSurface from '../internal/components/GlassSurface'
import AppearancePicker from '../internal/components/AppearancePicker'

export type AppRole = 'owner' | 'manager' | 'platform'

type NavItem = { label: string; to: string; action?: boolean }
type NavGroup = { label: string; items: NavItem[] }
type NavIconName = 'layout' | 'check' | 'store' | 'card' | 'repeat' | 'receipt' | 'users' | 'support' | 'activity' | 'shield'

const platformIcons: Record<string, NavIconName> = {
  '/platform': 'layout',
  '/platform/registrations': 'check',
  '/platform/tenants': 'store',
  '/platform/plans': 'card',
  '/platform/subscriptions': 'repeat',
  '/platform/billing': 'receipt',
  '/platform/users': 'users',
  '/platform/support': 'support',
  '/platform/health': 'activity',
  '/platform/audit': 'shield',
}

function navigationIcon(role: AppRole, item: NavItem): NavIconName {
  if (role === 'platform') return platformIcons[item.to] ?? 'layout'
  if (/staff|customers|team|managers/i.test(item.label)) return 'users'
  if (/payments|billing/i.test(item.label)) return 'card'
  if (/orders|history/i.test(item.label)) return 'receipt'
  if (/report|health/i.test(item.label)) return 'activity'
  if (/menu|tables|seats|qr/i.test(item.label)) return 'store'
  if (/settings|account/i.test(item.label)) return 'shield'
  return 'layout'
}

function NavIcon({ name }: { name: NavIconName }) {
  const paths: Record<NavIconName, ReactNode> = {
    layout: <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="5" rx="1" /><rect x="13" y="10" width="8" height="11" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /></>,
    check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    store: <><path d="m3 9 2-6h14l2 6" /><path d="M5 9v12h14V9M9 21v-7h6v7M3 9h18" /></>,
    card: <><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M2.5 10h19M6 15h4" /></>,
    repeat: <><path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" /></>,
    receipt: <><path d="M4 3v18l3-2 3 2 3-2 3 2 3-2 1 1V3l-1 1-3-2-3 2-3-2-3 2-3-1Z" /><path d="M8 9h8M8 13h8" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    support: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3" /><path d="m5.64 5.64 4.24 4.24m4.24 4.24 4.24 4.24m0-12.72-4.24 4.24m-4.24 4.24-4.24 4.24" /></>,
    activity: <><path d="M3 12h4l3-9 4 18 3-9h4" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
  }
  return <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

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

  const ownerName = user?.user_metadata.owner_name
  if (typeof ownerName === 'string' && ownerName.trim()) return ownerName.trim()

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
  children,
}: {
  role?: AppRole
  workspaceName?: string
  workspaceLocation?: string
  children: ReactNode
}) {
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileModalOpen, setProfileModalOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [actionCount, setActionCount] = useState(0)
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null)
  const { user, signOut } = useAuth()
  const { pathname } = useLocation()
  const sidebarRef = useRef<HTMLElement>(null)
  const menuToggleRef = useRef<HTMLButtonElement>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const profileButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!navigationOpen) return
    const menuToggle = menuToggleRef.current
    const closeOnEscape = (event: KeyboardEvent) => {
      const sidebar = sidebarRef.current
      if (!sidebar) return

      if (event.key === 'Escape') {
        setNavigationOpen(false)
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
  }, [navigationOpen])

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
    let active = true
    const loadActions = async () => {
      if (role === 'platform') {
        const { count } = await supabase.from('registration_applications').select('id', { count: 'exact', head: true }).eq('status', 'PENDING_APPROVAL')
        if (active) setActionCount(count ?? 0)
        return
      }
      const restaurants = await listMyRestaurants()
      const currentRestaurant = restaurants[0]
      if (!currentRestaurant) return
      if (active) setRestaurant(currentRestaurant)
      const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('restaurant_id', currentRestaurant.id).is('read_at', null)
      if (active) setActionCount(count ?? 0)
    }
    loadActions().catch(() => { if (active) setActionCount(0) })
    const handleProfileUpdated = (event: Event) => {
      const updated = (event as CustomEvent<Restaurant>).detail
      if (updated) setRestaurant(updated)
    }
    window.addEventListener('restaurant-profile-updated', handleProfileUpdated)
    return () => {
      active = false
      window.removeEventListener('restaurant-profile-updated', handleProfileUpdated)
    }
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

  const accountName = displayName(user)
  const avatarUrl =
    typeof user?.user_metadata.avatar_url === 'string' && user.user_metadata.avatar_url.trim()
      ? user.user_metadata.avatar_url.trim()
      : null
  const currentPageLabel = [...navigation[role]]
    .sort((first, second) => second.to.length - first.to.length)
    .find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))?.label ?? roleLabels[role]

  return (
    <WorkspaceTheme>{appearance => (
    <div className="app-shell">
      <aside
        ref={sidebarRef}
        className={`app-sidebar${navigationOpen ? ' is-open' : ''}`}
        id="workspace-navigation"
        role={navigationOpen ? 'dialog' : undefined}
        aria-modal={navigationOpen || undefined}
        aria-hidden={!navigationOpen}
        aria-label={navigationOpen ? 'Workspace navigation' : undefined}
      >
        <div className="sidebar-header">
          <Link
            className="shell-brand"
            to={role === 'platform' ? '/platform' : `/${role}`}
            aria-label={role !== 'platform' && restaurant ? `${restaurant.name} workspace` : 'FairPrice Restaurant OS home'}
          >
            {role !== 'platform' && restaurant?.logo_url ? (
              <img className="brand-logo" src={restaurant.logo_url} alt={`${restaurant.name} logo`} />
            ) : (
              <span className="brand-mark">
                {role !== 'platform' && restaurant?.name ? restaurant.name.trim()[0]?.toUpperCase() || 'F' : 'F'}
              </span>
            )}
            <span>
              <strong>{role !== 'platform' && restaurant ? restaurant.name : 'FairPrice'}</strong>
              <small>{role !== 'platform' && restaurant ? (role === 'owner' ? 'Owner Workspace' : 'Manager Workspace') : 'Restaurant OS'}</small>
            </span>
          </Link>
          <button className="sidebar-close close-button" type="button" aria-label="Close navigation" onClick={() => setNavigationOpen(false)}>
            <span aria-hidden="true">×</span>
          </button>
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
                  onClick={() => setNavigationOpen(false)}
                >
                  <NavIcon name={navigationIcon(role, item)} />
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
      {navigationOpen && <button className="shell-scrim" type="button" aria-label="Close navigation" onClick={() => setNavigationOpen(false)} />}
      <div className="shell-main">
        <GlassSurface variant="header" className="shell-topbar">
          <div className="shell-topbar-leading">
            <button
              className="ui button menu-toggle"
              ref={menuToggleRef}
              type="button"
              aria-expanded={navigationOpen}
              aria-controls="workspace-navigation"
              aria-label={navigationOpen ? 'Close navigation' : 'Open navigation'}
              onClick={() => setNavigationOpen((open) => !open)}
            >
              <span aria-hidden="true">{navigationOpen ? '×' : '☰'}</span>
            </button>
          </div>
          <div className="topbar-context">
            {role !== 'platform' && restaurant?.logo_url && (
              <img className="topbar-brand-logo" src={restaurant.logo_url} alt={`${restaurant.name} logo`} />
            )}
            <div>
              <span>{role !== 'platform' && restaurant ? restaurant.name : 'RESTAURANT WORKSPACE'}</span>
              <strong>{currentPageLabel}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <AppearancePicker {...appearance} />
            <div className="shell-user-menu" ref={profileMenuRef}>
              <button
                ref={profileButtonRef}
                className="ui button shell-user"
                type="button"
                onClick={() => {
                  setSignOutError(null)
                  setProfileOpen((open) => !open)
                }}
                aria-expanded={profileOpen}
                aria-label={`Profile for ${accountName}`}
              >
                <span className="user-avatar">
                  {avatarUrl ? <img src={avatarUrl} alt={accountName} /> : initials(accountName)}
                </span>
                <span className="shell-user-details">
                  <strong>{accountName}</strong>
                  <small>{roleLabels[role]}</small>
                </span>
              </button>
              {profileOpen && (
                <GlassSurface variant="floating" className="profile-menu" aria-label="Profile details">
                  <small>Profile</small>
                  <div className="profile-menu-identity">
                    <span className="user-avatar user-avatar-lg">
                      {avatarUrl ? <img src={avatarUrl} alt={accountName} /> : initials(accountName)}
                    </span>
                    <div>
                      <strong>{accountName}</strong>
                      <span>{user?.email ?? 'Email unavailable'}</span>
                    </div>
                  </div>
                  <span className="profile-role">{roleLabels[role]}</span>
                  <button
                    type="button"
                    className="profile-edit-button"
                    onClick={() => {
                      setProfileOpen(false)
                      setProfileModalOpen(true)
                    }}
                  >
                    Edit profile &amp; photo
                  </button>
                  {signOutError && <p className="profile-error" role="alert">{signOutError}</p>}
                  <button className="ui button primary profile-signout" type="button" onClick={handleSignOut} disabled={signingOut} aria-busy={signingOut}>
                    {signingOut && <span className="shell-inline-spinner" aria-hidden="true" />}
                    {signingOut ? 'Signing out…' : 'Sign out'}
                  </button>
                </GlassSurface>
              )}
            </div>
          </div>
        </GlassSurface>
        <main className="shell-content">{children}</main>
      </div>
      {profileModalOpen && (
        <div
          className="profile-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
          onClick={(event) => {
            if (event.target === event.currentTarget) setProfileModalOpen(false)
          }}
        >
          <div className="profile-modal-card">
            <div className="profile-modal-header">
              <h2>Edit profile</h2>
              <button
                type="button"
                className="close-button"
                aria-label="Close profile editor"
                onClick={() => setProfileModalOpen(false)}
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <ProfileAvatarManager embedded />
          </div>
        </div>
      )}
    </div>
    )}</WorkspaceTheme>
  )
}
