import { createContext, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button, Card, Icon, Message, Segment } from 'semantic-ui-react'
import { Search, UtensilsCrossed } from 'lucide-react'
import FoodLoader from '../components/FoodLoader'
import GoogleMapPicker from '../components/GoogleMapPicker'
import {
  DIETARY_TAG_OPTIONS,
  createPublicOrder,
  getPublicLoyaltyBalance,
  getPublicOrderStatus,
  getPublicRestaurant,
  getPublishedMenu,
  submitPublicPaymentCheckout,
  subscribeToPublicOrder,
  type MenuCategory,
  type MenuItem,
  type MenuModifierGroup,
  type PublicLoyaltyBalance,
  type PublicOrderResponse,
  type PublicOrderStatus,
  type PublicRestaurant,
  type SelectedModifier,
} from '../lib/data-services'
import './PublicOrdering.css'

type CartLine = {
  lineKey: string
  item: MenuItem
  quantity: number
  modifiers: SelectedModifier[]
  notes?: string
}

type RecentOrderRecord = {
  orderId: string
  orderReference: string
  total: number
  createdAt: string
}

type PublicOrderContextValue = {
  restaurant: PublicRestaurant | null
  categories: MenuCategory[]
  menu: MenuItem[]
  cart: CartLine[]
  loading: boolean
  error: string | null
  add: (item: MenuItem, quantity?: number, notes?: string, modifiers?: SelectedModifier[]) => void
  setQuantity: (lineKey: string, quantity: number) => void
  clear: () => void
  total: number
  currency: string
}

function buildCartLineKey(itemId: string, modifiers: SelectedModifier[], notes?: string) {
  const modKey = modifiers
    .map((m) => `${m.groupName}:${m.optionName}`)
    .sort()
    .join('|')
  return `${itemId}::${modKey}::${(notes ?? '').trim()}`
}

function isHappyHourActive(item: MenuItem): boolean {
  if (item.happy_hour_price == null || !item.happy_hour_start || !item.happy_hour_end) return false
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const cur = `${hh}:${mm}`
  const start = item.happy_hour_start.slice(0, 5)
  const end = item.happy_hour_end.slice(0, 5)
  if (start <= end) return cur >= start && cur <= end
  return cur >= start || cur <= end
}

function effectiveItemPrice(item: MenuItem): number {
  return isHappyHourActive(item) && item.happy_hour_price != null ? item.happy_hour_price : item.price
}

function lineUnitPrice(line: CartLine) {
  const modTotal = line.modifiers.reduce((sum, m) => sum + (Number(m.priceDelta) || 0), 0)
  return effectiveItemPrice(line.item) + modTotal
}

function buildPublicWhatsAppUrl(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, '')
  const normalized = digits.startsWith('0') && digits.length === 10 ? `256${digits.slice(1)}` : digits
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
}

function parseModifierGroups(item: MenuItem): MenuModifierGroup[] {
  return Array.isArray(item.modifier_groups) ? (item.modifier_groups as unknown as MenuModifierGroup[]) : []
}

function dietaryLabel(tagId: string): string {
  return DIETARY_TAG_OPTIONS.find((t) => t.id === tagId)?.label ?? tagId
}

function readRecentOrders(slug: string | undefined): RecentOrderRecord[] {
  if (!slug) return []
  try {
    const raw = localStorage.getItem(`fairprice-recent-orders-${slug}`)
    return raw ? (JSON.parse(raw) as RecentOrderRecord[]) : []
  } catch {
    return []
  }
}

function saveRecentOrder(slug: string | undefined, entry: RecentOrderRecord) {
  if (!slug) return
  try {
    const existing = readRecentOrders(slug).filter((r) => r.orderId !== entry.orderId)
    localStorage.setItem(`fairprice-recent-orders-${slug}`, JSON.stringify([entry, ...existing].slice(0, 3)))
  } catch {
    // ignore storage errors
  }
}

const PublicOrderContext = createContext<PublicOrderContextValue | null>(null)

function usePublicOrder() {
  const value = useContext(PublicOrderContext)
  if (!value) throw new Error('Public ordering must be used within PublicOrderProvider')
  return value
}

function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
}

