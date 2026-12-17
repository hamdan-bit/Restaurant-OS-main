import { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Sidebar } from 'react-pro-sidebar'
import Drawer from '@mui/material/Drawer'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import ButtonBase from '@mui/material/ButtonBase'
import Dialog from '@mui/material/Dialog'
import type { useWorkspaceNav } from '../hooks/useWorkspaceNav'
import {
  ArrowUpRight,
  ChevronRight,
  CircleHelp,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
  Store,
} from 'lucide-react'
import { navigation, navigationGroups, roleLabels, type AppRole } from '../data/navigation'
import GlassSurface from './GlassSurface'

interface Props {
  role: AppRole
  name: string
  logo?: string | null
  count: number
}

type Controls = ReturnType<typeof useWorkspaceNav>

export function WorkspaceNav({ role, name, logo, count, controls }: { controls: Controls } & Props) {
  const { mobile, collapsed, panel, setPanel, duration } = controls
  const close = () => setPanel(null)
  const content = (
    <Sidebar
      id="workspace-navigation"
      className="fp-side"
      width="248px"
      collapsedWidth="72px"
      collapsed={collapsed}
      transitionDuration={duration}
      backgroundColor="transparent"
      rootStyles={{ border: 0, height: '100%', color: '#fff' }}
    >
      <div className="fp-side-inner">
        <div className="fp-side-head">
          <Link to={'/' + role} className="fp-logo" aria-label="FairPrice home" onClick={close}>
            <span>F</span>
            {!collapsed && <strong>FairPrice</strong>}
          </Link>
          {mobile && (
            <IconButton aria-label="Close navigation" onClick={close} sx={{ color: 'inherit' }}>
              <X size={19} />
            </IconButton>
          )}
        </div>
        <div className="fp-identity" title={name}>
          {logo ? <img src={logo} alt="" /> : <Store size={18} />}
          {!collapsed && (
            <div>
              <strong>{name}</strong>
              <small>{roleLabels[role]}</small>
            </div>
          )}
        </div>
        <nav aria-label={roleLabels[role] + ' navigation'} className="fp-links">
          {navigationGroups[role].map((group) => (
            <div key={group.label} className="fp-group">
              {!collapsed && <span>{group.label}</span>}
              {group.items.map(({ label, to, icon: Icon }) => {
                const showCount =
                  count > 0 &&
                  to ===
                    {
                      platform: '/platform/registrations',
                      owner: '/owner/orders',
                      manager: '/manager/orders/incoming',
                    }[role]
                const detail = showCount
                  ? label +
                    ' · ' +
                    count +
                    (role === 'platform' ? ' pending approvals' : ' unread notifications')
                  : label
                return (
                  <Tooltip key={to} title={collapsed ? detail : ''} placement="right" arrow>
                    <NavLink to={to} aria-label={detail} end={to === '/' + role} onClick={close}>
                      <Icon size={18} aria-hidden="true" strokeWidth={1.7} />
                      {!collapsed && label}
                      {showCount && <b>{count > 9 ? '9+' : count}</b>}
                    </NavLink>
                  </Tooltip>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="fp-side-foot">
          <Tooltip title={collapsed ? 'Help & FAQ' : ''} placement="right">
            <ButtonBase aria-label="Help & FAQ" onClick={() => setPanel('help')}>
              <CircleHelp size={18} />
              {!collapsed && 'Help & FAQ'}
            </ButtonBase>
          </Tooltip>
        </div>
      </div>
    </Sidebar>
  )
  return (
    <>
      {mobile ? (
        <Drawer
          open={panel === 'drawer'}
          onClose={close}
          transitionDuration={duration}
          slotProps={{
            paper: { 'aria-label': 'Workspace navigation', role: 'dialog', 'aria-modal': true },
          }}
        >
          {content}
        </Drawer>
      ) : (
        <div className="fp-side-slot">{content}</div>
      )}
      {(panel === 'search' || panel === 'help') && (
        <Tools role={role} search={panel === 'search'} close={close} />
      )}
    </>
  )
}

export function WorkspaceBar({ controls, role }: { controls: Controls; role: AppRole }) {
  const { pathname } = useLocation()
  const { mobile, collapsed, toggle, panel, setPanel } = controls
  const current = navigation[role]
    .slice(1)
    .find((i) => pathname === i.to || pathname.startsWith(i.to + '/'))
  const title =
    current?.label ??
    (pathname.startsWith('/manager/orders/') ? 'Order details' : navigation[role][0].label)
  const label = mobile ? 'Open navigation' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  const Icon = mobile ? Menu : collapsed ? PanelLeftOpen : PanelLeftClose
  return (
    <>
      <Tooltip title={label}>
        <IconButton
          className="menu-toggle"
          aria-label={label}
          aria-expanded={mobile ? panel === 'drawer' : !collapsed}
          aria-controls={!mobile || panel === 'drawer' ? 'workspace-navigation' : undefined}
          onClick={toggle}
        >
          <Icon size={20} />
        </IconButton>
      </Tooltip>
      <nav className="fp-crumbs" aria-label="Breadcrumb">
        <Link to={'/' + role}>{roleLabels[role]}</Link>
        <ChevronRight size={15} />
        <strong aria-current="page">{title}</strong>
      </nav>
      <ButtonBase
        className="fp-search"
        aria-label="Search workspace"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={() => setPanel('search')}
      >
        <Search size={17} />
        <span>Search workspace</span>
        <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} K</kbd>
      </ButtonBase>
    </>
  )
}

const tips = {
  owner: [
    'How do I update the menu?',
    'Open Menu & Categories to edit items and availability. Sales Reports shows performance, and Subscription & Billing contains subscription invoices.',
  ],
  manager: [
    'Where do I find a previous order?',
    'Use Order History to look up a reference, customer or phone number. Open Kitchen Coordination to follow current preparation.',
  ],
  platform: [
    'Where do I review new restaurants?',
    'Open Registration Approvals for applications. Tenant Accounts lists existing restaurants. Billing & Revenue contains subscription invoices.',
  ],
}

function Tools({ role, search, close }: { role: AppRole; search: boolean; close: () => void }) {
  const [query, setQuery] = useState('')
  const items = navigation[role].filter((i) =>
    (i.label + ' ' + (i.aliases ?? '')).toLowerCase().includes(query.toLowerCase().trim()),
  )
  return (
    <Dialog
      open
      onClose={close}
      maxWidth="sm"
      fullWidth
      aria-labelledby="fp-tools-title"
      slotProps={{
        paper: {
          sx: {
            background: 'transparent',
            boxShadow: 'none',
            overflow: 'visible',
            m: 2,
            width: 'calc(100% - 32px)',
          },
        },
      }}
    >
      <GlassSurface variant="overlay" className="fp-tools">
        <div className="fp-tools-head">
          <h2 id="fp-tools-title">{search ? 'Search workspace' : 'Help & FAQ'}</h2>
          <IconButton aria-label="Close" onClick={close}>
            <X size={20} />
          </IconButton>
        </div>
        {search ? (
          <>
            <input
              autoFocus
              type="text"
              aria-label="Find a page"
              placeholder="Find a page…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  e.currentTarget.parentElement?.querySelector('a')?.focus()
                }
                if (e.key === 'Enter' && !e.nativeEvent.isComposing)
                  e.currentTarget.parentElement?.querySelector('a')?.click()
              }}
            />
            <nav
              aria-label="Search results"
              onKeyDown={(e) => {
                if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
                e.preventDefault()
                const links = Array.from(e.currentTarget.querySelectorAll('a'))
                const next =
                  links.indexOf(e.target as HTMLAnchorElement) + (e.key === 'ArrowDown' ? 1 : -1)
                links[(next + links.length) % links.length]?.focus()
              }}
            >
              {items.map(({ to, label, icon: Icon }) => (
                <Link key={to} to={to} onClick={close}>
                  <Icon size={17} />
                  {label}
                  <ArrowUpRight size={15} />
                </Link>
              ))}
              {!items.length && <p role="status">No matching pages. Try another name.</p>}
            </nav>
          </>
        ) : (
          <>
            <h3>{tips[role][0]}</h3>
            <p>{tips[role][1]}</p>
            <h3>How do I find a page quickly?</h3>
            <p>
              Open Search workspace or press Ctrl + K on Windows or ⌘ + K on Mac. Enter opens the first
              match.
            </p>
            <h3>How do I change the theme?</h3>
            <p>
              Use Workspace appearance beside your profile to select Light, Dark or your device theme.
            </p>
            <nav aria-label="Documentation"><Link to={role === 'owner' ? '/docs/menu-and-categories' : role === 'manager' ? '/docs/manage-orders' : '/docs/review-restaurants'} onClick={close}><CircleHelp size={17} /> Read FairPrice documentation <ArrowUpRight size={15} /></Link></nav>
          </>
        )}
      </GlassSurface>
    </Dialog>
  )
}
