import {
  type LucideIcon,
  Activity,
  BarChart3,
  BellRing,
  ChefHat,
  ClipboardCheck,
  CookingPot,
  CreditCard,
  History,
  Inbox,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  QrCode,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Table2,
  UserRound,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react'
export type AppRole = 'owner' | 'manager' | 'platform'

type NavItem = { label: string; to: string; icon: LucideIcon; aliases?: string }
type NavGroup = { label: string; items: NavItem[] }
export const navigation: Record<AppRole, NavItem[]> = {
  owner: [
    { label: 'Overview', to: '/owner', icon: LayoutDashboard, aliases: 'dashboard' },
    {
      label: 'Orders & Customers',
      to: '/owner/orders',
      icon: ReceiptText,
      aliases: 'order invoices customers',
    },
    {
      label: 'Menu & Categories',
      to: '/owner/menu',
      icon: Utensils,
      aliases: 'menu inventory availability',
    },
    { label: 'Tables & Seats', to: '/owner/tables', icon: Table2 },
    { label: 'QR Codes', to: '/owner/qr-codes', icon: QrCode },
    { label: 'Staff & Managers', to: '/owner/staff', icon: Users, aliases: 'staff' },
    { label: 'Payments', to: '/owner/payments', icon: Wallet },
    { label: 'Sales Reports', to: '/owner/reports', icon: BarChart3, aliases: 'performance charts' },
    {
      label: 'Subscription & Billing',
      to: '/owner/billing',
      icon: CreditCard,
      aliases: 'subscription invoices',
    },
    { label: 'Settings', to: '/owner/settings', icon: Settings },
  ],
  manager: [
    { label: 'Operations Overview', to: '/manager', icon: LayoutDashboard, aliases: 'dashboard' },
    { label: 'Incoming Orders', to: '/manager/orders/incoming', icon: Inbox },
    { label: 'Active Orders', to: '/manager/orders/active', icon: CookingPot },
    { label: 'Order History', to: '/manager/orders/history', icon: History, aliases: 'order invoices' },
    { label: 'Kitchen Coordination', to: '/manager/kitchen', icon: ChefHat },
    { label: 'Ready to Serve', to: '/manager/ready', icon: BellRing },
    { label: 'Table & Seat Monitor', to: '/manager/tables', icon: Table2 },
    { label: 'Payment Recording', to: '/manager/payments', icon: Wallet },
    { label: 'Customer Lookup', to: '/manager/customers', icon: Search },
    { label: 'My Account', to: '/manager/account', icon: UserRound },
  ],
  platform: [
    { label: 'Platform Overview', to: '/platform', icon: LayoutDashboard, aliases: 'dashboard' },
    { label: 'Registration Approvals', to: '/platform/registrations', icon: ClipboardCheck },
    { label: 'Tenant Accounts', to: '/platform/tenants', icon: Store },
    { label: 'Subscription Plans', to: '/platform/plans', icon: Layers },
    { label: 'Subscriptions', to: '/platform/subscriptions', icon: RefreshCw },
    { label: 'Billing & Revenue', to: '/platform/billing', icon: Wallet, aliases: 'invoices' },
    { label: 'Platform Users', to: '/platform/users', icon: Users },
    { label: 'Support', to: '/platform/support', icon: LifeBuoy },
    { label: 'System Health', to: '/platform/health', icon: Activity },
    { label: 'Security & Audit', to: '/platform/audit', icon: ShieldCheck },
  ],
}

export const roleLabels: Record<AppRole, string> = {
  owner: 'Restaurant Owner',
  manager: 'Restaurant Manager',
  platform: 'Platform Administrator',
}

export const navigationGroups: Record<AppRole, NavGroup[]> = {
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
