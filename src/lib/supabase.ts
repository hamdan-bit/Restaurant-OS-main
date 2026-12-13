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
let persistAuthSession = typeof window !== 'undefined'
  && window.localStorage.getItem(rememberSessionKey) === 'true'

export function setAuthSessionPersistence(remember: boolean) {
  persistAuthSession = remember
  if (typeof window === 'undefined') return
  if (remember) {
    window.localStorage.setItem(rememberSessionKey, 'true')
  } else {
    window.localStorage.removeItem(rememberSessionKey)
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const key = window.localStorage.key(i)
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        window.localStorage.removeItem(key)
      }
    }
  }
}

const authStorage = {
  getItem(key: string) {
    const storage = persistAuthSession ? window.localStorage : window.sessionStorage
    return storage.getItem(key)
  },
  setItem(key: string, value: string) {
    const storage = persistAuthSession ? window.localStorage : window.sessionStorage
    storage.setItem(key, value)
  },
  removeItem(key: string) {
    window.localStorage.removeItem(key)
    window.sessionStorage.removeItem(key)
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
