import { useWorkspaceRead } from '../internal/hooks/useWorkspaceRead'
import { ReadStatus, SaveNotice } from '../internal/components/ReadStatus'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button, Header, Segment, Statistic, Table } from 'semantic-ui-react'
import AppShell from '../components/AppShell'
import ProfileAvatarManager from '../components/ProfileAvatarManager'
import GoogleMapPicker from '../components/GoogleMapPicker'
import { DIETARY_TAG_OPTIONS, changeOwnerSubscriptionPlan, createQrCode, getOwnerBillingData, getOwnerWorkspace, getPosConnection, inviteManager, recordPhysicalPayment, removeManagerAccess, revokeManagerInvitation, revokeQrCode, saveMenuCategory, saveMenuItem, savePosConnection, saveRestaurantSettings, saveRestaurantTable, saveSeat, syncOrderToPos, testPosConnection, updateManagerInvitation, type MenuModifierGroup, type OwnerBillingData, type OwnerWorkspaceData, type PosConnection, type PosProvider } from '../lib/data-services'
import QRCode from 'qrcode'
import { EmptyState, WorkspaceLoadingState } from './StatePage'
import './OwnerWorkspaceSection.css'

function money(value: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
}

function titleFromPath(path: string) {
  const titles: Record<string, string> = {
    orders: 'Orders and customers',
    menu: 'Menu and categories',
    tables: 'Tables and seats',
    'qr-codes': 'QR codes',
    staff: 'Staff and managers',
    payments: 'Payments',
    reports: 'Sales reports',
    billing: 'Subscription and billing',
    settings: 'Restaurant settings',
  }
  return titles[path.split('/')[2]] ?? 'Owner workspace'
}

export default function OwnerWorkspaceSection() {
  const location = useLocation()
  const [notice, setNotice] = useState<string | null>(null)
  const state = useWorkspaceRead(getOwnerWorkspace)
  const { data, loading, refresh } = state
  if (loading) return <AppShell><WorkspaceLoadingState message="Loading workspace section…" /></AppShell>
  if (!data) return <AppShell><section className="owner-section-state"><h1>Section unavailable</h1><ReadStatus state={state} /></section></AppShell>
  const section = location.pathname.split('/')[2] ?? ''
  function saved(message?: string) {
    setNotice(message ?? null)
    void refresh()
  }
  return (
    <AppShell workspaceName={data.restaurant.name} workspaceLocation={data.restaurant.address ?? 'Restaurant workspace'}>
      <ReadStatus state={state} />
      <SaveNotice message={notice} clear={setNotice} />
      <OwnerSectionContent data={data} section={section} onSaved={saved} />
    </AppShell>
  )
}

function OwnerSectionContent({ data, section, onSaved }: { data: OwnerWorkspaceData; section: string; onSaved: (message?: string) => void }) {
  const { restaurant, orders } = data
  const currency = restaurant.currency
  const heading = titleFromPath(`/owner/${section}`)
  if (section === 'orders') return <Section title={heading} description="Review recent customer orders, service status, and external POS sync."><OrdersManager data={data} currency={currency} onSaved={onSaved} /></Section>
  if (section === 'menu') return <Section title={heading} description="Create categories and manage every menu item component."><MenuManager data={data} currency={currency} onSaved={onSaved} /></Section>
  if (section === 'tables') return <Section title={heading} description="Create tables and add seats for dine-in ordering."><TableManager data={data} onSaved={onSaved} /></Section>
  if (section === 'staff') return <Section title={heading} description="Invite staff by email, edit pending invitations, and remove restaurant access."><StaffManager data={data} onSaved={onSaved} /></Section>
  if (section === 'payments') return <Section title={heading} description="Record and reconcile customer payments received by the restaurant."><PaymentManager data={data} currency={currency} onSaved={onSaved} /></Section>
  if (section === 'reports') return <Section title={heading} description="Analyze completed sales and download the underlying order ledger for spreadsheets."><ReportManager orders={orders} currency={currency} restaurantName={restaurant.name} /></Section>
  if (section === 'billing') return <Section title={heading} description="Manage your restaurant subscription plan, billing cycle, and invoice history."><BillingManager data={data} currency={currency} onSaved={onSaved} /></Section>
  if (section === 'qr-codes') return <Section title={heading} description="Generate, download, and revoke dine-in QR codes for tables and seats."><QrManager data={data} onSaved={onSaved} /></Section>
  if (section === 'settings') return <Section title={heading} description="Update the restaurant profile used by your workspace and public ordering page."><ProfileAvatarManager /><SettingsManager restaurant={restaurant} onSaved={onSaved} /><PosConnectionManager restaurantId={restaurant.id} /></Section>
  return <Section title={heading} description="This owner workspace section is ready for its next workflow module." />
}

function PaymentManager({ data, currency, onSaved }: { data: OwnerWorkspaceData; currency: string; onSaved: (message?: string) => void }) {
  const [orderId, setOrderId] = useState('')
  const [method, setMethod] = useState<'CASH' | 'MOBILE_MONEY' | 'CARD' | 'OTHER'>('CASH')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pendingOrders = data.orders.filter((order) => !data.payments.some((payment) => payment.order_id === order.id && payment.status === 'CONFIRMED') && !['COLLECTED', 'CANCELLED'].includes(order.status))
  const confirmed = data.payments.filter((payment) => payment.status === 'CONFIRMED')
  const visible = filter === 'ALL' ? data.payments : data.payments.filter((payment) => payment.status === filter)
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError(null)
    try {
      const order = data.orders.find((item) => item.id === orderId)
      if (!order) throw new Error('Select an order to record payment for.')
      await recordPhysicalPayment(data.restaurant.id, orderId, Number(amount), method, reference)
      setOrderId(''); setAmount(''); setReference(''); onSaved('Payment recorded.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to record payment.') } finally { setSaving(false) }
  }
  return <div className="owner-manager">
    {error && <div role="alert" className="owner-form-error">{error}</div>}
    <div className="owner-stat-grid"><Stat label="Confirmed payments" value={confirmed.length} /><Stat label="Collected revenue" value={money(confirmed.reduce((sum, payment) => sum + payment.amount, 0), currency)} /><Stat label="Orders awaiting payment" value={pendingOrders.length} /></div>
    <form className="owner-form-card" onSubmit={submit}><h2>Record customer payment</h2><div className="owner-form-grid"><label>Order<select required value={orderId} onChange={(event) => { setOrderId(event.target.value); const order = data.orders.find((item) => item.id === event.target.value); if (order) setAmount(String(order.total)) }}><option value="">Select unpaid order</option>{pendingOrders.map((order) => <option key={order.id} value={order.id}>{order.order_reference} · {money(order.total, currency)}</option>)}</select></label><label>Method<select value={method} onChange={(event) => setMethod(event.target.value as typeof method)}><option value="CASH">Cash</option><option value="MOBILE_MONEY">Mobile money</option><option value="CARD">Card</option><option value="OTHER">Other</option></select></label><label>Amount ({currency})<input required min="0.01" step="0.01" type="number" value={amount} onChange={(event) => setAmount(event.target.value)} /></label><label>Reference (optional)<input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Receipt or provider reference" /></label></div><div className="owner-form-actions"><button type="submit" aria-busy={saving} disabled={saving || !orderId}>{saving ? 'Recording…' : 'Record payment'}</button></div></form>
    <div className="owner-manager-list"><div className="owner-section-heading"><div><h2>Payment ledger</h2><span>Customer payments only; subscription billing is shown separately.</span></div><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="ALL">All statuses</option><option value="CONFIRMED">Confirmed</option><option value="PENDING">Pending</option><option value="FAILED">Failed</option><option value="REFUNDED">Refunded</option></select></div><DataTable headers={['Order', 'Method', 'Amount', 'Status', 'Recorded']} rows={visible.map((payment) => [data.orders.find((order) => order.id === payment.order_id)?.order_reference ?? 'Unknown order', payment.method, money(payment.amount, currency), payment.status, new Date(payment.created_at).toLocaleDateString()])} empty="No restaurant payments recorded yet." /></div>
  </div>
}

