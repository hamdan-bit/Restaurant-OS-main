import { useEffect } from 'react'
import { animate } from 'motion'

/** Animate component groups once per mounted instance, only when in view.
 * Do not animate individual grid rows, charts, sticky/fixed roots or data refreshes. */
const surfaces = [
  '.landing-feature-card', '.landing-steps > li',
  '.fp-workspace .shell-content .MuiCard-root',
  '.fp-workspace .shell-content .fp-glass-metric',
  '.fp-workspace .shell-content .ui.segment',
  '.fp-workspace .shell-content .ui.card',
  '.fp-workspace .shell-content .fp-onboarding fieldset',
  '.fp-workspace .shell-content .fp-onboarding-card',
  '.fp-workspace .shell-content .fp-onboarding-submit',
  '.fp-workspace .shell-content .owner-form-card',
  '.fp-workspace .shell-content .owner-manager-list',
  '.fp-workspace .shell-content .owner-detail-card',
  '.fp-workspace .shell-content .owner-report-card',
  '.fp-workspace .shell-content .MuiDataGrid-root',
  '.public-ordering .public-hero',
  '.public-ordering .public-menu-filters',
  '.public-ordering .menu-card',
  '.public-ordering .public-cart-layout > *',
  '.public-ordering .item-modifier-group',
  '.public-ordering .public-checkout-breakdown',
  '.public-ordering .payment-checkout-box',
  '.public-ordering .public-result',
  '.public-ordering .public-state',
].join(',')
const ease: [number, number, number, number] = [.22, .8, .22, 1]

export function useSystemMotion() {
  useEffect(() => {
    const root = document.getElementById('root')
    if (!root || !('IntersectionObserver' in window)) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const seen = new WeakSet<HTMLElement>()
    const pending = new Set<HTMLElement>()
    const running = new Map<HTMLElement, () => void>()
    let intersection: IntersectionObserver | undefined
    let changes: MutationObserver | undefined

    const register = (element: HTMLElement) => {
      if (seen.has(element) || pending.has(element) || !element.isConnected) return
      // Nested surfaces are animated as a single group. Do not apply transforms
      // to containers that may contain positioned controls or virtualized rows.
      if (element.parentElement?.closest(surfaces)) return
      pending.add(element)
      intersection?.observe(element)
    }
    const scan = (node: HTMLElement) => {
      if (node.matches(surfaces)) register(node)
      node.querySelectorAll<HTMLElement>(surfaces).forEach(register)
    }
    const pause = () => {
      intersection?.disconnect()
      changes?.disconnect()
      pending.clear()
      for (const stop of running.values()) stop()
      running.clear()
    }
    const start = () => {
      pause()
      if (media.matches) return
      intersection = new IntersectionObserver(entries => {
        let index = 0
        for (const entry of entries) {
          if (!entry.isIntersecting || media.matches) continue
          const element = entry.target as HTMLElement
          intersection?.unobserve(element)
          pending.delete(element)
          if (!element.isConnected || seen.has(element)) continue
          seen.add(element)
          const opacity = element.style.opacity
          const transform = element.style.transform
          // The content is already visible. A modest fade/slide adds context without
          // disabling controls. Dense/positioned containers receive opacity only.
          const movable = element.matches('.landing-feature-card, .landing-steps > li, .public-ordering .menu-card, .fp-glass-metric') && !transform
          const keyframes = movable
            ? { opacity: [.84, 1], transform: ['translateY(8px)', 'none'] }
            : { opacity: [.86, 1] }
          element.dataset.fpMotionState = 'entering'
          const animation = animate(element, keyframes, { duration: .32, delay: Math.min(index++, 5) * .025, ease })
          let stopped = false
          const restore = () => {
            element.style.opacity = opacity
            if (movable) element.style.transform = transform
            element.dataset.fpMotionState = 'entered'
            running.delete(element)
          }
          running.set(element, () => {
            if (stopped) return
            stopped = true
            animation.stop()
            restore()
          })
          void animation.then(() => {
            if (!stopped) { stopped = true; restore() }
          })
        }
      }, { threshold: .08 })
      scan(root)
      changes = new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.addedNodes) if (node instanceof HTMLElement) scan(node)
        }
        for (const element of pending) {
          if (!element.isConnected) { intersection?.unobserve(element); pending.delete(element) }
        }
        for (const [element, stop] of running) if (!element.isConnected) stop()
      })
      changes.observe(root, { childList: true, subtree: true })
    }
    start()
    media.addEventListener('change', start)
    return () => { media.removeEventListener('change', start); pause() }
  }, [])
}
