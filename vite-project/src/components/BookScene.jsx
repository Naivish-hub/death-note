import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import './BookScene.css'

const BookCanvas = lazy(() => import('./BookCanvas'))

/**
 * Pinned layer holding the 3D book. Three.js is loaded only after the hero
 * video is ready, and only renders while the layer is on screen.
 */
export default function BookScene({ rootRef, canPreload }) {
  const layerRef = useRef(null)
  const [shouldLoad, setShouldLoad] = useState(false)
  const [active, setActive] = useState(false)

  // Load in a quiet moment once the hero is ready...
  useEffect(() => {
    if (!canPreload) return
    let idleId = 0
    const timer = setTimeout(() => {
      if (window.requestIdleCallback) {
        idleId = window.requestIdleCallback(() => setShouldLoad(true), { timeout: 4000 })
      } else {
        setShouldLoad(true)
      }
    }, 1000)
    return () => {
      clearTimeout(timer)
      if (idleId) window.cancelIdleCallback(idleId)
    }
  }, [canPreload])

  // ...or at once if the visitor is already here.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setActive(entry.isIntersecting)
        if (entry.isIntersecting) setShouldLoad(true)
      },
      { rootMargin: '25% 0px' },
    )
    observer.observe(layerRef.current)
    return () => observer.disconnect()
  }, [])

  // Read live, so it can't go stale when fonts or a resize change the layout.
  const getProgress = useCallback(() => {
    const root = rootRef.current
    if (!root) return 0
    const rect = root.getBoundingClientRect()
    const total = rect.height - window.innerHeight
    return total > 0 ? Math.max(0, Math.min(1, -rect.top / total)) : 0
  }, [rootRef])

  return (
    <div ref={layerRef} className="book-layer">
      {shouldLoad && (
        <Suspense fallback={null}>
          <BookCanvas getProgress={getProgress} active={active} />
        </Suspense>
      )}
      <div className="book-vignette" />
    </div>
  )
}
