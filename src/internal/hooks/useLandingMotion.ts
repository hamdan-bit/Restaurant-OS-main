import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { animate } from 'motion'

const sections = ['features', 'workflow', 'pricing'] as const
type Section = typeof sections[number]
const isSection = (value: string): value is Section => sections.includes(value as Section)
const easing: [number, number, number, number] = [.22, .8, .22, 1]
const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

/** Fragment navigation remains a real history entry and supports repeat clicks,
 * deep links, Back/Forward, keyboard focus, interruption and reduced motion. */
export function useLandingMotion() {
  const location = useLocation()
  const navigate = useNavigate()
  const [active, setActive] = useState<Section | null>(null)
  const pendingFocus = useRef<Section | null>(null)
  const previousHash = useRef('')
  const scrolling = useRef(false)
  const settled = useRef<{ id: Section | null; y: number } | null>(null)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      if (scrolling.current) return
      if (settled.current && Math.abs(scrollY - settled.current.y) < 2) {
        setActive(settled.current.id)
        return
      }
      settled.current = null
      const header = document.querySelector('.landing-header')?.getBoundingClientRect().height ?? 0
      let current: Section | null = null
      const threshold = header + Math.min(200, innerHeight * .28)
      for (const id of sections) {
        const element = document.getElementById(id)
        if (element && element.getBoundingClientRect().top <= threshold) current = id
      }
      if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 4) current = 'pricing'
      setActive(current)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [])

  useEffect(() => {
    const fragment = location.hash.slice(1)
    const previous = previousHash.current
    previousHash.current = location.hash
    const goingTop = !fragment && !!previous
    if (!isSection(fragment) && !goingTop) return
    const id = isSection(fragment) ? fragment : null
    const section = id ? document.getElementById(id) : document.getElementById('landing-main')
    if (!section) return
    const landing = section.closest<HTMLElement>('.landing-page')
    const heading = id ? section.querySelector<HTMLElement>('h2') : null
    const focus = pendingFocus.current === id && id !== null
    pendingFocus.current = null
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const headerHeight = document.querySelector('.landing-header')?.getBoundingClientRect().height ?? 0
    const destination = id
      ? Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, section.getBoundingClientRect().top + scrollY - headerHeight - 18))
      : 0
    const from = window.scrollY
    settled.current = null
    let disposed = false
    let scrollControl: { stop: () => void } | undefined
    let accentControl: { stop: () => void } | undefined
    let originalOpacity = ''
    let originalTransform = ''
    const restoreHeading = () => {
      if (!heading || !accentControl) return
      heading.style.opacity = originalOpacity
      heading.style.transform = originalTransform
      accentControl = undefined
    }
    const removeListeners = () => {
      window.removeEventListener('wheel', interrupt)
      window.removeEventListener('touchstart', interrupt)
      window.removeEventListener('pointerdown', interrupt)
      window.removeEventListener('keydown', keyInterrupt)
      media.removeEventListener('change', interrupt)
    }
    function interrupt() {
      if (disposed) return
      disposed = true
      scrollControl?.stop()
      accentControl?.stop()
      restoreHeading()
      scrolling.current = false
      landing?.removeAttribute('data-motion-scrolling')
      removeListeners()
    }
    function keyInterrupt(event: KeyboardEvent) {
      if (scrollKeys.has(event.key)) interrupt()
    }
    function finish() {
      if (disposed) return
      settled.current = { id, y: destination }
      window.scrollTo({ top: destination, left: 0, behavior: 'instant' })
      scrolling.current = false
      landing?.removeAttribute('data-motion-scrolling')
      setActive(id)
      if (focus) heading?.focus({ preventScroll: true })
      if (heading && !media.matches) {
        originalOpacity = heading.style.opacity
        originalTransform = heading.style.transform
        const animation = animate(heading, { opacity: [.72, 1], transform: ['translateY(10px)', 'none'] }, { duration: .34, ease: easing })
        accentControl = animation
        void animation.then(() => {
          if (!disposed) restoreHeading()
          removeListeners()
        })
      } else {
        removeListeners()
      }
    }

    setActive(id)
    if (media.matches) {
      settled.current = { id, y: destination }
      window.scrollTo({ top: destination, left: 0, behavior: 'instant' })
      if (focus) heading?.focus({ preventScroll: true })
      return
    }
    window.addEventListener('wheel', interrupt, { passive: true })
    window.addEventListener('touchstart', interrupt, { passive: true })
    window.addEventListener('pointerdown', interrupt, { passive: true })
    window.addEventListener('keydown', keyInterrupt)
    media.addEventListener('change', interrupt)
    if (Math.abs(destination - from) < 2) {
      finish()
      return interrupt
    }
    scrolling.current = true
    landing?.setAttribute('data-motion-scrolling', id ?? 'top')
    const duration = Math.max(.46, Math.min(.88, .32 + Math.abs(destination - from) / 1700))
    const animation = animate(from, destination, {
      duration,
      ease: easing,
      onUpdate: y => { if (!disposed) window.scrollTo({ top: y, left: 0, behavior: 'instant' }) },
    })
    scrollControl = animation
    void animation.then(finish)
    return interrupt
  }, [location.hash, location.key])

  function anchor(event: MouseEvent<HTMLAnchorElement>, id: Section) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    pendingFocus.current = id
    navigate({ pathname: location.pathname, search: location.search, hash: '#' + id }, {
      replace: location.hash === '#' + id,
      preventScrollReset: true,
    })
  }

  return { active, anchor }
}
