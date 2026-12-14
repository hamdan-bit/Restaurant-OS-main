import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

type PosSyncRequest =
  | { action: 'test'; restaurantId: string }
  | { action: 'sync_order'; restaurantId: string; orderId: string }

type PosConnectionRow = {
  id: string
  restaurant_id: string
  provider: 'WEBHOOK' | 'LOYVERSE' | 'ODOO'
  enabled: boolean
  status: 'DISCONNECTED' | 'CONNECTED' | 'ERROR'
  endpoint_url: string | null
  api_key: string | null
  webhook_secret: string | null
  external_store_id: string | null
  config: Record<string, unknown> | null
}

type OrderItemRow = {
  id: string
  item_name: string
  quantity: number
  unit_price: number
  line_total: number
}

type OrderRow = {
  id: string
  restaurant_id: string
  order_reference: string
  order_type: string
  status: string
  subtotal: number
  tax_amount: number
  total: number
  notes: string | null
  created_at: string
  external_pos_order_id: string | null
  order_items: OrderItemRow[]
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function signWebhookPayload(secret: string, payload: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(payload),
  )
  return bytesToHex(new Uint8Array(signature))
}

function configString(config: Record<string, unknown> | null, key: string): string | null {
  if (!config) return null
  const val = config[key]
  return typeof val === 'string' && val.trim() ? val.trim() : null
}