function ReportManager({ orders, currency, restaurantName }: { orders: OwnerWorkspaceData['orders']; currency: string; restaurantName: string }) {
  const completed = orders.filter((order) => ['SERVED', 'COLLECTED'].includes(order.status))
  const daily = new Map<string, { orders: number; sales: number }>()
  completed.forEach((order) => {
    const day = order.created_at.slice(0, 10)
    const current = daily.get(day) ?? { orders: 0, sales: 0 }
    daily.set(day, { orders: current.orders + 1, sales: current.sales + order.total })
  })
  const trend = [...daily.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-14)
  const maxSales = Math.max(...trend.map(([, value]) => value.sales), 1)
  const statusCounts = new Map<string, number>()
  orders.forEach((order) => statusCounts.set(order.status, (statusCounts.get(order.status) ?? 0) + 1))
  const downloadCsv = () => {
    const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`
    const rows = [
      ['Order reference', 'Created at', 'Order type', 'Customer', 'Status', 'Subtotal', 'Total', 'Currency'],
      ...orders.map((order) => [order.order_reference, order.created_at, order.order_type, order.customer_name ?? '', order.status, order.subtotal, order.total, currency]),
    ]
    const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${restaurantName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-sales-report.csv`
    link.click()
    URL.revokeObjectURL(url)
  }
  return <div className="owner-report">
    <div className="owner-report-actions"><button type="button" onClick={downloadCsv}>Download CSV</button><span>{orders.length} orders included · completed sales drive the chart</span></div>
    <div className="owner-stat-grid"><Stat label="Completed orders" value={completed.length} /><Stat label="Gross sales" value={money(completed.reduce((sum, order) => sum + order.total, 0), currency)} /><Stat label="Average order" value={money(completed.length ? completed.reduce((sum, order) => sum + order.total, 0) / completed.length : 0, currency)} /></div>
    <div className="owner-report-card"><h2>Daily sales trend</h2>{trend.length ? <div className="sales-chart" aria-label="Daily completed sales chart">{trend.map(([day, value]) => <div className="sales-chart-column" key={day}><span className="sales-chart-value">{money(value.sales, currency)}</span><div className="sales-chart-bar" style={{ height: `${Math.max((value.sales / maxSales) * 170, 6)}px` }} /><small>{day.slice(5)}</small><em>{value.orders} order{value.orders === 1 ? '' : 's'}</em></div>)}</div> : <EmptyState title="No completed sales yet" message="Completed orders will appear here as sales are served or collected." />}</div>
    <div className="owner-report-card"><h2>Order status breakdown</h2><div className="report-status-grid">{[...statusCounts.entries()].map(([status, count]) => <div key={status}><strong>{count}</strong><span>{status.replaceAll('_', ' ')}</span></div>)}</div></div>
  </div>
}

