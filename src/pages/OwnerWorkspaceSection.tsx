import { useWorkspaceRead } from '../internal/hooks/useWorkspaceRead'
import { ReadStatus, SaveNotice } from '../internal/components/ReadStatus'
import { lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button, Header, Table } from 'semantic-ui-react'
import AppShell from '../components/AppShell'
import ProfileAvatarManager from '../components/ProfileAvatarManager'
import GoogleMapPicker from '../components/GoogleMapPicker'
import { getOwnerWorkspace, getPosConnection, savePosConnection, saveRestaurantSettings, syncOrderToPos, testPosConnection, type OwnerWorkspaceData, type PosConnection, type PosProvider } from '../lib/data-services'
import { EmptyState, WorkspaceLoadingState } from './StatePage'
import './OwnerWorkspaceSection.css'
import { Alert, Button as MuiButton, Card, Checkbox, Chip, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material'
import WorkspaceHelp from '../internal/components/WorkspaceHelp'
const StaffWorkspace = lazy(() => import('../internal/scenes/StaffWorkspace'))

const OwnerPaymentScreen = lazy(() => import('../internal/scenes/FinanceWorkspace').then(m => ({default:m.OwnerPaymentScreen})))
const OwnerReportScreen = lazy(() => import('../internal/scenes/FinanceWorkspace').then(m => ({default:m.OwnerReportScreen})))
const OwnerBillingScreen = lazy(() => import('../internal/scenes/FinanceWorkspace').then(m => ({default:m.OwnerBillingScreen})))

// Only these owner sections need the catalogue grid and QR bundle.
const MenuManager = lazy(() => import('../internal/scenes/OwnerInventory').then(m => ({default:m.MenuManager})))
const TableManager = lazy(() => import('../internal/scenes/OwnerInventory').then(m => ({default:m.TableManager})))
const QrManager = lazy(() => import('../internal/scenes/OwnerInventory').then(m => ({default:m.QrManager})))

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
      <OwnerSectionContent data={data} section={section} onSaved={saved} refreshing={state.refreshing} stale={state.offline || Boolean(state.error)} onRefresh={() => void refresh()} />
    </AppShell>
  )
}