async function odooJsonRpc(
  baseUrl: string,
  service: string,
  method: string,
  args: unknown[],
): Promise<unknown> {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/jsonrpc`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      method: 'call',
      params: { service, method, args },
      id: Date.now(),
    }),
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) {
    throw new Error(`Odoo returned HTTP ${res.status}`)
  }
  const payload = (await res.json()) as {
    result?: unknown
    error?: { message?: string; data?: { message?: string } }
  }
  if (payload.error) {
    throw new Error(
      payload.error.data?.message || payload.error.message || 'Odoo JSON-RPC error',
    )
  }
  return payload.result
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'POS sync service is not configured' }, 500)
  }

  const authHeader = request.headers.get('Authorization')
  if (!authHeader) {
    return jsonResponse({ error: 'Missing Authorization header' }, 401)
  }

  const isServiceRoleCall = authHeader === `Bearer ${serviceRoleKey}`
  let callerUserId: string | null = null

  if (!isServiceRoleCall) {
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: userData, error: userError } = await userClient.auth.getUser()
    if (userError || !userData.user) {
      return jsonResponse({ error: 'Unauthorized' }, 401)
    }
    callerUserId = userData.user.id
  }

  let body: PosSyncRequest
  try {
    body = (await request.json()) as PosSyncRequest
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400)
  }

  if (!body.restaurantId || !body.action) {
    return jsonResponse({ error: 'restaurantId and action are required' }, 400)
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey)

  const { data: restaurant, error: restaurantError } = await adminClient
    .from('restaurants')
    .select('id, owner_user_id, name, currency')
    .eq('id', body.restaurantId)
    .maybeSingle()

  if (restaurantError || !restaurant) {
    return jsonResponse({ error: 'Restaurant not found' }, 404)
  }

  if (!isServiceRoleCall) {
    const isOwner = restaurant.owner_user_id === callerUserId
    if (!isOwner) {
      const { data: member } = await adminClient
        .from('user_roles')
        .select('id')
        .eq('restaurant_id', body.restaurantId)
        .eq('user_id', callerUserId!)
        .maybeSingle()
      if (!member) {
        return jsonResponse({ error: 'Forbidden' }, 403)
      }
    }
  }

  const { data: connectionData, error: connError } = await adminClient
    .from('pos_connections')
    .select('*')
    .eq('restaurant_id', body.restaurantId)
    .maybeSingle()

  if (connError) {
    return jsonResponse({ error: connError.message }, 400)
  }
  if (!connectionData) {
    if (body.action === 'sync_order') {
      return jsonResponse({ ok: false, skipped: true, reason: 'No POS connection configured' })
    }
    return jsonResponse({ error: 'No POS connection configured for this restaurant' }, 404)
  }

  const connection = connectionData as PosConnectionRow
  const nowIso = new Date().toISOString()

  const markError = async (errMsg: string) => {
    await adminClient
      .from('pos_connections')
      .update({ status: 'ERROR', last_error: errMsg })
      .eq('id', connection.id)
  }

  const markConnected = async () => {
    await adminClient
      .from('pos_connections')
      .update({ status: 'CONNECTED', last_synced_at: nowIso, last_error: null })
      .eq('id', connection.id)
  }

  if (body.action === 'test') {
    if (connection.provider === 'WEBHOOK') {
      if (!connection.endpoint_url) {
        await markError('Missing webhook endpoint URL')
        return jsonResponse({ ok: false, error: 'Missing webhook endpoint URL' }, 400)
      }

      const testPayload = JSON.stringify({
        event: 'pos.ping',
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        timestamp: nowIso,
      })

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-RestaurantOS-Event': 'pos.ping',
        'X-RestaurantOS-Timestamp': nowIso,
      }
      if (connection.webhook_secret) {
        headers['X-RestaurantOS-Signature'] = await signWebhookPayload(
          connection.webhook_secret,
          testPayload,
        )
      }

      try {
        const res = await fetch(connection.endpoint_url, {
          method: 'POST',
          headers,
          body: testPayload,
          signal: AbortSignal.timeout(10000),
        })
        if (!res.ok) {
          const errMsg = `Webhook endpoint returned HTTP ${res.status}`
          await markError(errMsg)
          return jsonResponse({ ok: false, error: errMsg }, 502)
        }
        await markConnected()
        return jsonResponse({ ok: true, provider: 'WEBHOOK', status: 'CONNECTED', testedAt: nowIso })
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Webhook request failed'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 502)
      }
    }

    if (connection.provider === 'LOYVERSE') {
      if (!connection.api_key) {
        const errMsg = 'Missing Loyverse API access token'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 400)
      }

      const baseUrl = (connection.endpoint_url || 'https://api.loyverse.com/v1.0').replace(/\/$/, '')
      try {
        const res = await fetch(`${baseUrl}/stores`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${connection.api_key}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(10000),
        })
        if (!res.ok) {
          const errMsg = `Loyverse API returned HTTP ${res.status}`
          await markError(errMsg)
          return jsonResponse({ ok: false, error: errMsg }, 502)
        }
        const data = (await res.json()) as { stores?: Array<{ id: string; name: string }> }
        const stores = data.stores ?? []
        if (
          connection.external_store_id &&
          stores.length > 0 &&
          !stores.some((s) => s.id === connection.external_store_id)
        ) {
          const errMsg = `Loyverse store ID "${connection.external_store_id}" was not found in your Loyverse account`
          await markError(errMsg)
          return jsonResponse({ ok: false, error: errMsg }, 400)
        }
        await markConnected()
        return jsonResponse({
          ok: true,
          provider: 'LOYVERSE',
          status: 'CONNECTED',
          testedAt: nowIso,
          note: `Connected to Loyverse (${stores.length} store${stores.length === 1 ? '' : 's'} found).`,
        })
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Loyverse API request failed'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 502)
      }
    }

    if (connection.provider === 'ODOO') {
      if (!connection.endpoint_url || !connection.api_key) {
        const errMsg = 'Odoo server URL and API key are required'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 400)
      }

      const db = configString(connection.config, 'odooDatabase') || connection.external_store_id
      const login = configString(connection.config, 'odooUsername')
      try {
        if (db && login) {
          const uid = await odooJsonRpc(connection.endpoint_url, 'common', 'authenticate', [
            db,
            login,
            connection.api_key,
            {},
          ])
          if (typeof uid !== 'number' || uid <= 0) {
            const errMsg = 'Odoo authentication failed. Check database, username, and API key.'
            await markError(errMsg)
            return jsonResponse({ ok: false, error: errMsg }, 401)
          }
          await markConnected()
          return jsonResponse({
            ok: true,
            provider: 'ODOO',
            status: 'CONNECTED',
            testedAt: nowIso,
            note: `Authenticated with Odoo (${db}, UID ${uid}).`,
          })
        }

        const versionInfo = await odooJsonRpc(connection.endpoint_url, 'common', 'version', [])
        await markConnected()
        const serverVersion =
          typeof versionInfo === 'object' && versionInfo !== null && 'server_version' in versionInfo
            ? String((versionInfo as { server_version: unknown }).server_version)
            : 'reachable'
        return jsonResponse({
          ok: true,
          provider: 'ODOO',
          status: 'CONNECTED',
          testedAt: nowIso,
          note: `Odoo server reachable (${serverVersion}). Add Odoo database and username for order sync.`,
        })
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Odoo connection test failed'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 502)
      }
    }

    return jsonResponse({ ok: false, error: `Unsupported provider: ${connection.provider}` }, 400)
  }

  if (body.action === 'sync_order') {
    if (!connection.enabled) {
      return jsonResponse({ ok: false, skipped: true, reason: 'POS connector is disabled' })
    }
    if (!body.orderId) {
      return jsonResponse({ error: 'orderId is required for sync_order' }, 400)
    }

    const { data: orderData, error: orderError } = await adminClient
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', body.orderId)
      .eq('restaurant_id', body.restaurantId)
      .maybeSingle()

    if (orderError || !orderData) {
      return jsonResponse({ error: 'Order not found' }, 404)
    }

    const order = orderData as OrderRow
    if (order.external_pos_order_id) {
      return jsonResponse({
        ok: true,
        alreadySynced: true,
        externalOrderId: order.external_pos_order_id,
      })
    }

    if (connection.provider === 'WEBHOOK') {
      if (!connection.endpoint_url) {
        return jsonResponse({ error: 'Webhook endpoint URL is not configured' }, 400)
      }
      const eventPayload = JSON.stringify({
        event: 'order.sync',
        restaurantId: restaurant.id,
        currency: restaurant.currency,
        order,
        timestamp: nowIso,
      })
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-RestaurantOS-Event': 'order.sync',
        'X-RestaurantOS-Timestamp': nowIso,
      }
      if (connection.webhook_secret) {
        headers['X-RestaurantOS-Signature'] = await signWebhookPayload(
          connection.webhook_secret,
          eventPayload,
        )
      }
      try {
        const res = await fetch(connection.endpoint_url, {
          method: 'POST',
          headers,
          body: eventPayload,
          signal: AbortSignal.timeout(10000),
        })
        if (!res.ok) {
          const errMsg = `POS webhook returned HTTP ${res.status}`
          await markError(errMsg)
          return jsonResponse({ ok: false, error: errMsg }, 502)
        }
        const responseData = await res.json().catch(() => ({}))
        const externalId =
          typeof responseData?.externalOrderId === 'string'
            ? responseData.externalOrderId
            : order.order_reference

        await Promise.all([
          adminClient
            .from('orders')
            .update({ external_pos_order_id: externalId, pos_synced_at: nowIso })
            .eq('id', order.id),
          markConnected(),
        ])
        return jsonResponse({ ok: true, externalOrderId: externalId, syncedAt: nowIso })
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'POS webhook sync failed'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 502)
      }
    }

    if (connection.provider === 'LOYVERSE') {
      if (!connection.api_key) {
        const errMsg = 'Missing Loyverse API access token'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 400)
      }

      const baseUrl = (connection.endpoint_url || 'https://api.loyverse.com/v1.0').replace(/\/$/, '')
      const paymentTypeId = configString(connection.config, 'loyversePaymentTypeId')
      const receiptPayload: Record<string, unknown> = {
        receipt_type: 'SALE',
        receipt_date: order.created_at,
        note: order.notes ? `${order.order_reference} — ${order.notes}` : order.order_reference,
        line_items: order.order_items.map((item) => ({
          quantity: item.quantity,
          price: item.unit_price,
          line_note: item.item_name,
          total_money: item.line_total,
        })),
        total_money: order.total,
      }
      if (connection.external_store_id) {
        receiptPayload.store_id = connection.external_store_id
      }
      if (paymentTypeId) {
        receiptPayload.payments = [{ payment_type_id: paymentTypeId, money_amount: order.total }]
      }

      try {
        const res = await fetch(`${baseUrl}/receipts`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${connection.api_key}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(receiptPayload),
          signal: AbortSignal.timeout(10000),
        })
        if (!res.ok) {
          const errText = await res.text().catch(() => '')
          const errMsg = `Loyverse receipt sync failed (HTTP ${res.status})${errText ? `: ${errText.slice(0, 140)}` : ''}`
          await markError(errMsg)
          return jsonResponse({ ok: false, error: errMsg }, 502)
        }
        const created = (await res.json().catch(() => ({}))) as {
          receipt_number?: string
          id?: string
        }
        const externalId = created.receipt_number || created.id || `LOYVERSE-${order.order_reference}`

        await Promise.all([
          adminClient
            .from('orders')
            .update({ external_pos_order_id: externalId, pos_synced_at: nowIso })
            .eq('id', order.id),
          markConnected(),
        ])
        return jsonResponse({
          ok: true,
          provider: 'LOYVERSE',
          externalOrderId: externalId,
          syncedAt: nowIso,
        })
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Loyverse sync failed'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 502)
      }
    }

    if (connection.provider === 'ODOO') {
      if (!connection.endpoint_url || !connection.api_key) {
        const errMsg = 'Odoo server URL and API key are required'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 400)
      }

      const db = configString(connection.config, 'odooDatabase') || connection.external_store_id
      const login = configString(connection.config, 'odooUsername')
      if (!db || !login) {
        const errMsg = 'Odoo database name and username are required to sync orders'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 400)
      }

      try {
        const uid = await odooJsonRpc(connection.endpoint_url, 'common', 'authenticate', [
          db,
          login,
          connection.api_key,
          {},
        ])
        if (typeof uid !== 'number' || uid <= 0) {
          const errMsg = 'Odoo authentication failed'
          await markError(errMsg)
          return jsonResponse({ ok: false, error: errMsg }, 401)
        }

        const odooOrderValues: Record<string, unknown> = {
          name: order.order_reference,
          pos_reference: order.order_reference,
          amount_total: order.total,
          amount_tax: order.tax_amount ?? 0,
          amount_paid: order.total,
          amount_return: 0,
          note: order.notes ?? `FairPrice ${order.order_type} order`,
        }

        const createdId = await odooJsonRpc(connection.endpoint_url, 'object', 'execute_kw', [
          db,
          uid,
          connection.api_key,
          'pos.order',
          'create',
          [odooOrderValues],
        ])
        const externalId = `ODOO-${String(createdId ?? order.order_reference)}`

        await Promise.all([
          adminClient
            .from('orders')
            .update({ external_pos_order_id: externalId, pos_synced_at: nowIso })
            .eq('id', order.id),
          markConnected(),
        ])
        return jsonResponse({
          ok: true,
          provider: 'ODOO',
          externalOrderId: externalId,
          syncedAt: nowIso,
        })
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Odoo sync failed'
        await markError(errMsg)
        return jsonResponse({ ok: false, error: errMsg }, 502)
      }
    }

    return jsonResponse({ ok: false, error: `Unsupported provider: ${connection.provider}` }, 400)
  }

  return jsonResponse({ error: 'Unsupported action' }, 400)
})
