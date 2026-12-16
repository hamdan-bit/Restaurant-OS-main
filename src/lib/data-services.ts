import type { Enums, Tables, TablesInsert } from './database.types'
import { supabase } from './supabase'

export type MenuModifierOption = {
  id: string
  name: string
  priceDelta: number
}

export type MenuModifierGroup = {
  id: string
  name: string
  required: boolean
  maxSelect: number
  options: MenuModifierOption[]
}

export type SelectedModifier = {
  groupName: string
  optionName: string
  priceDelta: number
}

export const DIETARY_TAG_OPTIONS = [
  { id: 'VEGAN', label: 'Vegan' },
  { id: 'VEGETARIAN', label: 'Vegetarian' },
  { id: 'HALAL', label: 'Halal' },
  { id: 'GLUTEN_FREE', label: 'Gluten-Free' },
  { id: 'SPICY', label: 'Spicy' },
  { id: 'NUT_FREE', label: 'Nut-Free' },
] as const

export type PublicOrderItem = {
  menuItemId: string
  quantity: number
  modifiers?: SelectedModifier[]
  notes?: string
}

export type PublicOrderRequest = {
  restaurantSlug: string
  orderType: 'DINE_IN' | 'REMOTE'
  items: PublicOrderItem[]
  qrToken?: string
  tableId?: string
  seatId?: string
  customerName?: string
  customerPhone?: string
  notes?: string
  deliveryAddress?: string
  deliveryLatitude?: number | null
  deliveryLongitude?: number | null
  redeemLoyaltyPoints?: number
}

export type PublicLoyaltyBalance = {
  pointsBalance: number
  lifetimePoints: number
  pointValue: number
}

export type PublicOrderResponse = {
  orderId: string
  orderReference: string
  total: number
  paymentRequired: boolean
}

export type PublicOrderStatus = {
  orderId: string
  orderReference: string
  orderType: 'DINE_IN' | 'REMOTE'
  status: Enums<'order_status'>
  subtotal?: number
  total: number
  currency: string
  restaurantName?: string
  restaurantPhone?: string | null
  customerName: string | null
  notes: string | null
  loyaltyDiscount?: number
  loyaltyPointsRedeemed?: number
  loyaltyPointsEarned?: number
  createdAt: string
  acceptedAt: string | null
  completedAt: string | null
  updatedAt: string
  paymentStatus: Enums<'payment_status'> | 'PARTIAL' | null
  paymentMethod: Enums<'payment_method'> | null
  paidAmount?: number
  remainingAmount?: number
  items: Array<{
    menuItemId?: string
    itemName: string
    quantity: number
    unitPrice: number
    lineTotal: number
    selectedModifiers?: SelectedModifier[]
    notes?: string | null
  }>
}

export type PublicPaymentCheckoutResponse = {
  paymentId: string
  orderId: string
  paymentStatus: Enums<'payment_status'> | 'PARTIAL'
  orderStatus: Enums<'order_status'>
  alreadyProcessed?: boolean
  providerReference?: string
  paidAmount?: number
  remainingAmount?: number
}

type ManagerInviteRequest = {
  restaurantId: string
  email: string
  fullName: string
  preset?: 'FLOOR_MANAGER' | 'SHIFT_LEAD' | 'SENIOR_MANAGER'
}

type ManagerInviteResponse = {
  invitationId: string
  userId: string | null
  status: 'PENDING'
  existingUser?: boolean
  emailSent?: boolean
  warning?: string
  invitePath?: string
}

type RegistrationApplicationInput = Pick<
  TablesInsert<'registration_applications'>,
  'business_name' | 'public_slug' | 'owner_name' | 'contact_email' | 'contact_phone' | 'address' | 'latitude' | 'longitude'
>

type RegistrationApplication = Tables<'registration_applications'>
export type Restaurant = Tables<'restaurants'>
type ManagerInvitation = Tables<'manager_invitations'>
export type MenuCategory = Tables<'menu_categories'>
export type MenuItem = Tables<'menu_items'>
export type PublishedMenuData = {
  categories: MenuCategory[]
  items: MenuItem[]
}
export type PublicRestaurant = Pick<
  Restaurant,
  'id' | 'name' | 'public_slug' | 'logo_url' | 'address' | 'phone' | 'currency' | 'status' | 'latitude' | 'longitude'
>

export type OwnerDashboardData = {
  restaurant: Restaurant
  orders: Tables<'orders'>[]
  menuItems: MenuItem[]
  activeTables: number
  activeSeats: number
  pendingPayments: number
  subscription: Tables<'subscriptions'> | null
  planName: string | null
}

export type PosProvider = 'WEBHOOK' | 'LOYVERSE' | 'ODOO'
export type PosConnection = Tables<'pos_connections'>

export type PosConnectionInput = {
  provider: PosProvider
  enabled: boolean
  endpoint_url: string | null
  api_key: string | null
  webhook_secret: string | null
  external_store_id: string | null
  config?: Record<string, unknown>
}