function OwnerSectionContent({ data, section, onSaved, refreshing, stale, onRefresh }: { data: OwnerWorkspaceData; section: string; onSaved: (message?: string) => void; refreshing: boolean; stale: boolean; onRefresh: () => void }) {
  const { restaurant } = data
  const currency = restaurant.currency
  const heading = titleFromPath(`/owner/${section}`)
  if (section === 'orders') return <Section title={heading} description="Review recent customer orders, service status, and external POS sync."><OrdersManager data={data} currency={currency} onSaved={onSaved} /></Section>
  if (section === 'menu') return <Section title={heading} description="Create categories and manage every menu item component."><Suspense fallback={<WorkspaceLoadingState message="Loading inventory." /> }><MenuManager key={restaurant.id} data={data} currency={currency} onSaved={onSaved} /></Suspense></Section>
  if (section === 'tables') return <Section title={heading} description="Create tables and add seats for dine-in ordering."><Suspense fallback={<WorkspaceLoadingState message="Loading inventory." /> }><TableManager key={restaurant.id} data={data} onSaved={onSaved} /></Suspense></Section>
  if (section === 'staff') return <Suspense fallback={<WorkspaceLoadingState message="Loading staff invitations." />}><StaffWorkspace key={restaurant.id} data={data} onSaved={onSaved} refreshing={refreshing} stale={stale} onRefresh={onRefresh}/></Suspense>
  if (section === 'payments') return <Suspense fallback={<WorkspaceLoadingState message="Loading finance workspace." />}><OwnerPaymentScreen key={restaurant.id} data={data} currency={currency} refreshing={refreshing} stale={stale} onRefresh={onRefresh} onSaved={onSaved} /></Suspense>
  if (section === 'reports') return <Suspense fallback={<WorkspaceLoadingState message="Loading finance workspace." />}><OwnerReportScreen key={restaurant.id} data={data} currency={currency} refreshing={refreshing} stale={stale} onRefresh={onRefresh} onSaved={onSaved} /></Suspense>
  if (section === 'billing') return <Suspense fallback={<WorkspaceLoadingState message="Loading finance workspace." />}><OwnerBillingScreen key={restaurant.id + ':' + (data.subscription?.id ?? 'none')} data={data} currency={currency} refreshing={refreshing} stale={stale} onRefresh={onRefresh} onSaved={onSaved} /></Suspense>
  if (section === 'qr-codes') return <Section title={heading} description="Generate, download, and revoke dine-in QR codes for tables and seats."><Suspense fallback={<WorkspaceLoadingState message="Loading inventory." /> }><QrManager key={restaurant.id} data={data} onSaved={onSaved} /></Suspense></Section>
  if (section === 'settings') return <Section title={heading} description="Update the restaurant profile used by your workspace and public ordering page."><Stack spacing={2.5}><Stack direction="row" justifyContent="flex-end"><WorkspaceHelp audience="owner"/></Stack><ProfileAvatarManager /><SettingsManager key={restaurant.id} restaurant={restaurant} onSaved={onSaved} /><PosConnectionManager key={restaurant.id} restaurantId={restaurant.id} /></Stack></Section>
  return <Section title={heading} description="This owner workspace section is ready for its next workflow module." />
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
    <Card component="form" className="owner-settings-form" onSubmit={submit} sx={{p:{xs:2,md:3}}}>
      <Typography variant="h2" mb={2}>Restaurant profile</Typography>
      {error && <Alert severity="error" sx={{mb:2}}>{error}</Alert>}
      {message && <Alert severity="success" sx={{mb:2}}>{message}</Alert>}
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
        <TextField label="Restaurant name" required value={name} onChange={event => setName(event.target.value)}/>
        <TextField label="Public URL slug" required slotProps={{htmlInput:{pattern:"[a-z0-9-]+"}}} value={slug} onChange={event=>setSlug(event.target.value.replace(/[^a-z0-9-]/g,"-"))}/>
        <TextField label="Phone" type="tel" value={phone} onChange={event=>setPhone(event.target.value)}/>
        <TextField label="Address"  value={address} onChange={event=>setAddress(event.target.value)}/>
        <TextField label="Timezone" required value={timezone} onChange={event=>setTimezone(event.target.value)}/>
        <TextField label="Currency" required slotProps={{htmlInput:{maxLength:3}}} value={currency} onChange={event=>setCurrency(event.target.value)}/>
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
      <Stack direction="row" gap={1} alignItems="center" my={2}><MuiButton variant="contained" type="submit" aria-busy={saving} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</MuiButton><Chip label={restaurant.status}/></Stack>
      <Typography variant="body2" color="text.secondary">Status and approval are controlled by the platform.</Typography>
    </Card>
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
    <Card component="form" className="owner-settings-form" onSubmit={submit} sx={{p:{xs:2,md:3}}}>
      <Typography variant="h2">POS Integration (Optional)</Typography>
      <Typography color="text.secondary" mb={2}>
        Restaurant OS runs standalone by default. Enable a POS connector to forward confirmed orders to an external POS system.
      </Typography>
      {error && <Alert severity="error" sx={{mb:2}}>{error}</Alert>}
      {message && <Alert severity="success" sx={{mb:2}}>{message}</Alert>}
      {loading ? (
        <p>Loading POS settings…</p>
      ) : (
        <>
          <div className="owner-form-grid">
            <TextField label="Provider" select value={provider} onChange={event=>setProvider(event.target.value as PosProvider)}><MenuItem value="WEBHOOK">Generic Webhook (HMAC-SHA256)</MenuItem><MenuItem value="LOYVERSE">Loyverse POS</MenuItem><MenuItem value="ODOO">Odoo POS</MenuItem></TextField>
            <TextField label="External store / outlet ID" value={externalStoreId} onChange={(event) => setExternalStoreId(event.target.value)} placeholder="Optional store identifier"/>
            {provider === 'WEBHOOK' ? (
              <>
                <TextField label="Webhook endpoint URL" type="url" value={endpointUrl} onChange={(event) => setEndpointUrl(event.target.value)} placeholder="https://pos.example.com/webhooks/orders"/>
                <TextField label="Signing secret" type="password" value={webhookSecret} onChange={(event) => setWebhookSecret(event.target.value)} placeholder="Shared HMAC-SHA256 secret"/>
              </>
            ) : (
              <>
                <TextField label="API key / token" type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={`${provider} API token`}/>
                <TextField label={`API base URL ${provider === 'ODOO' ? '(required for Odoo)' : '(optional)'}`}
                    type="url"
                    value={endpointUrl}
                    onChange={(event) => setEndpointUrl(event.target.value)}
                    placeholder={provider === 'ODOO' ? 'https://mycompany.odoo.com' : 'https://api.loyverse.com/v1.0'}
                  />
                {provider === 'ODOO' && (
                  <>
                    <TextField label="Odoo database name" value={odooDatabase} onChange={(event) => setOdooDatabase(event.target.value)} placeholder="e.g. mycompany-prod"/>
                    <TextField label="Odoo username / login" value={odooUsername} onChange={(event) => setOdooUsername(event.target.value)} placeholder="e.g. pos-bot@restaurant.com"/>
                  </>
                )}
                {provider === 'LOYVERSE' && (
                  <TextField label="Loyverse payment type ID (optional)" value={loyversePaymentTypeId} onChange={(event) => setLoyversePaymentTypeId(event.target.value)} placeholder="Optional payment_type_id UUID"/>
                )}
              </>
            )}
          </div>
          <FormControlLabel sx={{my:1}} control={<Checkbox checked={enabled} onChange={event=>setEnabled(event.target.checked)}/>} label="Enable automatic POS order sync"/>
          <Stack direction="row" gap={1} flexWrap="wrap" mb={1}>
            <MuiButton variant="contained" type="submit" aria-busy={saving} disabled={saving || testing}>{saving ? 'Saving…' : 'Save POS settings'}</MuiButton>
            {connection && (
              <MuiButton variant="outlined" type="button" disabled={testing || saving} onClick={runTest}>
                {testing ? 'Testing…' : 'Test connection'}
              </MuiButton>
            )}
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{overflowWrap:"anywhere"}}>
            Status: {connection ? `${connection.status}${connection.last_synced_at ? ` · last synced ${new Date(connection.last_synced_at).toLocaleString()}` : ''}` : 'Not configured'}
            {connection?.last_error ? ` · Last error: ${connection.last_error}` : ''}
          </Typography>
        </>
      )}
    </Card>
  )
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
      {error && <Alert severity="error" sx={{mb:2}}>{error}</Alert>}
      {message && <Alert severity="success" sx={{mb:2}}>{message}</Alert>}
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

function Section({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <main className="owner-section"><div className="owner-section-heading"><div><p>OWNER WORKSPACE</p><Header as="h1">{title}</Header><span>{description}</span></div><Button as={Link} to="/owner" basic>← Overview</Button></div>{children ?? <EmptyState title="No data to display" message="This section has no records yet." />}</main>
}

function DataTable({ headers, rows, empty }: { headers: string[]; rows: ReactNode[][]; empty: string }) {
  if (rows.length === 0) return <EmptyState title="Nothing here yet" message={empty} />
  return <div className="owner-data-table"><Table celled compact striped stackable><Table.Header><Table.Row>{headers.map((header) => <Table.HeaderCell key={header}>{header}</Table.HeaderCell>)}</Table.Row></Table.Header><Table.Body>{rows.map((row, index) => <Table.Row key={`${row[0]}-${index}`}>{row.map((cell, cellIndex) => <Table.Cell key={`${cell}-${cellIndex}`}>{cell}</Table.Cell>)}</Table.Row>)}</Table.Body></Table></div>
}

