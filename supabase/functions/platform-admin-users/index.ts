import { createClient, type User } from 'https://esm.sh/@supabase/supabase-js@2'

type PlatformRole = 'PLATFORM_ADMIN' | 'SUPPORT_STAFF'
type RequestPayload =
  | { action: 'list' }
  | { action: 'invite'; email: string; fullName: string; role: PlatformRole }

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

function fullName(user: User) {
  const metadataName = user.user_metadata.full_name ?? user.user_metadata.name
  return typeof metadataName === 'string' && metadataName.trim()
    ? metadataName.trim()
    : 'Platform user'
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return jsonResponse({ error: 'Authentication is required' }, 401)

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
  const { data: callerData, error: callerError } = await callerClient.auth.getUser()
  if (callerError || !callerData.user) return jsonResponse({ error: 'Authentication is invalid' }, 401)

  const { data: callerRole, error: roleError } = await callerClient
    .from('platform_users')
    .select('role, is_active')
    .eq('user_id', callerData.user.id)
    .maybeSingle()
  if (roleError) return jsonResponse({ error: roleError.message }, 500)
  if (callerRole?.role !== 'SUPER_ADMIN' || !callerRole.is_active) {
    return jsonResponse({ error: 'Only active Super Administrators can manage platform users' }, 403)
  }

  let payload: RequestPayload
  try {
    const body: unknown = await request.json()
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'Invalid JSON request body' }, 400)
    }
    payload = body as RequestPayload
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400)
  }

  if (payload.action === 'list') {
    const { data: platformUsers, error: usersError } = await adminClient
      .from('platform_users')
      .select('user_id, role, is_active, created_at')
      .order('created_at', { ascending: false })
    if (usersError) return jsonResponse({ error: usersError.message }, 500)

    const authUsers: User[] = []
    for (let page = 1; ; page += 1) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 })
      if (error) return jsonResponse({ error: error.message }, 500)
      authUsers.push(...data.users)
      if (data.users.length < 1000) break
    }
    const authUsersById = new Map(authUsers.map((user) => [user.id, user]))
    const records = (platformUsers ?? []).map((record) => {
      const user = authUsersById.get(record.user_id)
      return {
        ...record,
        full_name: user ? fullName(user) : 'Platform user',
        email: user?.email ?? '',
        last_active_at: user?.last_sign_in_at ?? null,
      }
    })
    return jsonResponse(records)
  }

  if (payload.action !== 'invite'
    || typeof payload.email !== 'string'
    || typeof payload.fullName !== 'string'
    || typeof payload.role !== 'string') {
    return jsonResponse({ error: 'Invite action requires fullName, email, and role' }, 400)
  }
  if (callerRole.role !== 'SUPER_ADMIN') {
    return jsonResponse({ error: 'Only Super Administrators can invite platform users' }, 403)
  }
  const email = payload.email.trim().toLowerCase()
  const name = payload.fullName.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 120) {
    return jsonResponse({ error: 'Enter a valid email address and full name' }, 400)
  }
  if (payload.role !== 'PLATFORM_ADMIN' && payload.role !== 'SUPPORT_STAFF') {
    return jsonResponse({ error: 'Choose a supported platform role' }, 400)
  }

  let existingUser = false
  for (let page = 1; ; page += 1) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) return jsonResponse({ error: error.message }, 500)
    if (data.users.some((user) => user.email?.toLowerCase() === email)) {
      existingUser = true
      break
    }
    if (data.users.length < 1000) break
  }
  if (existingUser) return jsonResponse({ error: 'An account already exists for this email address' }, 409)

  const redirectTo = Deno.env.get('PLATFORM_ADMIN_INVITE_REDIRECT_URL')
  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: name },
    ...(redirectTo ? { redirectTo } : {}),
  })
  if (inviteError || !inviteData.user) {
    return jsonResponse({ error: inviteError?.message ?? 'Could not create the invitation' }, 502)
  }

  const { error: insertError } = await adminClient.from('platform_users').insert({
    user_id: inviteData.user.id,
    role: payload.role,
    is_active: true,
  })
  if (insertError) {
    const { error: cleanupError } = await adminClient.auth.admin.deleteUser(inviteData.user.id)
    return jsonResponse({
      error: cleanupError
        ? `${insertError.message}; invited auth user cleanup failed: ${cleanupError.message}`
        : insertError.message,
    }, 502)
  }

  return jsonResponse({
    user_id: inviteData.user.id,
    full_name: name,
    email,
    role: payload.role,
    is_active: true,
    created_at: new Date().toISOString(),
    last_active_at: null,
  }, 201)
})