function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const earthRadiusKm = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function formatDistanceLabel(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m away`
  if (km < 10) return `${km.toFixed(1)} km away`
  return `${Math.round(km)} km away`
}

function PublicOrderProvider({ children }: { children: ReactNode }) {
  const { restaurantSlug = '' } = useParams()
  const [restaurant, setRestaurant] = useState<PublicRestaurant | null>(null)
  const [categories, setCategories] = useState<MenuCategory[]>([])
  const [menu, setMenu] = useState<MenuItem[]>([])
  const [cart, setCart] = useState<CartLine[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([getPublicRestaurant(restaurantSlug), getPublishedMenu(restaurantSlug)])
      .then(([nextRestaurant, nextMenu]) => {
        if (!active) return
        setRestaurant(nextRestaurant)
        setCategories(nextMenu.categories)
        setMenu(nextMenu.items)
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'This restaurant is unavailable.')
      })
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [restaurantSlug])

  const value = useMemo<PublicOrderContextValue>(() => ({
    restaurant,
    categories,
    menu,
    cart,
    loading,
    error,
    add: (item, quantity = 1, notes, modifiers = []) => setCart((current) => {
      const lineKey = buildCartLineKey(item.id, modifiers, notes)
      const existing = current.find((line) => line.lineKey === lineKey)
      if (existing) {
        return current.map((line) => line.lineKey === lineKey
          ? { ...line, quantity: Math.min(99, line.quantity + quantity) }
          : line)
      }
      return [...current, { lineKey, item, quantity, modifiers, notes }]
    }),
    setQuantity: (lineKey, quantity) => setCart((current) =>
      quantity > 0
        ? current.map((line) => line.lineKey === lineKey ? { ...line, quantity: Math.min(99, quantity) } : line)
        : current.filter((line) => line.lineKey !== lineKey)),
    clear: () => setCart([]),
    total: cart.reduce((sum, line) => sum + lineUnitPrice(line) * line.quantity, 0),
    currency: restaurant?.currency ?? 'UGX',
  }), [restaurant, categories, menu, cart, loading, error])

  return <PublicOrderContext.Provider value={value}>{children}</PublicOrderContext.Provider>
}

function MenuPhoto({ src, className = '', eager = false }: { src: string | null | undefined; className?: string; eager?: boolean }) {
  const [failedSource, setFailedSource] = useState<string | null>(null)
  return src && failedSource !== src
    ? <img className={`public-menu-photo ${className}`} src={src} alt="" loading={eager ? 'eager' : 'lazy'} onError={() => setFailedSource(src)} />
    : <div className={`public-menu-photo menu-image-placeholder ${className}`} aria-hidden="true"><UtensilsCrossed size={36} strokeWidth={1.4} /></div>
}

function PublicLayout({ children }: { children: ReactNode }) {
  const { restaurant, cart } = usePublicOrder()
  const { restaurantSlug } = useParams()
  const { search, pathname } = useLocation()
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }, [pathname])
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  return (
    <div className="public-ordering">
      <header className="public-header">
        <Link to={`/r/${restaurantSlug}${search}`} className="public-brand">
          {restaurant?.logo_url
            ? <img src={restaurant.logo_url} alt={`${restaurant.name} logo`} />
            : <span className="public-brand-mark">{(restaurant?.name?.trim()[0] ?? 'F').toUpperCase()}</span>}
          <span><strong>{restaurant?.name ?? 'FairPrice Restaurant'}</strong><small>Order online</small></span>
        </Link>
        <Button as={Link} to={`/r/${restaurantSlug}/cart${search}`} basic className="cart-link">
          <Icon name="shopping basket" /> Cart <b>{cartCount}</b>
        </Button>
      </header>
      <span className="public-sr-only" role="status" aria-live="polite">{cartCount} {cartCount === 1 ? 'item' : 'items'} in cart</span>
      {children}
      <footer className="public-footer">Powered by FairPrice Restaurant OS</footer>
    </div>
  )
}

function PublicUnavailable() {
  const { error } = usePublicOrder()
  const text = error?.toLowerCase().includes('active') ? 'This restaurant is not taking orders right now.' : 'This ordering link is invalid or unavailable.'
  return <Segment className="public-state"><span className="public-state-icon">!</span><h1>Ordering unavailable</h1><p>{text}</p></Segment>
}

function PublicEdgeState({ title, message }: { title: string; message: string }) {
  return <Segment className="public-state"><span className="public-state-icon">!</span><h1>{title}</h1><p>{message}</p></Segment>
}

function MenuPage() {
  const { categories, menu, loading, error, restaurant, currency, add, clear, cart } = usePublicOrder()
  const { restaurantSlug } = useParams()
  const { search } = useLocation()
  const navigate = useNavigate()
  const [showMap, setShowMap] = useState(false)
  const [activeDietary, setActiveDietary] = useState<string>('ALL')
  const [menuQuery, setMenuQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('ALL')
  const [reorderingId, setReorderingId] = useState<string | null>(null)
  const recentOrders = useMemo(() => readRecentOrders(restaurantSlug), [restaurantSlug])
  const [distanceKm, setDistanceKm] = useState<number | null>(null)
  const [locatingDistance, setLocatingDistance] = useState(false)
  const [distanceError, setDistanceError] = useState<string | null>(null)

  const restaurantLat = restaurant?.latitude ?? null
  const restaurantLng = restaurant?.longitude ?? null

  const requestDistance = () => {
    if (restaurantLat == null || restaurantLng == null || !navigator.geolocation) {
      setDistanceError('Location is not available in this browser.')
      return
    }
    setLocatingDistance(true)
    setDistanceError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setDistanceKm(
          haversineDistanceKm(
            position.coords.latitude,
            position.coords.longitude,
            restaurantLat,
            restaurantLng,
          ),
        )
        setLocatingDistance(false)
      },
      () => {
        setDistanceError('Location permission denied.')
        setLocatingDistance(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  useEffect(() => {
    if (restaurantLat == null || restaurantLng == null) return
    if (!navigator.permissions?.query) return
    let active = true
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (active && status.state === 'granted') {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              if (!active) return
              setDistanceKm(
                haversineDistanceKm(
                  position.coords.latitude,
                  position.coords.longitude,
                  restaurantLat,
                  restaurantLng,
                ),
              )
            },
            () => undefined,
            { enableHighAccuracy: true, timeout: 10000 },
          )
        }
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [restaurantLat, restaurantLng])
  const availableDietaryTags = useMemo(() => {
    const present = new Set<string>()
    for (const item of menu) {
      for (const tag of item.dietary_tags ?? []) {
        present.add(tag)
      }
    }
    return DIETARY_TAG_OPTIONS.filter((t) => present.has(t.id))
  }, [menu])

  const availableCategories = useMemo(() => categories.filter((category) => menu.some((item) => item.category_id === category.id)), [categories, menu])
  const hasUncategorized = menu.some((item) => !categories.some((category) => category.id === item.category_id))
  const filteredMenu = useMemo(() => {
    const query = menuQuery.trim().toLocaleLowerCase()
    return menu.filter((item) => {
      const category = categories.find((entry) => entry.id === item.category_id)
      const inCategory = activeCategory === 'ALL' || (activeCategory === 'OTHER' ? !category : item.category_id === activeCategory)
      const inDietary = activeDietary === 'ALL' || (item.dietary_tags ?? []).includes(activeDietary)
      const matchesQuery = !query || [item.name, item.description, category?.name].some((value) => value?.toLocaleLowerCase().includes(query))
      return inCategory && inDietary && matchesQuery
    })
  }, [menu, categories, activeCategory, activeDietary, menuQuery])

  const resetFilters = () => {
    setMenuQuery('')
    setActiveCategory('ALL')
    setActiveDietary('ALL')
  }

  const groupedSections = useMemo(() => {
    const sections: Array<{ id: string; title: string; items: MenuItem[] }> = []
    const categorizedItemIds = new Set<string>()

    for (const category of categories) {
      const categoryItems = filteredMenu.filter((item) => item.category_id === category.id)
      if (categoryItems.length > 0) {
        sections.push({ id: category.id, title: category.name, items: categoryItems })
        categoryItems.forEach((item) => categorizedItemIds.add(item.id))
      }
    }

    const remainingItems = filteredMenu.filter((item) => !categorizedItemIds.has(item.id))
    if (remainingItems.length > 0) {
      sections.push({
        id: 'uncategorized',
        title: sections.length === 0 ? 'Our menu' : 'More favourites',
        items: remainingItems,
      })
    }

    return sections
  }, [categories, filteredMenu])

  const handleOneTapReorder = async (recent: RecentOrderRecord) => {
    setReorderingId(recent.orderId)
    try {
      const status = await getPublicOrderStatus(recent.orderId, recent.orderReference)
      clear()
      for (const line of status.items) {
        const match =
          (line.menuItemId ? menu.find((m) => m.id === line.menuItemId) : undefined) ??
          menu.find((m) => m.name.toLowerCase() === line.itemName.toLowerCase())
        if (match) {
          add(match, line.quantity, line.notes ?? undefined, line.selectedModifiers ?? [])
        }
      }
      navigate(`/r/${restaurantSlug}/cart${search}`)
    } catch {
      navigate(`/r/${restaurantSlug}/order/${recent.orderId}/tracking?ref=${encodeURIComponent(recent.orderReference)}`)
    } finally {
      setReorderingId(null)
    }
  }

  if (loading) return (
    <main className="public-main" role="status" aria-live="polite">
      <div className="public-loading-message"><FoodLoader /><p>Loading menu…</p></div>
      <div className="menu-grid menu-grid-skeleton" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => <div className="menu-card-skeleton" key={index}><span /><div><i /><i /><i /></div></div>)}
      </div>
    </main>
  )
  if (error || !restaurant) return <PublicUnavailable />

  return (
    <main className={`public-main public-menu-page${cart.length ? ' has-cart' : ''}`}>
      <section className="public-hero">
        <h1>Choose something delicious</h1>
        <p>{restaurant.address ?? 'Freshly prepared, made for your table.'}</p>
        {(restaurant.latitude != null && restaurant.longitude != null) || restaurant.address ? (
          <div className="public-location-actions">
            <button
              type="button"
              className="public-map-toggle"
              onClick={() => setShowMap((open) => !open)}
            >
              {showMap ? 'Hide map' : 'View on map'}
            </button>
            <a
              className="public-directions-link"
              href={
                restaurant.latitude != null && restaurant.longitude != null
                  ? `https://www.google.com/maps/dir/?api=1&destination=${restaurant.latitude},${restaurant.longitude}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(restaurant.address ?? restaurant.name)}`
              }
              target="_blank"
              rel="noreferrer"
            >
              Get directions ↗
            </a>
            {restaurant.latitude != null && restaurant.longitude != null && (
              distanceKm != null ? (
                <span className="public-distance-badge" aria-live="polite">
                  📍 {formatDistanceLabel(distanceKm)}
                </span>
              ) : (
                <button
                  type="button"
                  className="public-map-toggle"
                  onClick={requestDistance}
                  disabled={locatingDistance}
                >
                  {locatingDistance ? 'Locating…' : 'Check distance'}
                </button>
              )
            )}
          </div>
        ) : null}
        {distanceError && <p className="public-distance-error">{distanceError}</p>}
        {showMap && (
          <div className="public-map-wrap">
            <iframe
              title={`${restaurant.name} location`}
              className="public-map-iframe"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              src={
                restaurant.latitude != null && restaurant.longitude != null
                  ? `https://www.openstreetmap.org/export/embed.html?bbox=${restaurant.longitude - 0.008}%2C${restaurant.latitude - 0.006}%2C${restaurant.longitude + 0.008}%2C${restaurant.latitude + 0.006}&layer=mapnik&marker=${restaurant.latitude}%2C${restaurant.longitude}`
                  : `https://maps.google.com/maps?q=${encodeURIComponent(restaurant.address ?? restaurant.name)}&z=15&output=embed`
              }
            />
          </div>
        )}
      </section>
      {recentOrders.length > 0 && menu.length > 0 && (
        <section className="recent-reorder-bar" aria-label="Recent orders">
          <div>
            <strong>Ordered before?</strong>
            <small>Tap to load your previous order into the cart</small>
          </div>
          <div className="recent-reorder-chips">
            {recentOrders.map((recent) => (
              <button
                key={recent.orderId}
                type="button"
                className="public-map-toggle"
                disabled={reorderingId === recent.orderId}
                onClick={() => void handleOneTapReorder(recent)}
              >
                {reorderingId === recent.orderId ? 'Loading…' : `Reorder ${recent.orderReference}`}
              </button>
            ))}
          </div>
        </section>
      )}
      {menu.length > 0 && <section className="public-menu-filters" aria-label="Menu filters">
        <div className="public-filter-fields">
          <label className="public-search-field">
            <span>Search menu</span>
            <span className="public-search-input"><Search size={18} aria-hidden="true" /><input type="search" value={menuQuery} onChange={(event) => setMenuQuery(event.target.value)} placeholder="Find a dish or drink" /></span>
          </label>
          <label className="public-category-field">
            <span>Category</span>
            <select aria-label="Category" value={activeCategory} onChange={(event) => setActiveCategory(event.target.value)}>
              <option value="ALL">All categories</option>
              {availableCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              {hasUncategorized && <option value="OTHER">Other items</option>}
            </select>
          </label>
        </div>
        {availableDietaryTags.length > 0 && (
        <div className="dietary-filter-bar" role="group" aria-label="Filter by dietary preference">
          <button
            type="button"
            className={`dietary-filter-pill${activeDietary === 'ALL' ? ' is-selected' : ''}`}
            aria-pressed={activeDietary === 'ALL'}
            onClick={() => setActiveDietary('ALL')}
          >
            All
          </button>
          {availableDietaryTags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              className={`dietary-filter-pill${activeDietary === tag.id ? ' is-selected' : ''}`}
              aria-pressed={activeDietary === tag.id}
              onClick={() => setActiveDietary(tag.id)}
            >
              {tag.label}
            </button>
          ))}
        </div>
        )}
        <div className="public-filter-results">
          <span role="status" aria-live="polite">{filteredMenu.length} {filteredMenu.length === 1 ? 'item' : 'items'} available</span>
          {(menuQuery || activeCategory !== 'ALL' || activeDietary !== 'ALL') && <button type="button" className="public-reset-filters" onClick={resetFilters}>Clear filters</button>}
        </div>
      </section>}
      {menu.length === 0 ? <div className="empty-menu"><h2>Menu coming soon</h2><p>There are no published items available yet.</p></div> : filteredMenu.length === 0 ? <div className="empty-menu public-no-matches"><h2>No matching menu items</h2><p>Try another search or clear your filters.</p><Button basic onClick={resetFilters}>Reset filters</Button></div> : groupedSections.map((section) => (
        <section className="menu-section" key={section.id}>
          <h2>{section.title}</h2>
          <div className="menu-grid">
            {section.items.map((item) => {
              const groups = parseModifierGroups(item)
              const hasRequired = groups.some((g) => g.required)
              return (
                <Card className="menu-card" key={item.id}>
                  <MenuPhoto src={item.image_url} />
                  <Card.Content className="menu-card-body">
                    <Card.Header as="h3">{item.name}</Card.Header>
                    {(item.dietary_tags?.length ?? 0) > 0 && (
                      <div className="dietary-badge-row">
                        {item.dietary_tags.map((tag) => (
                          <span className="dietary-badge" key={tag}>{dietaryLabel(tag)}</span>
                        ))}
                      </div>
                    )}
                    <Card.Description>{item.description ?? 'Prepared fresh to order.'}</Card.Description>
                    {isHappyHourActive(item) && item.happy_hour_price != null ? (
                      <div className="happy-hour-price-row">
                        <span className="happy-hour-badge">⚡ Happy Hour</span>
                        <strong>{formatMoney(item.happy_hour_price, currency)}</strong>
                        <s>{formatMoney(item.price, currency)}</s>
                      </div>
                    ) : (
                      <strong>{formatMoney(item.price, currency)}</strong>
                    )}
                    <div className="menu-card-actions">
                      <Link to={`/r/${restaurantSlug}/item/${item.id}${search}`}>
                        {groups.length > 0 ? 'Customize' : 'Details'}
                      </Link>
                      {hasRequired ? (
                        <Button as={Link} to={`/r/${restaurantSlug}/item/${item.id}${search}`} primary size="small">
                          Choose options
                        </Button>
                      ) : (
                        <Button primary size="small" aria-label={`Add ${item.name} to cart`} onClick={() => add(item)}>Add</Button>
                      )}
                    </div>
                  </Card.Content>
                </Card>
              )
            })}
          </div>
        </section>
      ))}
      {cart.length > 0 && <Button as={Link} to={`/r/${restaurantSlug}/cart${search}`} className="floating-cart"><Icon name="shopping basket" /><span>View cart · {cart.reduce((sum, line) => sum + line.quantity, 0)} items</span><strong>{formatMoney(cart.reduce((sum, line) => sum + lineUnitPrice(line) * line.quantity, 0), currency)}</strong></Button>}
    </main>
  )
}

