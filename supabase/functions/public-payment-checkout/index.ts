import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

type CheckoutRequest = {
  orderId: string
  orderReference: string
  method: 'MOBILE_MONEY' | 'CARD'
  phone?: string
  outcome?: 'succeeded' | 'failed'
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

async function signPayload(secret: string, payload: string) {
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

async function triggerPosSyncBestEffort(
  supabaseUrl: string,
  serviceRoleKey: string,
  restaurantId: string,
  orderId: string,
) {
  try {
    await fetch(`${supabaseUrl}/functions/v1/pos-sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      body: JSON.stringify({
        action: 'sync_order',
        restaurantId,
        orderId,
      }),
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    // Best-effort POS sync should never fail checkout
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const webhookSecret = Deno.env.get('PAYMENT_WEBHOOK_SECRET')
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Payment checkout function is not configured' }, 500)
  }

  let payload: CheckoutRequest
  try {
    payload = await request.json() as CheckoutRequest
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400)
  }

  if (!payload.orderId || !payload.orderReference || !['MOBILE_MONEY', 'CARD'].includes(payload.method)) {
    return jsonResponse({ error: 'orderId, orderReference, and a valid payment method are required' }, 400)
  }

  if (payload.method === 'MOBILE_MONEY' && !payload.phone?.trim()) {
    return jsonResponse({ error: 'Mobile money phone number is required' }, 400)
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey)

  const { data: order, error: orderError } = await adminClient
    .from('orders')
    .select('id, restaurant_id, order_reference, order_type, status, total')
    .eq('id', payload.orderId)
    .eq('order_reference', payload.orderReference.trim())
    .single()

  if (orderError || !order) {
    return jsonResponse({ error: 'Order not found' }, 404)
  }

  if (order.order_type !== 'REMOTE') {
    return jsonResponse({ error: 'Online checkout is only available for remote orders' }, 400)
  }

  const { data: restaurant, error: restError } = await adminClient
    .from('restaurants')
    .select('currency')
    .eq('id', order.restaurant_id)
    .single()

  if (restError || !restaurant) {
    return jsonResponse({ error: 'Restaurant currency not found' }, 400)
  }

  const { data: payments } = await adminClient
    .from('payments')
    .select('id, status')
    .eq('order_id', order.id)
    .order('created_at', { ascending: false })

  const confirmedPayment = payments?.find((p) => p.status === 'CONFIRMED')
  if (confirmedPayment) {
    return jsonResponse({
      paymentId: confirmedPayment.id,
      orderId: order.id,
      paymentStatus: 'CONFIRMED',
      orderStatus: order.status,
      alreadyProcessed: true,
    })
  }

  const pendingPayment = payments?.find((p) => p.status === 'PENDING')
  if (pendingPayment) {
    await adminClient
      .from('payments')
      .update({ method: payload.method, updated_at: new Date().toISOString() })
      .eq('id', pendingPayment.id)
  } else {
    const { error: insertError } = await adminClient
      .from('payments')
      .insert({
        restaurant_id: order.restaurant_id,
        order_id: order.id,
        amount: order.total,
        method: payload.method,
        status: 'PENDING',
      })
    if (insertError) {
      return jsonResponse({ error: insertError.message }, 400)
    }
  }

  const eventId = `evt_${crypto.randomUUID()}`
  const providerReference = `FP-${payload.method === 'MOBILE_MONEY' ? 'MOMO' : 'CARD'}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
  const outcome = payload.outcome === 'failed' ? 'failed' : 'succeeded'

  const webhookPayload = {
    eventId,
    providerReference,
    orderReference: order.order_reference,
    status: outcome,
    amount: order.total,
    currency: restaurant.currency,
  }

  if (webhookSecret) {
    const rawBody = JSON.stringify(webhookPayload)
    const signature = await signPayload(webhookSecret, rawBody)
    const webhookRes = await fetch(`${supabaseUrl}/functions/v1/payment-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-payment-signature': signature,
      },
      body: rawBody,
    })
    const webhookJson = await webhookRes.json()
    if (!webhookRes.ok) {
      return jsonResponse({ error: webhookJson.error ?? 'Payment webhook failed' }, webhookRes.status)
    }
    return jsonResponse({
      ...webhookJson,
      providerReference,
    })
  }

  const { data: reconciled, error: reconcileError } = await adminClient.rpc('reconcile_remote_payment', {
    webhook_event_id: eventId,
    webhook_provider_reference: providerReference,
    order_reference_value: order.order_reference,
    webhook_status: outcome,
    webhook_amount: order.total,
    webhook_currency: restaurant.currency,
    webhook_payload: webhookPayload,
  })

  if (reconcileError) {
    return jsonResponse({ error: reconcileError.message }, 400)
  }

  const result = Array.isArray(reconciled) ? reconciled[0] : reconciled
  if (result?.payment_status === 'CONFIRMED' && !result?.already_processed) {
    await triggerPosSyncBestEffort(supabaseUrl, serviceRoleKey, order.restaurant_id, order.id)
  }

  return jsonResponse({
    paymentId: result.payment_id,
    orderId: result.order_id,
    paymentStatus: result.payment_status,
    orderStatus: result.order_status,
    alreadyProcessed: result.already_processed,
    providerReference,
  })
})
