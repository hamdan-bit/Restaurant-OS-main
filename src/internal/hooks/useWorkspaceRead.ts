import { useCallback, useEffect, useRef, useState } from 'react'

// Reads only. A late response must never replace a newer snapshot or revive an old route.
export function useWorkspaceRead<T>(read: () => Promise<T>) {
  const [snapshot, setSnapshot] = useState<{ data: T; at: Date }>()
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(true)
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const sequence = useRef(0)
  const mounted = useRef(false)

  const load = useCallback(async (background: boolean) => {
    if (!mounted.current) return
    const request = ++sequence.current
    if (!background) setRefreshing(true)
    try {
      const data = await read()
      if (!mounted.current || request !== sequence.current) return
      setSnapshot({ data, at: new Date() })
      setError(null)
    } catch (reason) {
      if (mounted.current && request === sequence.current)
        setError(reason instanceof Error ? reason.message : 'Unable to load workspace data.')
    } finally {
      if (mounted.current && request === sequence.current) setRefreshing(false)
    }
  }, [read])

  const refresh = useCallback(() => load(false), [load])
  const sync = useCallback(() => load(true), [load])

  useEffect(() => {
    mounted.current = true
    const initial = ++sequence.current
    void Promise.resolve().then(() => {
      if (initial === sequence.current) return refresh()
    })
    function disconnect() {
      setOffline(true)
    }
    function reconnect() {
      setOffline(false)
      void refresh()
    }
    window.addEventListener('offline', disconnect)
    window.addEventListener('online', reconnect)
    return () => {
      mounted.current = false
      window.removeEventListener('offline', disconnect)
      window.removeEventListener('online', reconnect)
    }
  }, [refresh])

  return {
    data: snapshot?.data,
    at: snapshot?.at,
    error,
    refreshing,
    offline,
    refresh,
    sync,
    loading: !snapshot && !error,
  }
}
