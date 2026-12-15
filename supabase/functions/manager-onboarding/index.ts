import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

type InviteRequest = {
  restaurantId: string
  email: string
  fullName: string
  preset?: 'FLOOR_MANAGER' | 'SHIFT_LEAD' | 'SENIOR_MANAGER'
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

async function findAuthUserByEmail(
  adminClient: ReturnType<typeof createClient>,
  email: string,
) {
  const normalized = email.trim().toLowerCase()
  for (let page = 1; ; page += 1) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage: 1000,
    })
    if (error || !data?.users?.length) return null
    const match = data.users.find(
      (user) => user.email?.toLowerCase() === normalized,
    )
    if (match) return match
    if (data.users.length < 1000) return null
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Authentication is required' }, 401)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Function is not configured' }, 500)
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  })
  const adminClient = createClient(supabaseUrl, serviceRoleKey)

  let payload: InviteRequest
  try {
    payload = await request.json() as InviteRequest
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400)
  }

  if (!payload.restaurantId || !payload.email || !payload.fullName) {
    return jsonResponse({ error: 'restaurantId, email and fullName are required' }, 400)
  }

  const normalizedEmail = payload.email.trim().toLowerCase()
  const trimmedName = payload.fullName.trim()

  const { data: invitationId, error: createError } = await callerClient.rpc(
    'create_manager_invitation',
    {
      target_restaurant_id: payload.restaurantId,
      manager_email: normalizedEmail,
      manager_name: trimmedName,
      manager_preset: payload.preset ?? 'FLOOR_MANAGER',
    },
  )

  if (createError) {
    return jsonResponse({ error: createError.message }, 400)
  }

  const existingUser = await findAuthUserByEmail(adminClient, normalizedEmail)
  if (existingUser) {
    await adminClient
      .from('manager_invitations')
      .update({ invited_user_id: existingUser.id })
      .eq('id', invitationId)

    return jsonResponse({
      invitationId,
      userId: existingUser.id,
      status: 'PENDING',
      existingUser: true,
      emailSent: false,
      invitePath: `/accept-invite?invitationId=${invitationId}`,
    }, 201)
  }

  const origin = request.headers.get('origin')?.replace(/\/$/, '')
  const redirectTo =
    Deno.env.get('MANAGER_INVITE_REDIRECT_URL') ||
    (origin ? `${origin}/accept-invite?invitationId=${invitationId}` : undefined)

  const { data: inviteData, error: inviteError } =
    await adminClient.auth.admin.inviteUserByEmail(normalizedEmail, {
      data: {
        full_name: trimmedName,
        manager_invitation_id: invitationId,
      },
      ...(redirectTo ? { redirectTo } : {}),
    })

  if (inviteError) {
    return jsonResponse({
      invitationId,
      userId: null,
      status: 'PENDING',
      existingUser: false,
      emailSent: false,
      warning: inviteError.message,
      invitePath: `/accept-invite?invitationId=${invitationId}`,
    }, 201)
  }

  if (inviteData.user?.id) {
    await adminClient
      .from('manager_invitations')
      .update({ invited_user_id: inviteData.user.id })
      .eq('id', invitationId)
  }

  return jsonResponse({
    invitationId,
    userId: inviteData.user?.id ?? null,
    status: 'PENDING',
    existingUser: false,
    emailSent: true,
    invitePath: `/accept-invite?invitationId=${invitationId}`,
  }, 201)
})
