import { useEffect, type RefObject } from 'react'

/** Never delay navigation or hide content; animate only the already-present surface. */
export default function useSurfaceEntry(ref: RefObject<HTMLElement | null>, route: string, selector?: string) {
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) return
    const root = ref.current
    const target = selector ? root?.querySelector<HTMLElement>(selector) : root
    const animation = target?.animate(
      [{ opacity: 0.82 }, { opacity: 1 }],
      { duration: selector ? 260 : 210, easing: 'cubic-bezier(.2, 0, 0, 1)' },
    )
    const cancel = () => animation?.cancel()
    motion.addEventListener('change', cancel)
    return () => {
      cancel()
      motion.removeEventListener('change', cancel)
    }
  }, [ref, route, selector])
}
