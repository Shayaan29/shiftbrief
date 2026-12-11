import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { ResourceRef } from '@/domain/types'

interface HighlightState {
  highlighted: ResourceRef | null
  highlight: (ref: ResourceRef) => void
  /** Counts citations to observations, so the vitals table can open when one is clicked. */
  revealCount: number
}

const HighlightContext = createContext<HighlightState>({
  highlighted: null,
  highlight: () => {},
  revealCount: 0,
})

/**
 * Lets a citation in the draft point at the vital, medication or task it came from. Elements
 * opt in with `data-source="Observation/123 Observation/456"`.
 */
export function HighlightProvider({ children }: { children: ReactNode }) {
  const [highlighted, setHighlighted] = useState<ResourceRef | null>(null)
  const [revealCount, setRevealCount] = useState(0)

  const highlight = useCallback((ref: ResourceRef) => {
    setHighlighted(null)
    if (ref.startsWith('Observation/')) setRevealCount((n) => n + 1)
    // Set on the next frame so clicking the same citation twice re-triggers the effect.
    requestAnimationFrame(() => setHighlighted(ref))
  }, [])

  useEffect(() => {
    if (!highlighted) return
    const frame = requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-source~="${CSS.escape(highlighted)}"]`)
      if (el) {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' })
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
        el.focus({ preventScroll: true })
      }
    })
    const timeout = setTimeout(() => setHighlighted(null), 5000)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timeout)
    }
  }, [highlighted])

  const value = useMemo(
    () => ({ highlighted, highlight, revealCount }),
    [highlighted, highlight, revealCount],
  )
  return <HighlightContext.Provider value={value}>{children}</HighlightContext.Provider>
}

export function useHighlight() {
  return useContext(HighlightContext)
}

/** Props for an element that can be the target of a citation. */
export function useSourceProps(refs: Array<ResourceRef | undefined>) {
  const { highlighted } = useHighlight()
  const list = refs.filter((r): r is ResourceRef => Boolean(r))
  const active = highlighted !== null && list.includes(highlighted)
  return {
    'data-source': list.join(' ') || undefined,
    'data-highlighted': active || undefined,
  }
}