export type OwnerBillingPlan = Tables<'subscription_plans'> & {
  plan_entitlements: Tables<'plan_entitlements'>[]
}

export type OwnerBillingData = {
  entitlementsError: string | null
  invoiceError: string | null
  plans: OwnerBillingPlan[]
  invoices: Tables<'subscription_invoices'>[]
}

export type PendingManagerInvitation = {
  id: string
  restaurant_id: string
  restaurant_name: string
  restaurant_slug: string
  restaurant_address: string | null
  email: string
  full_name: string
  preset: string
  expires_at: string
  created_at: string
}

export type PlatformConsoleData = {
  posError: string | null
  paymentsError: string | null
  applications: Tables<'registration_applications'>[]
  restaurants: Restaurant[]
  plans: Tables<'subscription_plans'>[]
  planEntitlements: Tables<'plan_entitlements'>[]
  subscriptions: Tables<'subscriptions'>[]
  invoices: Tables<'subscription_invoices'>[]
  auditLogs: Tables<'audit_logs'>[]
  posConnections: PosConnection[]
  payments: Tables<'payments'>[]
}

export type PlatformAdminDirectoryEntry = {
  user_id: string
  full_name: string
  email: string
  role: Tables<'platform_users'>['role']
  is_active: boolean
  created_at: string
  last_active_at: string | null
}

export type PlatformPlanInput = {
  name: string
  description: string | null
  monthly_price: number
  annual_price: number
  is_active: boolean
}

export type OwnerWorkspaceData = {
  restaurant: Restaurant
  orders: Tables<'orders'>[]
  menuItems: MenuItem[]
  categories: Tables<'menu_categories'>[]
  payments: Tables<'payments'>[]
  invitations: ManagerInvitation[]
  roles: Tables<'roles'>[]
  tables: Tables<'restaurant_tables'>[]
  seats: Tables<'seats'>[]
  qrCodes: Tables<'qr_codes'>[]
  subscription: Tables<'subscriptions'> | null
}

export type Order = Tables<'orders'>
export type OrderItem = Tables<'order_items'>
export type OrderStatus = Enums<'order_status'>

export type ManagerWorkspaceData = {
  restaurant: Restaurant
  orders: Order[]
  orderItems: OrderItem[]
  payments: Tables<'payments'>[]
  tables: Tables<'restaurant_tables'>[]
  seats: Tables<'seats'>[]
  menuItems: MenuItem[]
}

export type WorkspaceRole = 'owner' | 'manager' | 'platform'

export type AccountDestination =
  | { kind: 'platform'; path: '/platform' }
  | { kind: 'owner'; path: '/owner'; restaurant: Restaurant }
  | { kind: 'manager'; path: '/manager'; restaurant: Restaurant }
  | { kind: 'application'; path: '/application-status'; application: RegistrationApplication }
  | { kind: 'empty'; path: '/dashboard' }

function requireData<T>(data: T | null, error: { message: string } | null): T {
  if (error) {
    throw new Error(error.message)
  }
  if (data === null) {
    throw new Error('Supabase returned no data')
  }
  return data
}

async function invokeEdgeFunction<T>(functionName: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(functionName, { body: body as Record<string, unknown> })
  if (error) {
    let detailedMessage = error.message
    const context = (error as { context?: Response }).context
    if (context && typeof context.json === 'function') {
      try {
        const payload = (await context.clone().json()) as { error?: string; message?: string }
        if (payload?.error) detailedMessage = payload.error
        else if (payload?.message) detailedMessage = payload.message
      } catch {
        // Fallback to original error.message
      }
    }
    throw new Error(detailedMessage)
  }
  if (data === null) {
    throw new Error('Supabase returned no data')
  }
  return data
}

export async function createRegistrationApplication(
  input: RegistrationApplicationInput,
) {
  const { data, error } = await supabase.rpc(
    'create_registration_application',
    {
      business_name: input.business_name,
      public_slug: input.public_slug,
      owner_name: input.owner_name,
      contact_email: input.contact_email,
      contact_phone: input.contact_phone ?? undefined,
      address: input.address ?? undefined,
      latitude: input.latitude ?? undefined,
      longitude: input.longitude ?? undefined,
    },
  )
  return requireData(data, error)
}

export async function submitRegistrationApplication(applicationId: string) {
  const { error } = await supabase.rpc('submit_registration_application', {
    application_id: applicationId,
  })
  if (error) throw new Error(error.message)
}

export async function createAndSubmitRegistrationApplication(
  input: RegistrationApplicationInput,
) {
  const applicationId = await createRegistrationApplication(input)
  await submitRegistrationApplication(applicationId)
}

export async function listMyRegistrationApplications(): Promise<
  RegistrationApplication[]
> {
  const { data, error } = await supabase
    .from('registration_applications')
    .select('*')
    .order('created_at', { ascending: false })
  return requireData(data, error)
}

