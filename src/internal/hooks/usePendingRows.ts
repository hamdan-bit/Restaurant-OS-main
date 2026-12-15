import { useRef, useState } from 'react'

// Protect against repeated submissions before React paints the disabled state.
export function usePendingRows() {
  const pending = useRef(new Set<string>())
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set())
  function begin(id: string) {
    if (pending.current.has(id)) return false
    pending.current.add(id)
    setIds(new Set(pending.current))
    return true
  }
  function finish(id: string) {
    pending.current.delete(id)
    setIds(new Set(pending.current))
  }
  return { ids, begin, finish }
}