function QrManager({ data, onSaved }: { data: OwnerWorkspaceData; onSaved: (message?: string) => void }) {
  const [tableId, setTableId] = useState(data.tables[0]?.id ?? '')
  const [seatId, setSeatId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tokens, setTokens] = useState<Record<string, string>>({})
  const create = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError(null)
    try {
      const result = await createQrCode(data.restaurant.id, tableId, seatId || null)
      setTokens((current) => ({ ...current, [result.qrCode.id]: result.token })); onSaved('QR code created.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to create QR code.') } finally { setSaving(false) }
  }
  const urlFor = (qr: OwnerWorkspaceData['qrCodes'][number]) => {
    const token = tokens[qr.id]
    return token ? `${window.location.origin}/r/${data.restaurant.public_slug}?qrToken=${encodeURIComponent(token)}&tableId=${qr.table_id ?? ''}&seatId=${qr.seat_id ?? ''}` : ''
  }
  const download = async (qr: OwnerWorkspaceData['qrCodes'][number]) => {
    const url = urlFor(qr)
    if (!url) { setError('This QR code was created before this browser session and cannot be downloaded. Revoke it and generate a replacement.'); return }
    const dataUrl = await QRCode.toDataURL(url, { width: 720, margin: 2 })
    const link = document.createElement('a'); link.href = dataUrl; link.download = `qr-${qr.table_id ?? 'table'}.png`; link.click()
  }
  const revoke = async (id: string) => {
    setSaving(true); setError(null)
    try { await revokeQrCode(id); onSaved('QR code revoked.') } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to revoke QR code.') } finally { setSaving(false) }
  }
  const table = (id: string | null) => data.tables.find((item) => item.id === id)?.name ?? 'Unknown table'
  const seat = (id: string | null) => data.seats.find((item) => item.id === id)?.name ?? 'All seats'
  return <div className="owner-manager">{error && <div role="alert" className="owner-form-error">{error}</div>}<form className="owner-form-card" onSubmit={create}><h2>Generate dine-in QR code</h2><div className="owner-form-grid"><label>Table<select required value={tableId} onChange={(event) => setTableId(event.target.value)}><option value="">Select table</option>{data.tables.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Seat (optional)<select value={seatId} onChange={(event) => setSeatId(event.target.value)}><option value="">All seats at this table</option>{data.seats.filter((item) => item.table_id === tableId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div><div className="owner-form-actions"><button type="submit" aria-busy={saving} disabled={saving || !tableId}>{saving ? 'Generating…' : 'Generate QR code'}</button></div><small>Generate one table QR or a seat-specific QR. Keep QR tokens private because they authorize dine-in ordering context.</small></form><div className="owner-manager-list"><h2>QR inventory</h2>{data.qrCodes.length ? data.qrCodes.map((qr) => <div className="owner-list-row" key={qr.id}><span><strong>{table(qr.table_id)} · {seat(qr.seat_id)}</strong><small>{qr.is_active ? 'Active' : 'Revoked'} · created {new Date(qr.created_at).toLocaleDateString()}</small></span><div className="owner-row-actions">{qr.is_active && tokens[qr.id] && <button type="button" className="owner-secondary-button" onClick={() => download(qr)}>Download PNG</button>}{qr.is_active && <button type="button" className="owner-secondary-button" disabled={saving} onClick={() => revoke(qr.id)}>Revoke</button>}</div></div>) : <EmptyState title="No QR codes yet" message="Generate a QR code after creating tables and seats." />}</div></div>
}

function SettingsManager({ restaurant, onSaved }: { restaurant: OwnerWorkspaceData['restaurant']; onSaved: (message?: string) => void }) {
  const [name, setName] = useState(restaurant.name)
  const [slug, setSlug] = useState(restaurant.public_slug)
  const [phone, setPhone] = useState(restaurant.phone ?? '')
  const [address, setAddress] = useState(restaurant.address ?? '')
  const [latitude, setLatitude] = useState<number | null>(restaurant.latitude ?? null)
  const [longitude, setLongitude] = useState<number | null>(restaurant.longitude ?? null)
  const [timezone, setTimezone] = useState(restaurant.timezone)
  const [currency, setCurrency] = useState(restaurant.currency)
  const [logoFile, setLogoFile] = useState<File | undefined>(undefined)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!logoFile) {
      setPreviewUrl(null)
      return
    }
    const objectUrl = URL.createObjectURL(logoFile)
    setPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [logoFile])

  const displayedLogo = removeLogo ? null : (previewUrl ?? restaurant.logo_url)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setMessage(null); setError(null)
    try {
      await saveRestaurantSettings(
        restaurant.id,
        {
          name: name.trim(),
          public_slug: slug.trim().toLowerCase(),
          phone: phone.trim() || null,
          address: address.trim() || null,
          latitude,
          longitude,
          timezone: timezone.trim(),
          currency: currency.trim().toUpperCase(),
          ...(removeLogo ? { logo_url: null } : {}),
        },
        logoFile,
      )
      setLogoFile(undefined)
      setRemoveLogo(false)
      setMessage('Restaurant settings saved.')
      onSaved()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save restaurant settings.') } finally { setSaving(false) }
  }
  return (
    <form className="owner-form-card owner-settings-form" onSubmit={submit}>
      {error && <div role="alert" className="owner-form-error">{error}</div>}
      {message && <div role="status" className="owner-form-success">{message}</div>}
      <div className="owner-logo-field">
        <div className="owner-logo-preview">
          {displayedLogo
            ? <img src={displayedLogo} alt={`${name || restaurant.name} logo`} />
            : <span className="owner-logo-fallback">{(name.trim()[0] || restaurant.name.trim()[0] || 'F').toUpperCase()}</span>}
        </div>
        <div className="owner-logo-controls">
          <label>
            Restaurant logo
            <input
              accept="image/*"
              type="file"
              onChange={(event) => {
                const file = event.target.files?.[0]
                setLogoFile(file)
                if (file) setRemoveLogo(false)
              }}
            />
          </label>
          <small>
            {logoFile
              ? `Selected: ${logoFile.name}`
              : 'Displayed in your workspace and digital menus (PNG, JPG, WebP, or SVG, max 5 MB).'}
          </small>
          {displayedLogo && (
            <div className="owner-row-actions">
              <button
                type="button"
                className="owner-secondary-button"
                onClick={() => { setLogoFile(undefined); setRemoveLogo(true) }}
              >
                Remove logo
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="owner-form-grid">
        <label>Restaurant name<input required value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Public URL slug<input required pattern="[a-z0-9-]+" value={slug} onChange={(event) => setSlug(event.target.value.replace(/[^a-z0-9-]/g, '-'))} /></label>
        <label>Phone<input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        <label>Address<input value={address} onChange={(event) => setAddress(event.target.value)} /></label>
        <label>Timezone<input required value={timezone} onChange={(event) => setTimezone(event.target.value)} /></label>
        <label>Currency<input required maxLength={3} value={currency} onChange={(event) => setCurrency(event.target.value)} /></label>
      </div>
      <GoogleMapPicker
        address={address}
        latitude={latitude}
        longitude={longitude}
        onChange={(next) => {
          if (next.address !== undefined) setAddress(next.address)
          setLatitude(next.latitude)
          setLongitude(next.longitude)
        }}
      />
      <div className="owner-form-actions"><button type="submit" aria-busy={saving} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button></div>
      <small>Restaurant status: {restaurant.status}. Status and approval are controlled by the platform.</small>
    </form>
  )
}


function PosConnectionManager({ restaurantId }: { restaurantId: string }) {
  const [connection, setConnection] = useState<PosConnection | null>(null)
  const [provider, setProvider] = useState<PosProvider>('WEBHOOK')
  const [enabled, setEnabled] = useState(false)
  const [endpointUrl, setEndpointUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [externalStoreId, setExternalStoreId] = useState('')
  const [odooDatabase, setOdooDatabase] = useState('')
  const [odooUsername, setOdooUsername] = useState('')
  const [loyversePaymentTypeId, setLoyversePaymentTypeId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    getPosConnection(restaurantId)
      .then((result) => {
        if (!active || !result) return
        setConnection(result)
        setProvider((result.provider as PosProvider) || 'WEBHOOK')
        setEnabled(result.enabled)
        setEndpointUrl(result.endpoint_url ?? '')
        setApiKey(result.api_key ?? '')
        setWebhookSecret(result.webhook_secret ?? '')
        setExternalStoreId(result.external_store_id ?? '')
        const cfg = (result.config ?? {}) as Record<string, unknown>
        setOdooDatabase(typeof cfg.odooDatabase === 'string' ? cfg.odooDatabase : '')
        setOdooUsername(typeof cfg.odooUsername === 'string' ? cfg.odooUsername : '')
        setLoyversePaymentTypeId(typeof cfg.loyversePaymentTypeId === 'string' ? cfg.loyversePaymentTypeId : '')
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load POS integration.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [restaurantId])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setMessage(null); setError(null)
    try {
      const saved = await savePosConnection(restaurantId, {
        provider,
        enabled,
        endpoint_url: endpointUrl.trim() || null,
        api_key: apiKey.trim() || null,
        webhook_secret: webhookSecret.trim() || null,
        external_store_id: externalStoreId.trim() || null,
        config: {
          ...(odooDatabase.trim() ? { odooDatabase: odooDatabase.trim() } : {}),
          ...(odooUsername.trim() ? { odooUsername: odooUsername.trim() } : {}),
          ...(loyversePaymentTypeId.trim() ? { loyversePaymentTypeId: loyversePaymentTypeId.trim() } : {}),
        },
      })
      setConnection(saved)
      setMessage('POS integration settings saved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to save POS settings.')
    } finally {
      setSaving(false)
    }
  }

  const runTest = async () => {
    setTesting(true); setMessage(null); setError(null)
    try {
      const result = await testPosConnection(restaurantId)
      if (!result.ok) {
        setError(result.error ?? 'POS connection test failed.')
      } else {
        setMessage(result.note ?? `POS connection test succeeded (${result.provider ?? provider}).`)
      }
      const refreshed = await getPosConnection(restaurantId)
      if (refreshed) setConnection(refreshed)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to test POS connection.')
    } finally {
      setTesting(false)
    }
  }

  return (
    <form className="owner-form-card owner-settings-form" onSubmit={submit} style={{ marginTop: '1.5rem' }}>
      <h2>POS Integration (Optional)</h2>
      <p style={{ marginBottom: '1rem', opacity: 0.8 }}>
        Restaurant OS runs standalone by default. Enable a POS connector to forward confirmed orders to an external POS system.
      </p>
      {error && <div role="alert" className="owner-form-error">{error}</div>}
      {message && <div role="status" className="owner-form-success">{message}</div>}
      {loading ? (
        <p>Loading POS settings…</p>
      ) : (
        <>
          <div className="owner-form-grid">
            <label>
              Provider
              <select value={provider} onChange={(event) => setProvider(event.target.value as PosProvider)}>
                <option value="WEBHOOK">Generic Webhook (HMAC-SHA256)</option>
                <option value="LOYVERSE">Loyverse POS</option>
                <option value="ODOO">Odoo POS</option>
              </select>
            </label>
            <label>
              External store / outlet ID
              <input value={externalStoreId} onChange={(event) => setExternalStoreId(event.target.value)} placeholder="Optional store identifier" />
            </label>
            {provider === 'WEBHOOK' ? (
              <>
                <label>
                  Webhook endpoint URL
                  <input type="url" value={endpointUrl} onChange={(event) => setEndpointUrl(event.target.value)} placeholder="https://pos.example.com/webhooks/orders" />
                </label>
                <label>
                  Signing secret
                  <input type="password" value={webhookSecret} onChange={(event) => setWebhookSecret(event.target.value)} placeholder="Shared HMAC-SHA256 secret" />
                </label>
              </>
            ) : (
              <>
                <label>
                  API key / token
                  <input type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={`${provider} API token`} />
                </label>
                <label>
                  API base URL {provider === 'ODOO' ? '(required for Odoo)' : '(optional)'}
                  <input
                    type="url"
                    value={endpointUrl}
                    onChange={(event) => setEndpointUrl(event.target.value)}
                    placeholder={provider === 'ODOO' ? 'https://mycompany.odoo.com' : 'https://api.loyverse.com/v1.0'}
                  />
                </label>
                {provider === 'ODOO' && (
                  <>
                    <label>
                      Odoo database name
                      <input value={odooDatabase} onChange={(event) => setOdooDatabase(event.target.value)} placeholder="e.g. mycompany-prod" />
                    </label>
                    <label>
                      Odoo username / login
                      <input value={odooUsername} onChange={(event) => setOdooUsername(event.target.value)} placeholder="e.g. pos-bot@restaurant.com" />
                    </label>
                  </>
                )}
                {provider === 'LOYVERSE' && (
                  <label>
                    Loyverse payment type ID (optional)
                    <input value={loyversePaymentTypeId} onChange={(event) => setLoyversePaymentTypeId(event.target.value)} placeholder="Optional payment_type_id UUID" />
                  </label>
                )}
              </>
            )}
          </div>
          <div className="owner-checkboxes" style={{ marginTop: '0.75rem' }}>
            <label>
              <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> Enable automatic POS order sync
            </label>
          </div>
          <div className="owner-form-actions">
            <button type="submit" aria-busy={saving} disabled={saving}>{saving ? 'Saving…' : 'Save POS settings'}</button>
            {connection && (
              <button type="button" className="owner-secondary-button" disabled={testing || saving} onClick={runTest}>
                {testing ? 'Testing…' : 'Test connection'}
              </button>
            )}
          </div>
          <small>
            Status: {connection ? `${connection.status}${connection.last_synced_at ? ` · last synced ${new Date(connection.last_synced_at).toLocaleString()}` : ''}` : 'Not configured'}
            {connection?.last_error ? ` · Last error: ${connection.last_error}` : ''}
          </small>
        </>
      )}
    </form>
  )
}

type ManagerPreset = 'FLOOR_MANAGER' | 'SHIFT_LEAD' | 'SENIOR_MANAGER'

function StaffManager({ data, onSaved }: { data: OwnerWorkspaceData; onSaved: (message?: string) => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [preset, setPreset] = useState<ManagerPreset>('FLOOR_MANAGER')
  const [editingId, setEditingId] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setMessage(null); setError(null)
    try {
      if (editingId) {
        await updateManagerInvitation(editingId, name.trim(), preset)
        setMessage('Invitation updated.')
      } else {
        const invitedEmail = email.trim()
        const result = await inviteManager({ restaurantId: data.restaurant.id, email: invitedEmail, fullName: name.trim(), preset })
        const inviteUrl = result.invitePath ? `${window.location.origin}${result.invitePath}` : ''
        if (result.emailSent) {
          setMessage(`Invitation email sent to ${invitedEmail}.`)
        } else if (result.existingUser) {
          setMessage(`Invitation created for ${invitedEmail} (existing account). They can sign in and accept it on their dashboard${inviteUrl ? ` or at ${inviteUrl}` : ''}.`)
        } else {
          setMessage(`Invitation saved${result.warning ? ` (email delivery skipped: ${result.warning})` : ''}. Share this link with ${invitedEmail}: ${inviteUrl}`)
        }
      }
      setName(''); setEmail(''); setPreset('FLOOR_MANAGER'); setEditingId(''); onSaved()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save staff member.') } finally { setSaving(false) }
  }
  const edit = (invitation: OwnerWorkspaceData['invitations'][number]) => {
    if (invitation.status !== 'PENDING') return
    setEditingId(invitation.id); setName(invitation.full_name); setEmail(invitation.email); setPreset(invitation.preset as ManagerPreset)
  }
  const revoke = async (id: string) => {
    setSaving(true); setError(null)
    try { await revokeManagerInvitation(id); onSaved('Invitation revoked.') } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to revoke invitation.') } finally { setSaving(false) }
  }
  const remove = async (userId: string) => {
    if (!window.confirm('Remove this staff member from the restaurant?')) return
    setSaving(true); setError(null)
    try { await removeManagerAccess(userId); onSaved('Manager access removed.') } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to remove staff access.') } finally { setSaving(false) }
  }
  return <div className="owner-manager">
    {error && <div role="alert" className="owner-form-error">{error}</div>}
    {message && <div role="status" className="owner-form-success">{message}</div>}
    <form className="owner-form-card" onSubmit={submit}><h2>{editingId ? 'Edit pending invitation' : 'Invite staff member'}</h2><div className="owner-form-grid"><label>Full name<input required value={name} onChange={(event) => setName(event.target.value)} /></label><label>Email<input required disabled={Boolean(editingId)} type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label></div><label>Permission preset<select value={preset} onChange={(event) => setPreset(event.target.value as ManagerPreset)}><option value="FLOOR_MANAGER">Floor manager</option><option value="SHIFT_LEAD">Shift lead</option><option value="SENIOR_MANAGER">Senior manager</option></select></label><div className="owner-form-actions"><button type="submit" aria-busy={saving} disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save invitation' : 'Send email invitation'}</button>{editingId && <button type="button" className="owner-secondary-button" onClick={() => { setEditingId(''); setName(''); setEmail(''); setPreset('FLOOR_MANAGER') }}>Cancel</button>}</div>{!editingId && <small>The staff member receives a secure sign-in invitation by email and completes account setup through Supabase Auth.</small>}</form>
    <div className="owner-manager-list"><h2>Staff and invitations</h2>{data.invitations.length ? data.invitations.map((invitation) => <div className="owner-list-row" key={invitation.id}><span><strong>{invitation.full_name}</strong><small>{invitation.email} · {invitation.preset} · {invitation.status}{invitation.invited_user_id ? ` · User ${invitation.invited_user_id.slice(0, 8)}` : ''}</small></span><div className="owner-row-actions">{invitation.status === 'PENDING' && <><button type="button" className="owner-secondary-button" onClick={() => edit(invitation)}>Edit</button><button type="button" className="owner-secondary-button" disabled={saving} onClick={() => revoke(invitation.id)}>Revoke</button></>}{invitation.status === 'ACCEPTED' && invitation.invited_user_id && <button type="button" className="owner-secondary-button" disabled={saving} onClick={() => remove(invitation.invited_user_id as string)}>Remove access</button>}</div></div>) : <EmptyState title="No staff yet" message="Invite a manager to start building your restaurant team." />}</div>
  </div>
}

function MenuManager({ data, currency, onSaved }: { data: OwnerWorkspaceData; currency: string; onSaved: (message?: string) => void }) {
  const [categoryId, setCategoryId] = useState('')
  const [categoryName, setCategoryName] = useState('')
  const [categoryDescription, setCategoryDescription] = useState('')
  const [itemId, setItemId] = useState('')
  const [itemName, setItemName] = useState('')
  const [itemDescription, setItemDescription] = useState('')
  const [itemPrice, setItemPrice] = useState('')
  const [itemCategory, setItemCategory] = useState(data.categories[0]?.id ?? '')
  const [itemImage, setItemImage] = useState('')
  const [itemImageFile, setItemImageFile] = useState<File | undefined>()
  const [itemPublished, setItemPublished] = useState(false)
  const [itemAvailable, setItemAvailable] = useState(true)
  const [itemDietaryTags, setItemDietaryTags] = useState<string[]>([])
  const [itemModifierGroups, setItemModifierGroups] = useState<MenuModifierGroup[]>([])
  const [itemHappyHourPrice, setItemHappyHourPrice] = useState('')
  const [itemHappyHourStart, setItemHappyHourStart] = useState('')
  const [itemHappyHourEnd, setItemHappyHourEnd] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleDietaryTag = (tag: string) => {
    setItemDietaryTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))
  }

  const addModifierGroup = () => {
    setItemModifierGroups((prev) => [
      ...prev,
      {
        id: `grp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        required: false,
        maxSelect: 1,
        options: [{ id: `opt-${Date.now()}`, name: '', priceDelta: 0 }],
      },
    ])
  }

  const updateModifierGroup = (groupId: string, patch: Partial<MenuModifierGroup>) => {
    setItemModifierGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, ...patch } : g)))
  }

  const removeModifierGroup = (groupId: string) => {
    setItemModifierGroups((prev) => prev.filter((g) => g.id !== groupId))
  }

  const addModifierOption = (groupId: string) => {
    setItemModifierGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? {
              ...g,
              options: [
                ...g.options,
                { id: `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: '', priceDelta: 0 },
              ],
            }
          : g,
      ),
    )
  }

  const updateModifierOption = (groupId: string, optionId: string, patch: { name?: string; priceDelta?: number }) => {
    setItemModifierGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, options: g.options.map((o) => (o.id === optionId ? { ...o, ...patch } : o)) }
          : g,
      ),
    )
  }

  const removeModifierOption = (groupId: string, optionId: string) => {
    setItemModifierGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, options: g.options.filter((o) => o.id !== optionId) } : g)),
    )
  }

  const submitCategory = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError(null)
    try {
      await saveMenuCategory(data.restaurant.id, { name: categoryName.trim(), description: categoryDescription.trim() || null, sort_order: data.categories.length, is_published: true }, categoryId || undefined)
      setCategoryId(''); setCategoryName(''); setCategoryDescription(''); onSaved('Category saved.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save category.') } finally { setSaving(false) }
  }
  const submitItem = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true); setError(null)
    try {
      const cleanModifierGroups = itemModifierGroups
        .map((g) => ({
          ...g,
          name: g.name.trim(),
          options: g.options
            .map((o) => ({ ...o, name: o.name.trim(), priceDelta: Number(o.priceDelta) || 0 }))
            .filter((o) => o.name.length > 0),
        }))
        .filter((g) => g.name.length > 0 && g.options.length > 0)
      await saveMenuItem(
        data.restaurant.id,
        {
          category_id: itemCategory,
          name: itemName.trim(),
          description: itemDescription.trim() || null,
          image_url: itemImage.trim() || null,
          price: Number(itemPrice),
          is_available: itemAvailable,
          is_published: itemPublished,
          dietary_tags: itemDietaryTags,
          modifier_groups: cleanModifierGroups,
          happy_hour_price: itemHappyHourPrice.trim() ? Number(itemHappyHourPrice) : null,
          happy_hour_start: itemHappyHourStart.trim() || null,
          happy_hour_end: itemHappyHourEnd.trim() || null,
        },
        itemId || undefined,
        itemImageFile,
      )
      setItemId(''); setItemName(''); setItemDescription(''); setItemPrice(''); setItemImage(''); setItemImageFile(undefined); setItemPublished(false); setItemAvailable(true); setItemDietaryTags([]); setItemModifierGroups([]); setItemHappyHourPrice(''); setItemHappyHourStart(''); setItemHappyHourEnd(''); onSaved('Menu item saved.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save menu item.') } finally { setSaving(false) }
  }
  const editCategory = (category: OwnerWorkspaceData['categories'][number]) => { setCategoryId(category.id); setCategoryName(category.name); setCategoryDescription(category.description ?? '') }
  const editItem = (item: OwnerWorkspaceData['menuItems'][number]) => {
    setItemId(item.id)
    setItemName(item.name)
    setItemDescription(item.description ?? '')
    setItemPrice(String(item.price))
    setItemCategory(item.category_id)
    setItemImage(item.image_url ?? '')
    setItemImageFile(undefined)
    setItemPublished(item.is_published)
    setItemAvailable(item.is_available)
    setItemDietaryTags(Array.isArray(item.dietary_tags) ? item.dietary_tags : [])
    setItemModifierGroups(Array.isArray(item.modifier_groups) ? (item.modifier_groups as unknown as MenuModifierGroup[]) : [])
    setItemHappyHourPrice(item.happy_hour_price != null ? String(item.happy_hour_price) : '')
    setItemHappyHourStart(item.happy_hour_start ? item.happy_hour_start.slice(0, 5) : '')
    setItemHappyHourEnd(item.happy_hour_end ? item.happy_hour_end.slice(0, 5) : '')
  }
  return <div className="owner-manager">
    {error && <div role="alert" className="owner-form-error">{error}</div>}
    <div className="owner-form-grid">
      <form className="owner-form-card" onSubmit={submitCategory}><h2>{categoryId ? 'Edit category' : 'Add category'}</h2><label>Name<input required value={categoryName} onChange={(event) => setCategoryName(event.target.value)} /></label><label>Description<textarea value={categoryDescription} onChange={(event) => setCategoryDescription(event.target.value)} /></label><div className="owner-form-actions"><button type="submit" aria-busy={saving} disabled={saving}>{saving ? 'Saving…' : categoryId ? 'Save category' : 'Add category'}</button>{categoryId && <button type="button" className="owner-secondary-button" onClick={() => { setCategoryId(''); setCategoryName(''); setCategoryDescription('') }}>Cancel</button>}</div></form>
      <form className="owner-form-card" onSubmit={submitItem}><h2>{itemId ? 'Edit menu item' : 'Add menu item'}</h2><label>Name<input required value={itemName} onChange={(event) => setItemName(event.target.value)} /></label><label>Category<select required value={itemCategory} onChange={(event) => setItemCategory(event.target.value)}><option value="">Select category</option>{data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Price ({currency})<input required min="0" step="0.01" type="number" value={itemPrice} onChange={(event) => setItemPrice(event.target.value)} /></label><label>Description<textarea value={itemDescription} onChange={(event) => setItemDescription(event.target.value)} /></label><label>Menu image<input accept="image/*" type="file" onChange={(event) => { const file = event.target.files?.[0]; setItemImageFile(file); if (file) setItemImage(file.name) }} /><small>{itemImage ? `Selected: ${itemImage}` : 'Upload JPG, PNG, WebP, or another image file.'}</small></label><div className="owner-happy-hour-grid">
        <label>Happy-hour price ({currency})<input min="0" step="0.01" type="number" placeholder="Optional" value={itemHappyHourPrice} onChange={(event) => setItemHappyHourPrice(event.target.value)} /></label>
        <label>Start time<input type="time" value={itemHappyHourStart} onChange={(event) => setItemHappyHourStart(event.target.value)} /></label>
        <label>End time<input type="time" value={itemHappyHourEnd} onChange={(event) => setItemHappyHourEnd(event.target.value)} /></label>
      </div>
      <div className="owner-dietary-section">
        <span className="owner-field-title">Dietary badges</span>
        <div className="owner-dietary-chips">
          {DIETARY_TAG_OPTIONS.map((tag) => {
            const active = itemDietaryTags.includes(tag.id)
            return (
              <button
                key={tag.id}
                type="button"
                className={`owner-dietary-chip${active ? ' is-selected' : ''}`}
                onClick={() => toggleDietaryTag(tag.id)}
              >
                {tag.label}
              </button>
            )
          })}
        </div>
      </div>
      <div className="owner-modifier-section">
        <div className="owner-modifier-head">
          <span className="owner-field-title">Modifiers &amp; add-ons</span>
          <button type="button" className="owner-tag-button" onClick={addModifierGroup}>+ Add group</button>
        </div>
        {itemModifierGroups.map((group) => (
          <div className="owner-modifier-group" key={group.id}>
            <div className="owner-modifier-group-row">
              <input
                placeholder="Group name (e.g. Size, Spice Level)"
                value={group.name}
                onChange={(event) => updateModifierGroup(group.id, { name: event.target.value })}
              />
              <select
                value={group.maxSelect === 1 ? '1' : 'multi'}
                onChange={(event) => updateModifierGroup(group.id, { maxSelect: event.target.value === '1' ? 1 : 5 })}
              >
                <option value="1">Single choice</option>
                <option value="multi">Multi-select</option>
              </select>
              <label className="owner-inline-check">
                <input
                  type="checkbox"
                  checked={group.required}
                  onChange={(event) => updateModifierGroup(group.id, { required: event.target.checked })}
                />
                Required
              </label>
              <button type="button" className="owner-tag-button" onClick={() => removeModifierGroup(group.id)}>Remove</button>
            </div>
            <div className="owner-modifier-options">
              {group.options.map((opt) => (
                <div className="owner-modifier-option-row" key={opt.id}>
                  <input
                    placeholder="Option (e.g. Large, Extra Cheese)"
                    value={opt.name}
                    onChange={(event) => updateModifierOption(group.id, opt.id, { name: event.target.value })}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder={`+${currency}`}
                    value={opt.priceDelta}
                    onChange={(event) => updateModifierOption(group.id, opt.id, { priceDelta: Number(event.target.value) })}
                  />
                  <button type="button" className="owner-tag-button" onClick={() => removeModifierOption(group.id, opt.id)}>×</button>
                </div>
              ))}
              <button type="button" className="owner-secondary-button" onClick={() => addModifierOption(group.id)}>+ Add option</button>
            </div>
          </div>
        ))}
      </div>
      <div className="owner-checkboxes"><label><input type="checkbox" checked={itemPublished} onChange={(event) => setItemPublished(event.target.checked)} /> Published</label><label><input type="checkbox" checked={itemAvailable} onChange={(event) => setItemAvailable(event.target.checked)} /> Available</label></div><div className="owner-form-actions"><button type="submit" aria-busy={saving} disabled={saving || !itemCategory}>{saving ? 'Saving…' : itemId ? 'Save item' : 'Add item'}</button>{itemId && <button type="button" className="owner-secondary-button" onClick={() => { setItemId(''); setItemImageFile(undefined); setItemDietaryTags([]); setItemModifierGroups([]) }}>Cancel</button>}</div></form>
    </div>
    <div className="owner-manager-list"><h2>Categories</h2>{data.categories.length ? data.categories.map((category) => <div className="owner-list-row" key={category.id}><span><strong>{category.name}</strong><small>{category.description || 'No description'}</small></span><button type="button" className="owner-secondary-button" onClick={() => editCategory(category)}>Edit</button></div>) : <EmptyState title="No categories yet" message="Add a category before adding menu items." />}</div>
    <div className="owner-manager-list"><h2>Menu items</h2>{data.menuItems.length ? data.menuItems.map((item) => <div className="owner-list-row" key={item.id}><span><strong>{item.name} · {money(item.price, currency)}</strong><small>{data.categories.find((category) => category.id === item.category_id)?.name ?? 'Uncategorised'} · {item.is_available ? 'Available' : 'Unavailable'} · {item.is_published ? 'Published' : 'Draft'}{(item.dietary_tags?.length ?? 0) > 0 ? ` · ${item.dietary_tags.length} dietary` : ''}{Array.isArray(item.modifier_groups) && item.modifier_groups.length > 0 ? ` · ${item.modifier_groups.length} modifier group(s)` : ''}{item.happy_hour_price != null ? ` · Happy Hour ${money(item.happy_hour_price, currency)}` : ''}</small></span><button type="button" className="owner-secondary-button" onClick={() => editItem(item)}>Edit</button></div>) : <EmptyState title="No menu items yet" message="Add your first menu item above." />}</div>
  </div>
}