export async function listMyRestaurants(): Promise<Restaurant[]> {
  const { data, error } = await supabase
    .from('restaurants')
    .select('*')
    .order('created_at', { ascending: false })
  return requireData(data, error)
}

export async function getOwnerDashboard(): Promise<OwnerDashboardData> {
  const restaurants = await listMyRestaurants()
  const restaurant = restaurants[0]
  if (!restaurant) {
    throw new Error('No restaurant workspace is assigned to this account')
  }

  const [ordersResult, menuResult, tablesResult, seatsResult, paymentsResult, subscriptionResult] =
    await Promise.all([
      supabase
        .from('orders')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('menu_items')
        .select('*')
        .eq('restaurant_id', restaurant.id)
        .order('name'),
      supabase
        .from('restaurant_tables')
        .select('id')
        .eq('restaurant_id', restaurant.id)
        .eq('is_active', true),
      supabase
        .from('seats')
        .select('id')
        .eq('restaurant_id', restaurant.id)
        .eq('is_active', true),
      supabase
        .from('payments')
        .select('id')
        .eq('restaurant_id', restaurant.id)
        .eq('status', 'PENDING'),
      supabase
        .from('subscriptions')
        .select('*, subscription_plans(name)')
        .eq('restaurant_id', restaurant.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ])

  const orders = requireData(ordersResult.data, ordersResult.error)
  const menuItems = requireData(menuResult.data, menuResult.error)
  const activeTables = requireData(tablesResult.data, tablesResult.error)
  const activeSeats = requireData(seatsResult.data, seatsResult.error)
  const pendingPayments = requireData(paymentsResult.data, paymentsResult.error)
  if (subscriptionResult.error) throw new Error(subscriptionResult.error.message)
  const subscription = subscriptionResult.data
  const subscriptionWithPlan = subscription as (Tables<'subscriptions'> & {
    subscription_plans?: { name: string } | null
  }) | null

  return {
    restaurant,
    orders,
    menuItems,
    activeTables: activeTables.length,
    activeSeats: activeSeats.length,
    pendingPayments: pendingPayments.length,
    subscription,
    planName: subscriptionWithPlan?.subscription_plans?.name ?? null,
  }
}

export async function getOwnerWorkspace(): Promise<OwnerWorkspaceData> {
  const restaurants = await listMyRestaurants()
  const restaurant = restaurants[0]
  if (!restaurant) throw new Error('No restaurant workspace is assigned to this account')
  const [orders, menuItems, categories, payments, invitations, roles, tables, seats, qrCodes, subscription] = await Promise.all([
    supabase.from('orders').select('*').eq('restaurant_id', restaurant.id).order('created_at', { ascending: false }).limit(100),
    supabase.from('menu_items').select('*').eq('restaurant_id', restaurant.id).order('name'),
    supabase.from('menu_categories').select('*').eq('restaurant_id', restaurant.id).order('sort_order'),
    supabase.from('payments').select('*').eq('restaurant_id', restaurant.id).order('created_at', { ascending: false }).limit(100),
    supabase.from('manager_invitations').select('*').eq('restaurant_id', restaurant.id).order('created_at', { ascending: false }),
    supabase.from('roles').select('*').eq('restaurant_id', restaurant.id).order('name'),
    supabase.from('restaurant_tables').select('*').eq('restaurant_id', restaurant.id).order('name'),
    supabase.from('seats').select('*').eq('restaurant_id', restaurant.id).order('name'),
    supabase.from('qr_codes').select('*').eq('restaurant_id', restaurant.id).order('created_at', { ascending: false }),
    supabase.from('subscriptions').select('*').eq('restaurant_id', restaurant.id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (subscription.error) throw new Error(subscription.error.message)
  return {
    restaurant,
    orders: requireData(orders.data, orders.error),
    menuItems: requireData(menuItems.data, menuItems.error),
    categories: requireData(categories.data, categories.error),
    payments: requireData(payments.data, payments.error),
    invitations: requireData(invitations.data, invitations.error),
    roles: requireData(roles.data, roles.error),
    tables: requireData(tables.data, tables.error),
    seats: requireData(seats.data, seats.error),
    qrCodes: requireData(qrCodes.data, qrCodes.error),
    subscription: subscription.data,
  }

}

async function hashQrToken(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(bytes)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function createQrCode(restaurantId: string, tableId: string, seatId: string | null) {
  const token = `${crypto.randomUUID()}-${crypto.randomUUID()}`
  const { data, error } = await supabase.from('qr_codes').insert({
    restaurant_id: restaurantId,
    table_id: tableId,
    seat_id: seatId,
    token_hash: await hashQrToken(token),
  }).select().single()
  return { qrCode: requireData(data, error), token }
}

export async function revokeQrCode(qrCodeId: string) {
  const { error } = await supabase.from('qr_codes').update({ is_active: false, revoked_at: new Date().toISOString() }).eq('id', qrCodeId)
  if (error) throw new Error(error.message)
}

export async function recordPhysicalPayment(
  restaurantId: string,
  orderId: string,
  amount: number,
  method: TablesInsert<'payments'>['method'],
  providerReference?: string,
) {
  const { data, error } = await supabase.from('payments').insert({
    restaurant_id: restaurantId,
    order_id: orderId,
    amount,
    method,
    provider_reference: providerReference?.trim() || null,
    status: 'CONFIRMED',
    confirmed_at: new Date().toISOString(),
  }).select().single()
  const payment = requireData(data, error)
  void triggerPosSyncBestEffort(restaurantId, orderId)
  return payment
}

export async function saveMenuCategory(
  restaurantId: string,
  values: Pick<TablesInsert<'menu_categories'>, 'name' | 'description' | 'sort_order' | 'is_published'>,
  id?: string,
) {
  const query = id
    ? supabase.from('menu_categories').update(values).eq('id', id)
    : supabase.from('menu_categories').insert({ ...values, restaurant_id: restaurantId })
  const { data, error } = await query.select().single()
  return requireData(data, error)
}

export async function saveMenuItem(
  restaurantId: string,
  values: Pick<TablesInsert<'menu_items'>, 'category_id' | 'name' | 'description' | 'image_url' | 'price' | 'is_available' | 'is_published' | 'dietary_tags' | 'modifier_groups' | 'happy_hour_price' | 'happy_hour_start' | 'happy_hour_end'>,
  id?: string,
  imageFile?: File,
) {
  const query = id
    ? supabase.from('menu_items').update(values).eq('id', id)
    : supabase.from('menu_items').insert({ ...values, restaurant_id: restaurantId })
  const { data, error } = await query.select().single()
  const item = requireData(data, error)
  if (!imageFile) return item
  const extension = imageFile.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${restaurantId}/${item.id}/${crypto.randomUUID()}.${extension}`
  const upload = await supabase.storage.from('menu-images').upload(path, imageFile, {
    cacheControl: '3600',
    contentType: imageFile.type,
    upsert: false,
  })
  if (upload.error) throw new Error(upload.error.message)
  const imageUrl = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl
  const updated = await supabase.from('menu_items').update({ image_url: imageUrl }).eq('id', item.id).select().single()
  return requireData(updated.data, updated.error)
}

export async function saveRestaurantTable(
  restaurantId: string,
  values: Pick<TablesInsert<'restaurant_tables'>, 'name' | 'capacity' | 'is_active'>,
  id?: string,
) {
  const query = id
    ? supabase.from('restaurant_tables').update(values).eq('id', id)
    : supabase.from('restaurant_tables').insert({ ...values, restaurant_id: restaurantId })
  const { data, error } = await query.select().single()
  return requireData(data, error)
}

export async function saveSeat(
  restaurantId: string,
  values: Pick<TablesInsert<'seats'>, 'table_id' | 'name' | 'is_active'>,
  id?: string,
) {
  const query = id
    ? supabase.from('seats').update(values).eq('id', id)
    : supabase.from('seats').insert({ ...values, restaurant_id: restaurantId })
  const { data, error } = await query.select().single()
  return requireData(data, error)
}

const MAX_LOGO_BYTES = 5 * 1024 * 1024

export async function saveRestaurantSettings(
  restaurantId: string,
  values: Pick<TablesInsert<'restaurants'>, 'name' | 'public_slug' | 'phone' | 'address' | 'timezone' | 'currency' | 'latitude' | 'longitude'> & { logo_url?: string | null },
  logoFile?: File,
) {
  let nextValues = { ...values }
  if (logoFile) {
    if (!logoFile.type.startsWith('image/')) {
      throw new Error('Please choose a valid image file (PNG, JPG, WebP, or SVG).')
    }
    if (logoFile.size > MAX_LOGO_BYTES) {
      throw new Error('Logo image must be 5 MB or smaller.')
    }
    const extension = logoFile.name.split('.').pop()?.toLowerCase() || 'png'
    const path = `${restaurantId}/${crypto.randomUUID()}.${extension}`
    const upload = await supabase.storage.from('restaurant-logos').upload(path, logoFile, {
      cacheControl: '3600',
      contentType: logoFile.type,
      upsert: false,
    })
    if (upload.error) throw new Error(upload.error.message)
    nextValues = {
      ...nextValues,
      logo_url: supabase.storage.from('restaurant-logos').getPublicUrl(path).data.publicUrl,
    }
  }
  const { data, error } = await supabase
    .from('restaurants')
    .update(nextValues)
    .eq('id', restaurantId)
    .select()
    .single()
  const updated = requireData(data, error)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('restaurant-profile-updated', { detail: updated }))
  }
  return updated
}

export async function getManagerDashboard(): Promise<OwnerDashboardData> {
  return getOwnerDashboard()
}

export async function getManagerWorkspace(): Promise<ManagerWorkspaceData> {
  const restaurants = await listMyRestaurants()
  const restaurant = restaurants[0]
  if (!restaurant) throw new Error('No restaurant workspace is assigned to this account')

  const [ordersResult, paymentsResult, tablesResult, seatsResult, menuItemsResult] = await Promise.all([
    supabase
      .from('orders')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .order('created_at', { ascending: false })
      .limit(150),
    supabase
      .from('payments')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .order('created_at', { ascending: false })
      .limit(150),
    supabase
      .from('restaurant_tables')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .order('name'),
    supabase
      .from('seats')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .order('name'),
    supabase
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', restaurant.id)
      .order('name'),
  ])

  const orders = requireData(ordersResult.data, ordersResult.error)
  const orderIds = orders.map((order) => order.id)
  let orderItems: OrderItem[] = []
  if (orderIds.length > 0) {
    const itemsResult = await supabase
      .from('order_items')
      .select('*')
      .in('order_id', orderIds)
      .order('created_at', { ascending: true })
    orderItems = requireData(itemsResult.data, itemsResult.error)
  }

  return {
    restaurant,
    orders,
    orderItems,
    payments: requireData(paymentsResult.data, paymentsResult.error),
    tables: requireData(tablesResult.data, tablesResult.error),
    seats: requireData(seatsResult.data, seatsResult.error),
    menuItems: requireData(menuItemsResult.data, menuItemsResult.error),
  }
}

export async function updateOrderStatus(orderId: string, nextStatus: OrderStatus): Promise<Order> {
  const now = new Date().toISOString()
  const patch: {
    status: OrderStatus
    updated_at: string
    accepted_at?: string
    completed_at?: string
  } = {
    status: nextStatus,
    updated_at: now,
  }
  if (nextStatus === 'ACCEPTED') {
    patch.accepted_at = now
  }
  if (['SERVED', 'COLLECTED', 'REJECTED', 'CANCELLED'].includes(nextStatus)) {
    patch.completed_at = now
  }
  const { data, error } = await supabase
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .select()
    .single()
  const updated = requireData(data, error)
  if (nextStatus === 'ACCEPTED') {
    void triggerPosSyncBestEffort(updated.restaurant_id, updated.id)
  }
  return updated
}

export function subscribeToRestaurantOperations(restaurantId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`restaurant-ops-${restaurantId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurantId}` },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'payments', filter: `restaurant_id=eq.${restaurantId}` },
      onChange,
    )
    .subscribe()

  return () => {
    void supabase.removeChannel(channel)
  }
}

export async function canAccessWorkspace(role: WorkspaceRole): Promise<boolean> {
  if (role === 'platform') {
    const { data, error } = await supabase.rpc('is_platform_user', {
      required_role: 'PLATFORM_ADMIN',
    })
    return requireData(data, error)
  }

  const restaurants = await listMyRestaurants()
  const restaurant = restaurants[0]
  if (!restaurant) return false

  const { data, error } = await supabase.rpc('has_tenant_permission', {
    required_permission: role === 'owner' ? 'settings.manage' : 'orders.view',
    target_restaurant_id: restaurant.id,
  })
  return requireData(data, error)
}

export async function getAccountDestination(): Promise<AccountDestination> {
  const { data: platformUser, error: platformError } = await supabase.rpc(
    'is_platform_user',
    {},
  )
  if (platformError) throw new Error(platformError.message)
  if (platformUser) return { kind: 'platform', path: '/platform' }

  const [{ data: authData }, restaurants] = await Promise.all([
    supabase.auth.getUser(),
    listMyRestaurants(),
  ])
  const restaurant = restaurants[0]
  if (restaurant) {
    if (authData.user && restaurant.owner_user_id === authData.user.id) {
      return { kind: 'owner', path: '/owner', restaurant }
    }
    return { kind: 'manager', path: '/manager', restaurant }
  }

  const applications = await listMyRegistrationApplications()
  const application = applications[0]
  if (application) return { kind: 'application', path: '/application-status', application }
  return { kind: 'empty', path: '/dashboard' }
}

export async function getPlatformConsole(): Promise<PlatformConsoleData> {
  const [
    applicationsResult,
    restaurantsResult,
    plansResult,
    entitlementsResult,
    subscriptionsResult,
    invoicesResult,
    auditResult,
    posResult,
    paymentsResult,
  ] = await Promise.all([
    supabase.from('registration_applications').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('restaurants').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('subscription_plans').select('*').order('monthly_price'),
    supabase.from('plan_entitlements').select('*'),
    supabase.from('subscriptions').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('subscription_invoices').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
    supabase.from('pos_connections').select('*').order('updated_at', { ascending: false }).limit(100),
    supabase.from('payments').select('*').order('created_at', { ascending: false }).limit(50),
  ])
  return {
    applications: requireData(applicationsResult.data, applicationsResult.error),
    restaurants: requireData(restaurantsResult.data, restaurantsResult.error),
    plans: requireData(plansResult.data, plansResult.error),
    planEntitlements: requireData(entitlementsResult.data, entitlementsResult.error),
    subscriptions: requireData(subscriptionsResult.data, subscriptionsResult.error),
    invoices: requireData(invoicesResult.data, invoicesResult.error),
    auditLogs: requireData(auditResult.data, auditResult.error),
    posConnections: posResult.error ? [] : (posResult.data ?? []),
    payments: paymentsResult.error ? [] : (paymentsResult.data ?? []),
    posError: posResult.error?.message ?? null,
    paymentsError: paymentsResult.error?.message ?? null,
  }
}

export async function getPlatformAdminDirectory(): Promise<PlatformAdminDirectoryEntry[]> {
  const { data, error } = await supabase.functions.invoke<PlatformAdminDirectoryEntry[]>('platform-admin-users', {
    body: { action: 'list' },
  })
  return requireData(data, error)
}

export async function getCurrentPlatformRole(userId: string) {
  const { data, error } = await supabase
    .from('platform_users')
    .select('role, is_active')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data?.is_active ? data.role : null
}

export async function invitePlatformAdmin(input: {
  email: string
  fullName: string
  role: 'PLATFORM_ADMIN' | 'SUPPORT_STAFF'
}): Promise<PlatformAdminDirectoryEntry> {
  const { data, error } = await supabase.functions.invoke<PlatformAdminDirectoryEntry>('platform-admin-users', {
    body: { action: 'invite', ...input },
  })
  return requireData(data, error)
}

export async function saveSubscriptionPlan(input: PlatformPlanInput, planId: string | undefined, featureCodes: string[]) {
  const query = planId
    ? supabase.from('subscription_plans').update(input).eq('id', planId)
    : supabase.from('subscription_plans').insert(input)
  const { data, error } = await query.select('*').single()
  const savedPlan = requireData(data, error)
  const availableFeatures = [
    'digital_menu',
    'qr_dine_in_ordering',
    'remote_ordering',
    'sales_reports',
    'advanced_reports',
    'manager_accounts',
    'csv_export',
  ]
  const { data: currentEntitlements, error: entitlementsError } = await supabase
    .from('plan_entitlements')
    .select('feature_code, limit_value')
    .eq('plan_id', savedPlan.id)
  if (entitlementsError) throw new Error(entitlementsError.message)

  const limitByFeature = new Map((currentEntitlements ?? []).map((item) => [item.feature_code, item.limit_value]))
  const { error: saveFeaturesError } = await supabase.from('plan_entitlements').upsert(
    availableFeatures.map((feature_code) => ({
      plan_id: savedPlan.id,
      feature_code,
      enabled: featureCodes.includes(feature_code),
      limit_value: limitByFeature.get(feature_code) ?? null,
    })),
    { onConflict: 'plan_id,feature_code' },
  )
  if (saveFeaturesError) throw new Error(saveFeaturesError.message)
  return savedPlan
}

export async function updateTenantStatus(
  restaurantId: string,
  status: Restaurant['status'],
): Promise<Restaurant> {
  const { data, error } = await supabase
    .from('restaurants')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', restaurantId)
    .select('*')
    .single()
  const updated = requireData(data, error)
  const { data: authData } = await supabase.auth.getUser()
  await supabase.from('audit_logs').insert({
    restaurant_id: restaurantId,
    actor_user_id: authData.user?.id ?? null,
    action: 'tenant.status_updated',
    entity_type: 'restaurant',
    entity_id: restaurantId,
    metadata: { status },
  })
  return updated
}

export async function approveRegistration(
  applicationId: string,
  planId: string | null,
  trialDays: number,
) {
  const { data, error } = await supabase.rpc('approve_registration_application', {
    application_id: applicationId,
    selected_plan_id: planId || undefined,
    trial_days: trialDays,
  })
  return requireData(data, error)
}

export async function rejectRegistration(applicationId: string, reason: string) {
  const { error } = await supabase.rpc('reject_registration_application', {
    application_id: applicationId,
    reason,
  })
  if (error) throw new Error(error.message)
}

export async function requestRegistrationInformation(applicationId: string, reason: string) {
  const { error } = await supabase.rpc('request_registration_information', {
    application_id: applicationId,
    reason,
  })
  if (error) throw new Error(error.message)
}

export async function inviteManager(
  input: ManagerInviteRequest,
): Promise<ManagerInviteResponse> {
  return invokeEdgeFunction<ManagerInviteResponse>('manager-onboarding', input)
}

export async function listManagerInvitations(
  restaurantId: string,
): Promise<ManagerInvitation[]> {
  const { data, error } = await supabase
    .from('manager_invitations')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('created_at', { ascending: false })
  return requireData(data, error)
}

export async function acceptManagerInvitation(invitationId: string) {
  const { data, error } = await supabase.rpc('accept_manager_invitation', {
    invitation_id: invitationId,
  })
  return requireData(data, error)
}

export async function revokeManagerInvitation(invitationId: string) {
  const { error } = await supabase.rpc('revoke_manager_invitation', {
    invitation_id: invitationId,
  })
  if (error) throw new Error(error.message)
}

export async function updateManagerInvitation(
  invitationId: string,
  name: string,
  preset: string,
) {
  const { error } = await supabase.rpc('update_manager_invitation', {
    invitation_id: invitationId,
    manager_name: name,
    manager_preset: preset,
  })
  if (error) throw new Error(error.message)
}

export async function removeManagerAccess(userId: string) {
  const { error } = await supabase.rpc('remove_manager_access', {
    target_user_id: userId,
  })
  if (error) throw new Error(error.message)
}

export async function getPublishedMenu(
  restaurantSlug: string,
): Promise<PublishedMenuData> {
  const activeRestaurant = await getPublicRestaurant(restaurantSlug)
  if (activeRestaurant.status !== 'ACTIVE') {
    throw new Error('Restaurant is not available for ordering')
  }
  const [categoriesResult, itemsResult] = await Promise.all([
    supabase
      .from('menu_categories')
      .select('*')
      .eq('restaurant_id', activeRestaurant.id)
      .eq('is_published', true)
      .order('sort_order')
      .order('name'),
    supabase
      .from('menu_items')
      .select('*')
      .eq('restaurant_id', activeRestaurant.id)
      .eq('is_published', true)
      .eq('is_available', true)
      .order('name'),
  ])
  const items = requireData(itemsResult.data, itemsResult.error)
  const categories = categoriesResult.error ? [] : (categoriesResult.data ?? [])
  return { categories, items }
}

export async function getPublicRestaurant(
  restaurantSlug: string,
): Promise<PublicRestaurant> {
  const { data, error } = await supabase
    .rpc('get_public_restaurant', {
      restaurant_slug: restaurantSlug,
    })
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('Restaurant is not available')
  return data
}

export async function createPublicOrder(
  input: PublicOrderRequest,
): Promise<PublicOrderResponse> {
  const { data, error } = await supabase.functions.invoke<PublicOrderResponse>(
    'public-order',
    { body: input },
  )
  return requireData(data, error)
}

export async function toggleMenuItemAvailability(itemId: string, isAvailable: boolean) {
  const { error } = await supabase
    .from('menu_items')
    .update({ is_available: isAvailable })
    .eq('id', itemId)
  if (error) throw new Error(error.message)
}

export async function getPublicLoyaltyBalance(
  restaurantSlug: string,
  customerPhone: string,
): Promise<PublicLoyaltyBalance> {
  const { data, error } = await supabase.rpc('get_public_loyalty_balance' as never, {
    restaurant_slug: restaurantSlug,
    customer_phone_input: customerPhone,
  } as never)
  if (error || !data) {
    return { pointsBalance: 0, lifetimePoints: 0, pointValue: 50 }
  }
  return data as PublicLoyaltyBalance
}

export async function getPublicOrderStatus(
  orderId: string,
  orderReference: string,
): Promise<PublicOrderStatus> {
  const { data, error } = await supabase.rpc('get_public_order_status' as never, {
    requested_order_id: orderId,
    requested_order_reference: orderReference,
  } as never)
  return requireData(data as PublicOrderStatus | null, error)
}

export async function submitPublicPaymentCheckout(input: {
  orderId: string
  orderReference: string
  method: 'MOBILE_MONEY' | 'CARD'
  phone?: string
  outcome?: 'succeeded' | 'failed'
  splitAmount?: number
}): Promise<PublicPaymentCheckoutResponse> {
  const { data, error } = await supabase.functions.invoke<PublicPaymentCheckoutResponse>(
    'public-payment-checkout',
    { body: input },
  )
  return requireData(data, error)
}

export function subscribeToPublicOrder(orderId: string, onChange: () => void): () => void {
  const channel = supabase
    .channel(`public-order-${orderId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` },
      onChange,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'payments', filter: `order_id=eq.${orderId}` },
      onChange,
    )
    .subscribe()

  return () => {
    void supabase.removeChannel(channel)
  }
}

export async function getPosConnection(
  restaurantId: string,
): Promise<PosConnection | null> {
  const { data, error } = await supabase
    .from('pos_connections')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data
}

export async function savePosConnection(
  restaurantId: string,
  input: PosConnectionInput,
): Promise<PosConnection> {
  const { data, error } = await supabase
    .from('pos_connections')
    .upsert(
      {
        restaurant_id: restaurantId,
        provider: input.provider,
        enabled: input.enabled,
        endpoint_url: input.endpoint_url,
        api_key: input.api_key,
        webhook_secret: input.webhook_secret,
        external_store_id: input.external_store_id,
        config: (input.config ?? {}) as TablesInsert<'pos_connections'>['config'],
        status: 'DISCONNECTED',
      },
      { onConflict: 'restaurant_id' },
    )
    .select('*')
    .single()
  return requireData(data, error)
}

export async function syncOrderToPos(
  restaurantId: string,
  orderId: string,
): Promise<{ ok: boolean; skipped?: boolean; reason?: string; externalOrderId?: string; error?: string }> {
  const { data, error } = await supabase.functions.invoke<{
    ok: boolean
    skipped?: boolean
    externalOrderId?: string
    error?: string
  }>('pos-sync', {
    body: { action: 'sync_order', restaurantId, orderId },
  })
  return requireData(data, error)
}

async function triggerPosSyncBestEffort(restaurantId: string, orderId: string) {
  try {
    await syncOrderToPos(restaurantId, orderId)
  } catch {
    // Best-effort auto-sync should not interrupt order confirmation or payment recording
  }
}

export async function getOwnerBillingData(
  subscriptionId: string | null,
): Promise<OwnerBillingData> {
  const [plansResult, entitlementsResult, invoicesResult] = await Promise.all([
    supabase
      .from('subscription_plans')
      .select('*')
      .eq('is_active', true)
      .order('monthly_price'),
    supabase
      .from('plan_entitlements')
      .select('*'),
    subscriptionId
      ? supabase
          .from('subscription_invoices')
          .select('*')
          .eq('subscription_id', subscriptionId)
          .order('created_at', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] as Tables<'subscription_invoices'>[], error: null }),
  ])
  const plans = requireData(plansResult.data, plansResult.error)
  const entitlements = entitlementsResult.error ? [] : (entitlementsResult.data ?? [])
  const invoices = invoicesResult.error ? [] : (invoicesResult.data ?? [])
  return {
    plans: plans.map((plan) => ({
      ...plan,
      plan_entitlements: entitlements.filter((item) => item.plan_id === plan.id),
    })),
    invoices,
    entitlementsError: entitlementsResult.error?.message ?? null,
    invoiceError: invoicesResult.error?.message ?? null,
  }
}

export async function changeOwnerSubscriptionPlan(
  restaurantId: string,
  planId: string,
  billingCycle: 'MONTHLY' | 'ANNUAL' = 'MONTHLY',
): Promise<string> {
  const { data, error } = await supabase.rpc('change_owner_subscription_plan' as never, {
    target_restaurant_id: restaurantId,
    target_plan_id: planId,
    billing_cycle: billingCycle,
  } as never)
  return requireData(data as string | null, error)
}

export async function getMyPendingManagerInvitations(): Promise<PendingManagerInvitation[]> {
  const { data, error } = await supabase.rpc('get_my_pending_manager_invitations' as never)
  if (error) throw new Error(error.message)
  return (data ?? []) as PendingManagerInvitation[]
}

export async function testPosConnection(
  restaurantId: string,
): Promise<{ ok: boolean; provider?: string; status?: string; testedAt?: string; note?: string; error?: string }> {
  const { data, error } = await supabase.functions.invoke<{
    ok: boolean
    provider?: string
    status?: string
    testedAt?: string
    note?: string
    error?: string
  }>('pos-sync', {
    body: { action: 'test', restaurantId },
  })
  return requireData(data, error)
}

const MAX_AVATAR_BYTES = 5 * 1024 * 1024

export async function updateUserFullName(fullName: string): Promise<void> {
  const trimmed = fullName.trim()
  if (!trimmed) {
    throw new Error('Please enter your full name.')
  }
  const { error } = await supabase.auth.updateUser({
    data: { full_name: trimmed },
  })
  if (error) throw new Error(error.message)
}

export async function uploadUserAvatar(avatarFile: File): Promise<string> {
  if (!avatarFile.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).')
  }
  if (avatarFile.size > MAX_AVATAR_BYTES) {
    throw new Error('Profile picture must be 5 MB or smaller.')
  }
  const { data: userData, error: userError } = await supabase.auth.getUser()
  if (userError || !userData.user) {
    throw new Error('You must be signed in to update your profile picture.')
  }
  const extension = avatarFile.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${userData.user.id}/${crypto.randomUUID()}.${extension}`
  const upload = await supabase.storage.from('user-avatars').upload(path, avatarFile, {
    cacheControl: '3600',
    contentType: avatarFile.type,
    upsert: false,
  })
  if (upload.error) throw new Error(upload.error.message)
  const avatarUrl = supabase.storage.from('user-avatars').getPublicUrl(path).data.publicUrl
  const { error: updateError } = await supabase.auth.updateUser({
    data: { avatar_url: avatarUrl },
  })
  if (updateError) throw new Error(updateError.message)
  return avatarUrl
}

export async function removeUserAvatar(): Promise<void> {
  const { error } = await supabase.auth.updateUser({
    data: { avatar_url: null },
  })
  if (error) throw new Error(error.message)
}