function ItemPage() {
  const { menu, currency, add, loading } = usePublicOrder()
  const { restaurantSlug, '*': publicPath } = useParams()
  const itemId = publicPath?.split('/')[1]
  const { search } = useLocation()
  const navigate = useNavigate()
  const item = menu.find((entry) => entry.id === itemId)
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, string[]>>({})
  const [modError, setModError] = useState<string | null>(null)
  if (loading) return <main className="public-main" role="status"><div className="public-loading-message"><FoodLoader /><p>Loading menu item…</p></div></main>
  if (!item) return <PublicUnavailable />

  const modifierGroups = parseModifierGroups(item)

  const toggleOption = (group: MenuModifierGroup, optionName: string) => {
    setModError(null)
    setSelectedByGroup((prev) => {
      const current = prev[group.name] ?? []
      if (group.maxSelect === 1) {
        return { ...prev, [group.name]: current.includes(optionName) && !group.required ? [] : [optionName] }
      }
      if (current.includes(optionName)) {
        return { ...prev, [group.name]: current.filter((n) => n !== optionName) }
      }
      if (current.length >= group.maxSelect) {
        return prev
      }
      return { ...prev, [group.name]: [...current, optionName] }
    })
  }

  const chosenModifiers: SelectedModifier[] = []
  for (const group of modifierGroups) {
    const names = selectedByGroup[group.name] ?? []
    for (const optName of names) {
      const opt = group.options.find((o) => o.name === optName)
      if (opt) {
        chosenModifiers.push({
          groupName: group.name,
          optionName: opt.name,
          priceDelta: Number(opt.priceDelta) || 0,
        })
      }
    }
  }
  const unitPrice = effectiveItemPrice(item) + chosenModifiers.reduce((sum, m) => sum + m.priceDelta, 0)

  const handleAddToOrder = () => {
    const missing = modifierGroups.find((g) => g.required && (selectedByGroup[g.name]?.length ?? 0) === 0)
    if (missing) {
      setModError(`Please choose an option for "${missing.name}".`)
      return
    }
    add(item, quantity, notes.trim() || undefined, chosenModifiers)
    navigate(`/r/${restaurantSlug}${search}`)
  }

  return <main className="public-main detail-page"><Button as={Link} to={`/r/${restaurantSlug}${search}`} basic className="back-link"><Icon name="arrow left" /> Back to menu</Button>
    <MenuPhoto src={item.image_url} className="detail-image" eager />
    <p className="public-eyebrow">MENU ITEM</p><h1>{item.name}</h1>
    {(item.dietary_tags?.length ?? 0) > 0 && (
      <div className="dietary-badge-row" style={{ marginBottom: 8 }}>
        {item.dietary_tags.map((tag) => (
          <span className="dietary-badge" key={tag}>{dietaryLabel(tag)}</span>
        ))}
      </div>
    )}
    <strong className="detail-price">{formatMoney(unitPrice, currency)}</strong><p>{item.description ?? 'Prepared fresh to order.'}</p>
    {modifierGroups.map((group) => {
      const selected = selectedByGroup[group.name] ?? []
      return (
        <div className="item-modifier-group" key={group.id}>
          <div className="item-modifier-head">
            <strong>{group.name}</strong>
            <span>{group.required ? 'Required' : 'Optional'} · {group.maxSelect === 1 ? 'Choose 1' : `Up to ${group.maxSelect}`}</span>
          </div>
          <div className="item-modifier-options">
            {group.options.map((opt) => {
              const isSelected = selected.includes(opt.name)
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`item-modifier-option${isSelected ? ' is-selected' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => toggleOption(group, opt.name)}
                >
                  <span>{opt.name}</span>
                  {opt.priceDelta > 0 && <small>+{formatMoney(opt.priceDelta, currency)}</small>}
                </button>
              )
            })}
          </div>
        </div>
      )
    })}
    {modError && <Message negative className="form-error" role="alert">{modError}</Message>}
    <label className="field-label" htmlFor="item-notes">Notes for the kitchen</label><textarea id="item-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Any preferences or allergies?" />
    <div className="quantity-row"><Button basic icon="minus" aria-label="Decrease quantity" onClick={() => setQuantity(Math.max(1, quantity - 1))} /><b>{quantity}</b><Button basic icon="plus" aria-label="Increase quantity" onClick={() => setQuantity(Math.min(99, quantity + 1))} /><Button primary className="primary-button" onClick={handleAddToOrder}>Add to order · {formatMoney(unitPrice * quantity, currency)}</Button></div>
  </main>
}

function CartPage() {
  const { cart, setQuantity, total, currency } = usePublicOrder()
  const { restaurantSlug } = useParams()
  const { search } = useLocation()
  const itemCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  return <main className="public-main public-cart-page">
    <div className="page-heading"><div><h1>Review your cart</h1><p>{itemCount} {itemCount === 1 ? 'item' : 'items'}</p></div><Link to={`/r/${restaurantSlug}${search}`}>Add more</Link></div>
    {cart.length === 0 ? <div className="empty-menu"><h2>Your cart is empty</h2><Button as={Link} to={`/r/${restaurantSlug}${search}`} primary className="primary-button inline-button">Browse menu</Button></div> :
      <div className="public-cart-layout">
        <div className="cart-list">{cart.map((line) => <article className="cart-line" key={line.lineKey}>
          <MenuPhoto src={line.item.image_url} className="cart-photo" />
          <div className="cart-line-description"><h3>{line.item.name}</h3>
            {line.modifiers.length > 0 && <p className="cart-line-mods">{line.modifiers.map((m) => `${m.groupName}: ${m.optionName}`).join(' · ')}</p>}
            {line.notes && <p>{line.notes}</p>}
            <small>{formatMoney(lineUnitPrice(line), currency)} each</small>
          </div>
          <strong>{formatMoney(lineUnitPrice(line) * line.quantity, currency)}</strong>
          <div className="quantity-row compact"><Button basic icon="minus" aria-label={`Decrease ${line.item.name} quantity`} onClick={() => setQuantity(line.lineKey, line.quantity - 1)} /><b>{line.quantity}</b><Button basic icon="plus" aria-label={`Increase ${line.item.name} quantity`} onClick={() => setQuantity(line.lineKey, line.quantity + 1)} /></div>
        </article>)}</div>
        <aside className="public-cart-summary" aria-label="Order summary"><h2>Order summary</h2><div className="cart-total"><span>Total</span><strong>{formatMoney(total, currency)}</strong></div><Button as={Link} to={`/r/${restaurantSlug}/checkout${search}`} primary className="primary-button checkout-button">Continue to checkout</Button></aside>
      </div>}
  </main>
}

function CheckoutPage() {
  const { cart, total, currency, restaurant, clear } = usePublicOrder()
  const { restaurantSlug } = useParams()
  const { search } = useLocation()
  const [searchParams] = useSearchParams()
  const [orderType, setOrderType] = useState<'DINE_IN' | 'REMOTE'>(searchParams.get('orderType') === 'REMOTE' ? 'REMOTE' : 'DINE_IN')
  const [fulfillment, setFulfillment] = useState<'PICKUP' | 'DELIVERY'>('PICKUP')
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [notes, setNotes] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null)
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null)
  const [loyalty, setLoyalty] = useState<PublicLoyaltyBalance | null>(null)
  const [redeemPoints, setRedeemPoints] = useState(false)
  const [error, setError] = useState<string | null>(null); const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    const cleanPhone = phone.replace(/\s+/g, '')
    if (!restaurantSlug || cleanPhone.length < 7) {
      setLoyalty(null)
      setRedeemPoints(false)
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      void getPublicLoyaltyBalance(restaurantSlug, cleanPhone).then((bal) => {
        if (active) setLoyalty(bal)
      })
    }, 350)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [restaurantSlug, phone])

  const maxRedeemablePoints = loyalty
    ? Math.min(loyalty.pointsBalance, Math.floor((total * 0.5) / (loyalty.pointValue || 50)))
    : 0
  const loyaltyDiscount = redeemPoints && maxRedeemablePoints > 0
    ? maxRedeemablePoints * (loyalty?.pointValue || 50)
    : 0
  const finalTotal = Math.max(0, total - loyaltyDiscount)
  const qrToken = searchParams.get('qrToken') ?? undefined; const tableId = searchParams.get('tableId') ?? undefined; const seatId = searchParams.get('seatId') ?? undefined
  const deliveryDistanceKm =
    restaurant?.latitude != null &&
    restaurant?.longitude != null &&
    deliveryLat != null &&
    deliveryLng != null
      ? haversineDistanceKm(restaurant.latitude, restaurant.longitude, deliveryLat, deliveryLng)
      : null
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(null); setSubmitting(true)
    try {
      const isDelivery = orderType === 'REMOTE' && fulfillment === 'DELIVERY'
      const response = await createPublicOrder({
        restaurantSlug: restaurantSlug ?? '',
        orderType,
        items: cart.map((line) => ({
          menuItemId: line.item.id,
          quantity: line.quantity,
          modifiers: line.modifiers,
          notes: line.notes,
        })),
        qrToken,
        tableId,
        seatId,
        customerName: name || undefined,
        customerPhone: phone || undefined,
        notes: notes || undefined,
        deliveryAddress: isDelivery ? deliveryAddress.trim() || undefined : undefined,
        deliveryLatitude: isDelivery ? deliveryLat : null,
        deliveryLongitude: isDelivery ? deliveryLng : null,
        redeemLoyaltyPoints: redeemPoints ? maxRedeemablePoints : 0,
      })
      clear()
      sessionStorage.setItem(`fairprice-order-${response.orderId}`, JSON.stringify(response))
      saveRecentOrder(restaurantSlug, {
        orderId: response.orderId,
        orderReference: response.orderReference,
        total: response.total,
        createdAt: new Date().toISOString(),
      })
      const params = new URLSearchParams(search)
      params.set('ref', response.orderReference)
      const nextSearch = `?${params.toString()}`
      const target = response.paymentRequired
        ? `/r/${restaurantSlug}/order/${response.orderId}/payment-pending${nextSearch}`
        : `/r/${restaurantSlug}/order/${response.orderId}/confirmation${nextSearch}`
      navigate(target, { state: response })
    } catch (reason: unknown) { setError(reason instanceof Error ? reason.message : 'We could not submit your order.') } finally { setSubmitting(false) }
  }
  if (!restaurant || cart.length === 0) return <CartPage />
  return <main className="public-main checkout-page"><Link to={`/r/${restaurantSlug}/cart${search}`} className="back-link">← Back to cart</Link><p className="public-eyebrow">CHECKOUT</p><h1>How would you like to order?</h1>
    <form onSubmit={submit}><div className="order-type-toggle" role="group" aria-label="Order type"><button type="button" className={`order-choice${orderType === 'DINE_IN' ? ' selected' : ''}`} aria-pressed={orderType === 'DINE_IN'} onClick={() => setOrderType('DINE_IN')}>Dine in<small>Order to your table</small></button><button type="button" className={`order-choice${orderType === 'REMOTE' ? ' selected' : ''}`} aria-pressed={orderType === 'REMOTE'} onClick={() => setOrderType('REMOTE')}>Remote order<small>Pay before collection</small></button></div>
      {orderType === 'REMOTE' && (
        <>
          <div className="form-grid"><label>Name<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required /></label><label>Phone<input type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required /></label></div>
          <div className="fulfillment-toggle" role="group" aria-label="Remote order fulfillment">
            <button type="button" className={`order-choice${fulfillment === 'PICKUP' ? ' selected' : ''}`} aria-pressed={fulfillment === 'PICKUP'} onClick={() => setFulfillment('PICKUP')}>Pickup<small>Collect at the counter</small></button>
            <button type="button" className={`order-choice${fulfillment === 'DELIVERY' ? ' selected' : ''}`} aria-pressed={fulfillment === 'DELIVERY'} onClick={() => setFulfillment('DELIVERY')}>Delivery<small>Drop a pin for your address</small></button>
          </div>
          {fulfillment === 'DELIVERY' && (
            <div className="delivery-location-box">
              <label>
                Delivery address / landmark
                <input
                  value={deliveryAddress}
                  onChange={(event) => setDeliveryAddress(event.target.value)}
                  placeholder="e.g. Plot 14, Acacia Avenue or near Kabale Stadium"
                  required
                />
              </label>
              <GoogleMapPicker
                address={deliveryAddress}
                latitude={deliveryLat}
                longitude={deliveryLng}
                onChange={(next) => {
                  if (next.address !== undefined) setDeliveryAddress(next.address)
                  setDeliveryLat(next.latitude)
                  setDeliveryLng(next.longitude)
                }}
              />
              {deliveryDistanceKm != null && (
                <p className="delivery-distance-note">
                  Estimated distance from {restaurant.name}: <strong>{formatDistanceLabel(deliveryDistanceKm)}</strong>
                </p>
              )}
            </div>
          )}
        </>
      )}
      {loyalty && loyalty.pointsBalance > 0 && (
        <div className="loyalty-redeem-box">
          <div>
            <strong>Loyalty Rewards · {loyalty.pointsBalance} pts</strong>
            <small>
              {maxRedeemablePoints > 0
                ? `Redeem ${maxRedeemablePoints} pts for ${formatMoney(maxRedeemablePoints * loyalty.pointValue, currency)} off`
                : 'Earn points on this order'}
            </small>
          </div>
          {maxRedeemablePoints > 0 && (
            <label className="loyalty-toggle">
              <input
                type="checkbox"
                checked={redeemPoints}
                onChange={(event) => setRedeemPoints(event.target.checked)}
              />
              Apply discount
            </label>
          )}
        </div>
      )}
      <label className="field-label" htmlFor="order-notes">Order notes</label><textarea id="order-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Anything we should know?" />
      {orderType === 'DINE_IN' && !qrToken && <p className="checkout-warning">Scan a valid table QR code before placing a dine-in order.</p>}
      {error && <Message negative className="form-error" role="alert">{error}</Message>}<div className="public-checkout-breakdown"><h2>Order summary</h2><ul>{cart.map((line) => <li key={line.lineKey}><span>{line.quantity} × {line.item.name}</span><strong>{formatMoney(lineUnitPrice(line) * line.quantity, currency)}</strong></li>)}</ul><div className="checkout-summary"><span>Total to pay{loyaltyDiscount > 0 ? ` (saved ${formatMoney(loyaltyDiscount, currency)})` : ''}</span><strong>{formatMoney(finalTotal, currency)}</strong></div></div><Button primary type="submit" className="primary-button checkout-button" disabled={submitting || (orderType === 'DINE_IN' && !qrToken)} loading={submitting} aria-busy={submitting}>{submitting ? 'Placing order…' : orderType === 'REMOTE' ? `Continue to payment · ${formatMoney(finalTotal, currency)}` : `Place dine-in order · ${formatMoney(finalTotal, currency)}`}</Button>
    </form>
  </main>
}

function usePublicOrderId() {
  const { '*': publicPath } = useParams()
  const [section, orderId] = (publicPath ?? '').split('/')
  return section === 'order' ? (orderId ?? '') : ''
}

function readStoredOrder(orderId: string | undefined, state: unknown): PublicOrderResponse | null {
  if (state && typeof state === 'object' && 'orderId' in state && 'orderReference' in state) {
    return state as PublicOrderResponse
  }
  if (!orderId) return null
  const raw = sessionStorage.getItem(`fairprice-order-${orderId}`)
  if (!raw) return null
  try {
    return JSON.parse(raw) as PublicOrderResponse
  } catch {
    return null
  }
}

function OrderResultPage() {
  const location = useLocation()
  const { restaurantSlug } = useParams()
  const { currency } = usePublicOrder()
  const orderId = usePublicOrderId()
  const stored = readStoredOrder(orderId, location.state)
  if (!stored) return <PublicUnavailable />
  return (
    <main className="public-main public-result">
      <span className="result-check">✓</span>
      <p className="public-eyebrow">ORDER CONFIRMED</p>
      <h1>Thanks, your order is in</h1>
      <p>The restaurant has received your order and will begin preparing it shortly.</p>
      <div className="order-reference">
        <small>Order reference</small>
        <strong>{stored.orderReference}</strong>
        <span>{formatMoney(stored.total, currency)}</span>
      </div>
      <Link
        className="primary-button checkout-button"
        to={`/r/${restaurantSlug}/order/${stored.orderId}/tracking${location.search}`}
      >
        Track your order
      </Link>
    </main>
  )
}

function PaymentPendingPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { restaurantSlug } = useParams()
  const [searchParams] = useSearchParams()
  const { currency } = usePublicOrder()
  const orderId = usePublicOrderId()
  const stored = readStoredOrder(orderId, location.state)
  const orderReference = stored?.orderReference ?? searchParams.get('ref') ?? ''

  const [method, setMethod] = useState<'MOBILE_MONEY' | 'CARD'>('MOBILE_MONEY')
  const [phone, setPhone] = useState('')
  const [splitMode, setSplitMode] = useState<'FULL' | 'SPLIT'>('FULL')
  const [splitWay, setSplitWay] = useState<number>(2)
  const [customShare, setCustomShare] = useState<string>('')
  const [paidAmount, setPaidAmount] = useState<number>(0)
  const [remainingAmount, setRemainingAmount] = useState<number>(stored?.total ?? 0)
  const [partialMessage, setPartialMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!orderId || !orderReference) return
    let active = true
    getPublicOrderStatus(orderId, orderReference)
      .then((status) => {
        if (!active) return
        setPaidAmount(status.paidAmount ?? 0)
        setRemainingAmount(status.remainingAmount ?? status.total)
      })
      .catch(() => undefined)
    return () => { active = false }
  }, [orderId, orderReference])

  if (!orderId || !orderReference) return <PublicUnavailable />

  const orderTotal = stored?.total ?? remainingAmount + paidAmount
  const activeRemaining = remainingAmount > 0 ? remainingAmount : orderTotal
  const computedShare =
    splitMode === 'FULL'
      ? activeRemaining
      : customShare.trim() !== ''
        ? Math.min(activeRemaining, Math.max(1, Number(customShare) || activeRemaining))
        : Math.min(activeRemaining, Number((activeRemaining / splitWay).toFixed(2)))

  async function handlePay(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setPartialMessage(null)
    setSubmitting(true)
    try {
      const result = await submitPublicPaymentCheckout({
        orderId,
        orderReference,
        method,
        phone: method === 'MOBILE_MONEY' ? phone : undefined,
        splitAmount: splitMode === 'SPLIT' ? computedShare : undefined,
      })
      if (result.paymentStatus === 'CONFIRMED') {
        navigate(`/r/${restaurantSlug}/order/${orderId}/payment-succeeded${location.search}`, {
          state: stored,
        })
      } else if (result.paymentStatus === 'PARTIAL') {
        setPaidAmount(result.paidAmount ?? paidAmount + computedShare)
        setRemainingAmount(result.remainingAmount ?? Math.max(0, activeRemaining - computedShare))
        setCustomShare('')
        setPartialMessage(
          `Share of ${formatMoney(computedShare, currency)} confirmed! Remaining balance: ${formatMoney(result.remainingAmount ?? 0, currency)}.`,
        )
      } else {
        navigate(`/r/${restaurantSlug}/order/${orderId}/payment-failed${location.search}`, {
          state: stored,
        })
      }
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Unable to process payment.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="public-main public-result">
      <span className="result-check">…</span>
      <p className="public-eyebrow">ONLINE PAYMENT</p>
      <h1>Complete your payment</h1>
      <p>Pay now so the kitchen can confirm and start preparing your remote order.</p>
      <div className="order-reference">
        <small>Order reference</small>
        <strong>{orderReference}</strong>
        {orderTotal > 0 && <span>Total: {formatMoney(orderTotal, currency)}</span>}
        {paidAmount > 0 && (
          <small style={{ color: 'var(--accent-strong)', fontWeight: 700 }}>
            Paid: {formatMoney(paidAmount, currency)} · Remaining: {formatMoney(activeRemaining, currency)}
          </small>
        )}
      </div>

      {partialMessage && (
        <Message positive style={{ maxWidth: 460, margin: '12px auto 0' }}>
          {partialMessage}
        </Message>
      )}

      <form className="payment-checkout-box" onSubmit={(event) => void handlePay(event)}>
        <div className="payment-method-grid">
          <button
            type="button"
            className={`payment-method-card ${splitMode === 'FULL' ? 'selected' : ''}`}
            aria-pressed={splitMode === 'FULL'}
            onClick={() => setSplitMode('FULL')}
          >
            <strong>Pay full balance</strong>
            <small>{formatMoney(activeRemaining, currency)}</small>
          </button>
          <button
            type="button"
            className={`payment-method-card ${splitMode === 'SPLIT' ? 'selected' : ''}`}
            aria-pressed={splitMode === 'SPLIT'}
            onClick={() => setSplitMode('SPLIT')}
          >
            <strong>Split the bill</strong>
            <small>Pay your share now</small>
          </button>
        </div>

        {splitMode === 'SPLIT' && (
          <div className="split-bill-panel">
            <div className="split-presets">
              {[2, 3, 4].map((ways) => (
                <button
                  key={ways}
                  type="button"
                  className={`split-preset-btn${customShare === '' && splitWay === ways ? ' is-selected' : ''}`}
                  onClick={() => {
                    setCustomShare('')
                    setSplitWay(ways)
                  }}
                >
                  ÷ {ways} ({formatMoney(activeRemaining / ways, currency)})
                </button>
              ))}
            </div>
            <label>
              Or enter custom amount ({currency})
              <input
                type="number"
                min="1"
                max={activeRemaining}
                step="0.01"
                placeholder={`Up to ${activeRemaining}`}
                value={customShare}
                onChange={(event) => setCustomShare(event.target.value)}
              />
            </label>
          </div>
        )}

        <div className="payment-method-grid">
          <button
            type="button"
            className={`payment-method-card ${method === 'MOBILE_MONEY' ? 'selected' : ''}`}
            aria-pressed={method === 'MOBILE_MONEY'}
            onClick={() => setMethod('MOBILE_MONEY')}
          >
            <strong>Mobile Money</strong>
            <small>MTN MoMo or Airtel Money</small>
          </button>
          <button
            type="button"
            className={`payment-method-card ${method === 'CARD' ? 'selected' : ''}`}
            aria-pressed={method === 'CARD'}
            onClick={() => setMethod('CARD')}
          >
            <strong>Card Checkout</strong>
            <small>Visa or Mastercard</small>
          </button>
        </div>

        {method === 'MOBILE_MONEY' && (
          <label>
            Mobile Money phone number
            <input
              type="tel"
              placeholder="e.g. 0772 123 456"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </label>
        )}

        {error && (
          <Message negative className="form-error" role="alert">
            {error}
          </Message>
        )}

        <Button
          primary
          type="submit"
          className="primary-button checkout-button"
          loading={submitting}
          disabled={submitting}
        >
          {submitting
            ? 'Processing payment…'
            : computedShare > 0
              ? `Pay ${formatMoney(computedShare, currency)}`
              : 'Pay now'}
        </Button>

        <Link
          className="back-link"
          style={{ textAlign: 'center' }}
          to={`/r/${restaurantSlug}/order/${orderId}/tracking${location.search}`}
        >
          View live order status
        </Link>
      </form>
    </main>
  )
}

function PaymentStatusPage({ status }: { status: 'succeeded' | 'failed' }) {
  const { restaurantSlug } = useParams()
  const location = useLocation()
  const orderId = usePublicOrderId()
  const succeeded = status === 'succeeded'
  return (
    <main className="public-main public-result">
      <span className={`result-check ${succeeded ? '' : 'result-failed'}`}>
        {succeeded ? '✓' : '!'}
      </span>
      <p className="public-eyebrow">PAYMENT {status.toUpperCase()}</p>
      <h1>{succeeded ? 'Payment confirmed' : 'Payment failed'}</h1>
      <p>
        {succeeded
          ? 'Your payment was received and the restaurant can begin preparing your order.'
          : 'Your payment was not completed. You can try again or contact the restaurant.'}
      </p>
      {succeeded && orderId ? (
        <Link
          className="primary-button checkout-button"
          to={`/r/${restaurantSlug}/order/${orderId}/tracking${location.search}`}
        >
          Track your order
        </Link>
      ) : (
        <Link
          className="primary-button checkout-button"
          to={
            orderId
              ? `/r/${restaurantSlug}/order/${orderId}/payment-pending${location.search}`
              : `/r/${restaurantSlug}/checkout${location.search}`
          }
        >
          Try payment again
        </Link>
      )}
      <Link className="back-link" to={`/r/${restaurantSlug}${location.search}`}>
        Order something else
      </Link>
    </main>
  )
}

function trackingHeadline(status: PublicOrderStatus['status']) {
  switch (status) {
    case 'RECEIVED':
      return 'Order received by restaurant'
    case 'ACCEPTED':
      return 'Order accepted by kitchen'
    case 'PREPARING':
      return 'Kitchen is preparing your order'
    case 'READY':
      return 'Your order is ready!'
    case 'SERVED':
      return 'Served to your table'
    case 'COLLECTED':
      return 'Order collected'
    case 'REJECTED':
      return 'Order was rejected'
    case 'CANCELLED':
      return 'Order was cancelled'
    default:
      return 'Order status'
  }
}

function TrackingPage() {
  const { restaurantSlug } = useParams()
  const { menu, add, clear } = usePublicOrder()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const orderId = usePublicOrderId()
  const stored = readStoredOrder(orderId, location.state)

  const initialRef = stored?.orderReference ?? searchParams.get('ref') ?? ''
  const [orderRef, setOrderRef] = useState(initialRef)
  const [refInput, setRefInput] = useState(initialRef)
  const [liveOrder, setLiveOrder] = useState<PublicOrderStatus | null>(null)
  const [loading, setLoading] = useState(Boolean(initialRef))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!orderId || !orderRef) {
      setLoading(false)
      return
    }
    let active = true
    const fetchStatus = async () => {
      try {
        const result = await getPublicOrderStatus(orderId, orderRef)
        if (!active) return
        setLiveOrder(result)
        setError(null)
      } catch (reason: unknown) {
        if (!active) return
        setError(reason instanceof Error ? reason.message : 'Unable to load order tracking.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void fetchStatus()
    const unsubscribe = subscribeToPublicOrder(orderId, () => {
      void fetchStatus()
    })
    const poll = window.setInterval(() => {
      void fetchStatus()
    }, 5000)

    return () => {
      active = false
      unsubscribe()
      window.clearInterval(poll)
    }
  }, [orderId, orderRef])

  if (!orderId) return <PublicUnavailable />

  if (!orderRef) {
    return (
      <main className="public-main public-result">
        <span className="result-check">↗</span>
        <p className="public-eyebrow">ORDER TRACKING</p>
        <h1>Track your order</h1>
        <p>Enter your order reference to view live kitchen updates.</p>
        <form
          className="tracking-ref-form"
          onSubmit={(event) => {
            event.preventDefault()
            const trimmed = refInput.trim().toUpperCase()
            if (!trimmed) return
            const next = new URLSearchParams(searchParams)
            next.set('ref', trimmed)
            setSearchParams(next)
            setLoading(true)
            setOrderRef(trimmed)
          }}
        >
          <input
            aria-label="Order reference"
            placeholder="e.g. FP-20261214-ABCD"
            value={refInput}
            onChange={(event) => setRefInput(event.target.value)}
            required
          />
          <Button primary type="submit" className="primary-button checkout-button">
            Check live status
          </Button>
        </form>
      </main>
    )
  }

  if (loading && !liveOrder) {
    return (
      <main className="public-main public-result">
        <FoodLoader />
        <p>Loading live order status…</p>
      </main>
    )
  }

  if (error && !liveOrder) {
    return (
      <main className="public-main public-result">
        <span className="result-check result-failed">!</span>
        <p className="public-eyebrow">ORDER TRACKING</p>
        <h1>Order not found</h1>
        <p>{error}</p>
        <Link className="back-link" to={`/r/${restaurantSlug}${location.search}`}>
          Back to menu
        </Link>
      </main>
    )
  }

  if (!liveOrder) return <PublicUnavailable />

  const terminalBad = liveOrder.status === 'REJECTED' || liveOrder.status === 'CANCELLED'
  const stageOrder = ['RECEIVED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'COLLECTED']
  const currentIdx = stageOrder.indexOf(liveOrder.status)
  const steps = [
    { key: 'RECEIVED', label: 'Received', done: currentIdx >= 0 },
    { key: 'ACCEPTED', label: 'Accepted', done: currentIdx >= 1 },
    { key: 'PREPARING', label: 'Preparing', done: currentIdx >= 2 },
    {
      key: 'READY',
      label: currentIdx >= 4 ? (liveOrder.orderType === 'DINE_IN' ? 'Served' : 'Collected') : 'Ready',
      done: currentIdx >= 3,
    },
  ]

  return (
    <main className="public-main public-result">
      <div className="tracking-live-badge">
        <i />
        Live order updates
      </div>
      <p className="public-eyebrow">ORDER {liveOrder.orderReference}</p>
      <h1>{trackingHeadline(liveOrder.status)}</h1>
      <p>
        {terminalBad
          ? 'Please contact restaurant staff if you have questions about this order.'
          : 'This page updates automatically as the kitchen progresses your order.'}
      </p>

      {terminalBad ? (
        <Message negative style={{ maxWidth: 460, margin: '16px auto' }}>
          Status: <strong>{liveOrder.status}</strong>
        </Message>
      ) : (
        <div className="tracking-steps four-step">
          {steps.map((step, index) => {
            const isCurrent =
              (index === 0 && liveOrder.status === 'RECEIVED') ||
              (index === 1 && liveOrder.status === 'ACCEPTED') ||
              (index === 2 && liveOrder.status === 'PREPARING') ||
              (index === 3 && ['READY', 'SERVED', 'COLLECTED'].includes(liveOrder.status))
            return (
              <span
                key={step.key}
                className={isCurrent ? 'current' : step.done ? 'done' : ''}
                aria-current={isCurrent ? 'step' : undefined}
              >
                {step.label}
              </span>
            )
          })}
        </div>
      )}

      {liveOrder.orderType === 'REMOTE' && liveOrder.paymentStatus !== 'CONFIRMED' && !terminalBad && (
        <div style={{ margin: '12px auto', maxWidth: 460 }}>
          <Link
            className="primary-button checkout-button"
            to={`/r/${restaurantSlug}/order/${liveOrder.orderId}/payment-pending${location.search}`}
          >
            {liveOrder.paymentStatus === 'PARTIAL'
              ? `Pay remaining balance · ${formatMoney(liveOrder.remainingAmount ?? liveOrder.total, liveOrder.currency)}`
              : `Complete online payment · ${formatMoney(liveOrder.total, liveOrder.currency)}`}
          </Link>
        </div>
      )}

      <div className="tracking-summary">
        <div className="tracking-summary-head">
          <strong>Order summary</strong>
          <span>
            {liveOrder.paymentStatus === 'CONFIRMED'
              ? 'Paid'
              : liveOrder.paymentStatus === 'PARTIAL'
                ? `Partially paid (${formatMoney(liveOrder.paidAmount ?? 0, liveOrder.currency)})`
                : liveOrder.orderType === 'REMOTE'
                  ? 'Payment pending'
                  : 'Pay at table / counter'}
          </span>
        </div>
        <div className="tracking-items">
          {liveOrder.items.map((item, idx) => (
            <div className="tracking-item-row" key={`${item.itemName}-${idx}`}>
              <span>
                <strong>{item.quantity}×</strong> {item.itemName}
                {item.selectedModifiers && item.selectedModifiers.length > 0 && (
                  <small className="tracking-item-sub">
                    {item.selectedModifiers.map((m) => `${m.groupName}: ${m.optionName}`).join(' · ')}
                  </small>
                )}
                {item.notes && <small className="tracking-item-sub">Note: {item.notes}</small>}
              </span>
              <span>{formatMoney(item.lineTotal, liveOrder.currency)}</span>
            </div>
          ))}
        </div>
        <div className="tracking-total-row">
          <span>Total</span>
          <strong>{formatMoney(liveOrder.total, liveOrder.currency)}</strong>
        </div>
      </div>

      {(liveOrder.loyaltyPointsEarned ?? 0) > 0 && (
        <p style={{ marginTop: 10, fontSize: 13, color: 'var(--accent-strong)', fontWeight: 600 }}>
          🎁 You earned {liveOrder.loyaltyPointsEarned} loyalty point(s) on this order!
        </p>
      )}

      {liveOrder.restaurantPhone && (
        <a
          className="whatsapp-order-link"
          href={buildPublicWhatsAppUrl(
            liveOrder.restaurantPhone,
            `Hi ${liveOrder.restaurantName ?? ''}, checking on my order ${liveOrder.orderReference} (${formatMoney(liveOrder.total, liveOrder.currency)}).`,
          )}
          target="_blank"
          rel="noreferrer"
        >
          Message restaurant on WhatsApp ↗
        </a>
      )}

      {menu.length > 0 && (
        <Button
          type="button"
          basic
          className="reorder-button"
          onClick={() => {
            clear()
            for (const line of liveOrder.items) {
              const match =
                (line.menuItemId ? menu.find((m) => m.id === line.menuItemId) : undefined) ??
                menu.find((m) => m.name.toLowerCase() === line.itemName.toLowerCase())
              if (match) {
                add(match, line.quantity, line.notes ?? undefined, line.selectedModifiers ?? [])
              }
            }
            navigate(`/r/${restaurantSlug}/cart${location.search}`)
          }}
        >
          One-tap reorder
        </Button>
      )}

      <Link className="back-link" to={`/r/${restaurantSlug}${location.search}`}>
        Order something else
      </Link>
    </main>
  )
}

export function PublicOrderingRoutes() {
  const { restaurantSlug } = useParams()
  return <PublicOrderProvider key={restaurantSlug}><PublicLayout><PublicOrderingPage /></PublicLayout></PublicOrderProvider>
}

function PublicOrderingPage() {
  const { pathname } = useLocation()
  if (pathname.endsWith('/cart')) return <CartPage />
  if (pathname.endsWith('/checkout')) return <CheckoutPage />
  if (pathname.endsWith('/confirmation')) return <OrderResultPage />
  if (pathname.endsWith('/payment-pending')) return <PaymentPendingPage />
  if (pathname.endsWith('/payment-succeeded')) return <PaymentStatusPage status="succeeded" />
  if (pathname.endsWith('/payment-failed')) return <PaymentStatusPage status="failed" />
  if (pathname.endsWith('/invalid-qr')) return <PublicEdgeState title="Invalid QR code" message="This table QR code is invalid or has been revoked. Ask the restaurant for a current code." />
  if (pathname.endsWith('/inactive-table')) return <PublicEdgeState title="Table is not accepting orders" message="This table or seat is currently inactive. Please ask restaurant staff for help." />
  if (pathname.endsWith('/not-taking-orders')) return <PublicEdgeState title="Restaurant is not taking orders" message="Ordering is temporarily paused. Please try again later." />
  if (pathname.endsWith('/ordering-unavailable')) return <PublicEdgeState title="Ordering unavailable" message="Online ordering is not available for this restaurant right now." />
  if (pathname.endsWith('/tracking')) return <TrackingPage />
  if (pathname.includes('/item/')) return <ItemPage key={pathname} />
  return <MenuPage />
}