function TableManager({ data, onSaved }: { data: OwnerWorkspaceData; onSaved: (message?: string) => void }) {
  const [tableId, setTableId] = useState('')
  const [tableName, setTableName] = useState('')
  const [capacity, setCapacity] = useState('4')
  const [seatId, setSeatId] = useState('')
  const [seatName, setSeatName] = useState('')
  const [seatTable, setSeatTable] = useState(data.tables[0]?.id ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submitTable = async (event: FormEvent) => { event.preventDefault(); setSaving(true); setError(null); try { await saveRestaurantTable(data.restaurant.id, { name: tableName.trim(), capacity: Number(capacity), is_active: true }, tableId || undefined); setTableId(''); setTableName(''); setCapacity('4'); onSaved('Table saved.') } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save table.') } finally { setSaving(false) } }
  const submitSeat = async (event: FormEvent) => { event.preventDefault(); setSaving(true); setError(null); try { await saveSeat(data.restaurant.id, { table_id: seatTable, name: seatName.trim(), is_active: true }, seatId || undefined); setSeatId(''); setSeatName(''); onSaved('Seat saved.') } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save seat.') } finally { setSaving(false) } }
  return <div className="owner-manager">{error && <div role="alert" className="owner-form-error">{error}</div>}<div className="owner-form-grid"><form className="owner-form-card" onSubmit={submitTable}><h2>{tableId ? 'Edit table' : 'Add table'}</h2><label>Name<input required value={tableName} onChange={(event) => setTableName(event.target.value)} placeholder="Table 1" /></label><label>Capacity<input required min="1" type="number" value={capacity} onChange={(event) => setCapacity(event.target.value)} /></label><div className="owner-form-actions"><button type="submit" aria-busy={saving} disabled={saving}>{saving ? 'Saving…' : tableId ? 'Save table' : 'Add table'}</button>{tableId && <button type="button" className="owner-secondary-button" onClick={() => setTableId('')}>Cancel</button>}</div></form><form className="owner-form-card" onSubmit={submitSeat}><h2>{seatId ? 'Edit seat' : 'Add seat'}</h2><label>Table<select required value={seatTable} onChange={(event) => setSeatTable(event.target.value)}><option value="">Select table</option>{data.tables.map((table) => <option key={table.id} value={table.id}>{table.name}</option>)}</select></label><label>Seat name<input required value={seatName} onChange={(event) => setSeatName(event.target.value)} placeholder="Seat 1" /></label><div className="owner-form-actions"><button type="submit" aria-busy={saving} disabled={saving || !seatTable}>{saving ? 'Saving…' : seatId ? 'Save seat' : 'Add seat'}</button>{seatId && <button type="button" className="owner-secondary-button" onClick={() => setSeatId('')}>Cancel</button>}</div></form></div><div className="owner-manager-list"><h2>Tables and seats</h2>{data.tables.length ? data.tables.map((table) => <div className="owner-list-row owner-table-row" key={table.id}><span><strong>{table.name} · capacity {table.capacity}</strong><small>{table.is_active ? 'Active' : 'Inactive'} · {data.seats.filter((seat) => seat.table_id === table.id).length} seat(s)</small></span><div className="owner-row-actions"><button type="button" className="owner-secondary-button" onClick={() => { setTableId(table.id); setTableName(table.name); setCapacity(String(table.capacity)) }}>Edit</button>{data.seats.filter((seat) => seat.table_id === table.id).map((seat) => <button type="button" className="owner-tag-button" key={seat.id} onClick={() => { setSeatId(seat.id); setSeatName(seat.name); setSeatTable(seat.table_id) }}>{seat.name} · Edit</button>)}</div></div>) : <EmptyState title="No tables yet" message="Add a table before adding seats." />}</div></div>
}


function OrdersManager({ data, currency, onSaved }: { data: OwnerWorkspaceData; currency: string; onSaved: (message?: string) => void }) {
  const [syncingId, setSyncingId] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleSync = async (orderId: string) => {
    setSyncingId(orderId)
    setMessage(null)
    setError(null)
    try {
      const res = await syncOrderToPos(data.restaurant.id, orderId)
      if (res.skipped) {
        setMessage(res.reason || 'POS sync is not enabled for this restaurant.')
      } else if (!res.ok) {
        setError(res.error || 'Failed to sync order to POS.')
      } else {
        setMessage(`Order synced to POS (${res.externalOrderId ?? 'confirmed'}).`)
        onSaved()
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sync order to POS.')
    } finally {
      setSyncingId('')
    }
  }

  return (
    <div className="owner-manager">
      {error && <div role="alert" className="owner-form-error">{error}</div>}
      {message && <div role="status" className="owner-form-success">{message}</div>}
      <DataTable
        headers={['Reference', 'Type', 'Customer', 'Status', 'Total', 'POS Sync']}
        rows={data.orders.map((order) => [
          order.order_reference,
          order.order_type,
          order.customer_name ?? 'Walk-in',
          order.status,
          money(order.total, currency),
          order.external_pos_order_id ? (
            <span className="owner-pos-badge is-synced">{order.external_pos_order_id}</span>
          ) : (
            <button
              type="button"
              className="owner-tag-button"
              disabled={syncingId === order.id}
              onClick={() => handleSync(order.id)}
            >
              {syncingId === order.id ? 'Syncing…' : 'Sync to POS'}
            </button>
          ),
        ])}
        empty="No orders have been placed yet."
      />
    </div>
  )
}

function BillingManager({ data, currency, onSaved }: { data: OwnerWorkspaceData; currency: string; onSaved: (message?: string) => void }) {
  const { restaurant, subscription } = data
  const [billingData, setBillingData] = useState<OwnerBillingData | null>(null)
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY')
  const [loading, setLoading] = useState(true)
  const [switchingPlanId, setSwitchingPlanId] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadBilling = async () => {
    setLoading(true)
    setError(null)
    try {
      setBillingData(await getOwnerBillingData(subscription?.id ?? null))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load subscription plans.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadBilling()
  }, [subscription?.id, subscription?.plan_id])

  const activePlan = billingData?.plans.find((plan) => plan.id === subscription?.plan_id) ?? null

  const handlePlanChange = async (planId: string, planName: string) => {
    setSwitchingPlanId(planId)
    setMessage(null)
    setError(null)
    try {
      await changeOwnerSubscriptionPlan(restaurant.id, planId, billingCycle)
      setMessage(`Subscription updated to ${planName} (${billingCycle.toLowerCase()}).`)
      onSaved()
      await loadBilling()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update subscription plan.')
    } finally {
      setSwitchingPlanId('')
    }
  }

  return (
    <div className="owner-manager">
      {error && <div role="alert" className="owner-form-error">{error}</div>}
      {message && <div role="status" className="owner-form-success">{message}</div>}

      <Segment className="owner-detail-card">
        <div className="owner-billing-summary">
          <div>
            <strong>{activePlan ? `${activePlan.name} Plan` : subscription ? 'Subscription active' : 'No active subscription'}</strong>
            <p>
              {subscription
                ? `Status: ${subscription.status} · Billing period ends ${subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString() : 'not set'}.`
                : 'Choose a FairPrice plan below to activate self-service billing.'}
            </p>
          </div>
          <div className="owner-billing-cycle" role="group" aria-label="Billing cycle">
            <button
              type="button"
              className={billingCycle === 'MONTHLY' ? 'is-selected' : 'owner-secondary-button'}
              onClick={() => setBillingCycle('MONTHLY')}
            >
              Monthly
            </button>
            <button
              type="button"
              className={billingCycle === 'ANNUAL' ? 'is-selected' : 'owner-secondary-button'}
              onClick={() => setBillingCycle('ANNUAL')}
            >
              Annual
            </button>
          </div>
        </div>
      </Segment>

      {loading ? (
        <Segment className="owner-detail-card"><p>Loading available plans…</p></Segment>
      ) : (
        <div className="owner-plan-grid">
          {billingData?.plans.map((plan) => {
            const isCurrent = subscription?.plan_id === plan.id && ['ACTIVE', 'TRIAL'].includes(subscription.status)
            const price = billingCycle === 'ANNUAL' ? plan.annual_price : plan.monthly_price
            return (
              <div key={plan.id} className={`owner-plan-card${isCurrent ? ' is-current' : ''}`}>
                <div className="owner-plan-head">
                  <h3>{plan.name}</h3>
                  {isCurrent && <span className="owner-pos-badge is-synced">Current</span>}
                </div>
                <div className="owner-plan-price">
                  <strong>{money(price, currency)}</strong>
                  <span>/{billingCycle === 'ANNUAL' ? 'year' : 'month'}</span>
                </div>
                {plan.description && <p className="owner-plan-desc">{plan.description}</p>}
                <ul className="owner-plan-features">
                  {plan.plan_entitlements.filter((item) => item.enabled).map((item) => (
                    <li key={item.feature_code}>
                      {item.feature_code.replace(/_/g, ' ')}
                      {item.limit_value !== null ? ` (${item.limit_value})` : ''}
                    </li>
                  ))}
                </ul>
                <div className="owner-form-actions">
                  <button
                    type="button"
                    disabled={isCurrent || Boolean(switchingPlanId)}
                    onClick={() => handlePlanChange(plan.id, plan.name)}
                  >
                    {isCurrent
                      ? 'Current plan'
                      : switchingPlanId === plan.id
                        ? 'Updating…'
                        : subscription
                          ? 'Switch to plan'
                          : 'Activate plan'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="owner-manager-list">
        <h2>Subscription invoices</h2>
        <DataTable
          headers={['Reference', 'Amount', 'Status', 'Issued', 'Paid']}
          rows={(billingData?.invoices ?? []).map((inv) => [
            inv.provider_reference ?? inv.id.slice(0, 8).toUpperCase(),
            money(inv.amount, inv.currency),
            inv.status,
            new Date(inv.created_at).toLocaleDateString(),
            inv.paid_at ? new Date(inv.paid_at).toLocaleDateString() : '—',
          ])}
          empty="No subscription invoices recorded yet."
        />
      </div>
    </div>
  )
}

function Section({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <main className="owner-section"><div className="owner-section-heading"><div><p>OWNER WORKSPACE</p><Header as="h1">{title}</Header><span>{description}</span></div><Button as={Link} to="/owner" basic>← Overview</Button></div>{children ?? <EmptyState title="No data to display" message="This section has no records yet." />}</main>
}

function DataTable({ headers, rows, empty }: { headers: string[]; rows: ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <EmptyState title="Nothing here yet" message={empty} />
  return <div className="owner-data-table"><Table celled compact striped stackable><Table.Header><Table.Row>{headers.map((header) => <Table.HeaderCell key={header}>{header}</Table.HeaderCell>)}</Table.Row></Table.Header><Table.Body>{rows.map((row, index) => <Table.Row key={`${row[0]}-${index}`}>{row.map((cell, cellIndex) => <Table.Cell key={`${cell}-${cellIndex}`}>{cell}</Table.Cell>)}</Table.Row>)}</Table.Body></Table></div>
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <Segment className="owner-section-stat"><Statistic size="small"><Statistic.Label>{label}</Statistic.Label><Statistic.Value>{value}</Statistic.Value></Statistic></Segment>
}
