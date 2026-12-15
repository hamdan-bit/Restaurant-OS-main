import { useEffect, useState } from 'react'
import useMediaQuery from '@mui/material/useMediaQuery'
const key = 'fairprice.workspace.collapsed'
type Panel = 'help' | 'search' | 'drawer' | null
export function useWorkspaceNav() {
  const mobile = useMediaQuery('(max-width: 900px)', { noSsr: true })
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [panel, setPanel] = useState<Panel>(null)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(key) === 'true'
    } catch {
      return false
    }
  })
  function toggle() {
    if (mobile) {
      setPanel('drawer')
      return
    }
    setCollapsed(!collapsed)
    try {
      localStorage.setItem(key, String(!collapsed))
    } catch {
      /* Storage is optional. */
    }
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== 'k' ||
        event.altKey ||
        event.isComposing
      )
        return
      if (panel !== 'search' && (panel || document.querySelector('[aria-modal="true"],.profile-menu')))
        return
      event.preventDefault()
      if (!event.repeat) setPanel(panel === 'search' ? null : 'search')
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [panel])
  useEffect(() => {
    const breakpoint = matchMedia('(max-width: 900px)')
    const reset = () => setPanel((current) => (current === 'drawer' ? null : current))
    breakpoint.addEventListener('change', reset)
    return () => breakpoint.removeEventListener('change', reset)
  }, [])
  return {
    mobile,
    collapsed: !mobile && collapsed,
    toggle,
    panel,
    setPanel,
    duration: reduced ? 0 : 200,
  }
}
