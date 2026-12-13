import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. ' +
    'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local'
  )
}

const rememberSessionKey = 'fairprice-keep-signed-in'
const memoryStorage = new Map<string, string>()

let persistAuthSession = typeof window !== 'undefined'
  && window.localStorage.getItem(rememberSessionKey) === 'true'

function clearStoredAuthTokens(storage: Storage | undefined) {
  if (!storage) return
  for (let i = storage.length - 1; i >= 0; i -= 1) {
    const key = storage.key(i)
    if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
      storage.removeItem(key)
    }
  }
}

export function setAuthSessionPersistence(remember: boolean) {
  persistAuthSession = remember
  if (typeof window === 'undefined') return
  if (remember) {
    window.localStorage.setItem(rememberSessionKey, 'true')
  } else {
    window.localStorage.removeItem(rememberSessionKey)
    clearStoredAuthTokens(window.localStorage)
    clearStoredAuthTokens(window.sessionStorage)
  }
}

const authStorage = {
  getItem(key: string) {
    if (persistAuthSession && typeof window !== 'undefined') {
      return window.localStorage.getItem(key)
    }
    return memoryStorage.get(key) ?? null
  },
  setItem(key: string, value: string) {
    if (persistAuthSession && typeof window !== 'undefined') {
      window.localStorage.setItem(key, value)
      return
    }
    memoryStorage.set(key, value)
  },
  removeItem(key: string) {
    memoryStorage.delete(key)
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(key)
      window.sessionStorage.removeItem(key)
    }
  },
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: authStorage,
  },
})
