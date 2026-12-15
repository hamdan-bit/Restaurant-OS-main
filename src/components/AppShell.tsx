import { useLocation } from 'react-router-dom'
import '../internal/theme/motion.css'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import type { User } from '@supabase/supabase-js'
import { useAuth } from '../contexts/AuthContext'
import { listMyRestaurants, type Restaurant } from '../lib/data-services'
import { supabase } from '../lib/supabase'
import ProfileAvatarManager from './ProfileAvatarManager'
import './AppShell.css'
import WorkspaceTheme from '../internal/theme/WorkspaceTheme'
import GlassSurface from '../internal/components/GlassSurface'
import AppearancePicker from '../internal/components/AppearancePicker'

import { roleLabels, type AppRole } from '../internal/data/navigation'
import { WorkspaceBar, WorkspaceNav } from '../internal/components/WorkspaceNav'
import { useWorkspaceNav } from '../internal/hooks/useWorkspaceNav'
import Dialog from '@mui/material/Dialog'
import { ChevronDown } from 'lucide-react'
export type { AppRole } from '../internal/data/navigation'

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
  return (
    name
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'FP'
  )
}

export default function AppShell({
  role = 'owner',
  workspaceName,
  children,
}: {
  role?: AppRole
  workspaceName?: string
  workspaceLocation?: string
  children: ReactNode
}) {
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    const bar = main.current?.parentElement?.querySelector('.shell-topbar')
    const onScroll = () => bar?.toggleAttribute('data-scrolled', window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) return
    const entry = main.current?.animate(
      [{ opacity: 0.9, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: 210, easing: 'ease-out' },
    )
    const cancel = () => entry?.cancel()
    motion.addEventListener('change', cancel)
    return () => {
      cancel()
      motion.removeEventListener('change', cancel)
    }
  }, [pathname])

  const [profileOpen, setProfileOpen] = useState(false)
  const [profileModalOpen, setProfileModalOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const controls = useWorkspaceNav()
  const [actionCount, setActionCount] = useState(0)
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null)
  const { user, signOut } = useAuth()
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const profileButtonRef = useRef<HTMLButtonElement>(null)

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
        const { count } = await supabase
          .from('registration_applications')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'PENDING_APPROVAL')
        if (active) setActionCount(count ?? 0)
        return
      }
      const restaurants = await listMyRestaurants()
      const currentRestaurant = restaurants[0]
      if (!currentRestaurant) return
      if (active) setRestaurant(currentRestaurant)
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('restaurant_id', currentRestaurant.id)
        .is('read_at', null)
      if (active) setActionCount(count ?? 0)
    }
    loadActions().catch(() => {
      if (active) setActionCount(0)
    })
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
      setSignOutError(
        reason instanceof Error ? reason.message : 'Unable to sign out. Please try again.',
      )
      setSigningOut(false)
    }
  }

  const accountName = displayName(user)
  const avatarUrl =
    typeof user?.user_metadata.avatar_url === 'string' && user.user_metadata.avatar_url.trim()
      ? user.user_metadata.avatar_url.trim()
      : null

  const name =
    role === 'platform'
      ? 'Platform console'
      : restaurant?.name || workspaceName || 'Restaurant workspace'
  return (
    <WorkspaceTheme>
      {(appearance) => (
        <div className="app-shell" data-rail={controls.collapsed}>
          <WorkspaceNav
            role={role}
            controls={controls}
            name={name}
            logo={restaurant?.logo_url}
            count={actionCount}
          />
          <div className="shell-main">
            <GlassSurface variant="header" className="shell-topbar">
              <WorkspaceBar controls={controls} role={role} />
              <div className="topbar-actions">
                <AppearancePicker {...appearance} />
                <div
                  className="shell-user-menu"
                  onBlur={(e) => {
                    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
                      setProfileOpen(false)
                  }}
                  ref={profileMenuRef}
                >
                  <button
                    ref={profileButtonRef}
                    className="shell-user"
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
                    <ChevronDown size={15} />{' '}
                  </button>
                  {profileOpen && (
                    <GlassSurface
                      variant="floating"
                      className="profile-menu"
                      aria-label="Profile details"
                    >
                      <small>Profile</small>
                      <div className="profile-menu-identity">
                        <span className="user-avatar user-avatar-lg">
                          {avatarUrl ? (
                            <img src={avatarUrl} alt={accountName} />
                          ) : (
                            initials(accountName)
                          )}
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
                          profileButtonRef.current?.focus()
                          setProfileModalOpen(true)
                        }}
                      >
                        Edit profile &amp; photo
                      </button>
                      {signOutError && (
                        <p className="profile-error" role="alert">
                          {signOutError}
                        </p>
                      )}
                      <button
                        className="ui button primary profile-signout"
                        type="button"
                        onClick={handleSignOut}
                        disabled={signingOut}
                        aria-busy={signingOut}
                      >
                        {signingOut && <span className="shell-inline-spinner" aria-hidden="true" />}
                        {signingOut ? 'Signing out…' : 'Sign out'}
                      </button>
                    </GlassSurface>
                  )}
                </div>
              </div>
            </GlassSurface>
            <main ref={main} className="shell-content">{children}</main>
          </div>

          <Dialog
            open={profileModalOpen}
            onClose={() => setProfileModalOpen(false)}
            aria-labelledby="fp-profile-heading"
            fullWidth
            maxWidth="sm"
            slotProps={{ paper: { className: 'profile-modal-card', sx: { padding: 3 } } }}
            transitionDuration={controls.duration}
          >
            <div className="profile-modal-header">
              <h2 id="fp-profile-heading">Edit profile</h2>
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
          </Dialog>
        </div>
      )}
    </WorkspaceTheme>
  )
}
