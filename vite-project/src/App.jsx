import { useCallback, useRef, useState } from 'react'
import Hero from './components/Hero'
import BookScene from './components/BookScene'
import BookSection1 from './components/Booksection1'
import BookSection2 from './components/Booksection2'

// The bookRootRef element drives the book's scroll progress. BookScene pins a
// canvas for the height of that element, and the two rule sections scroll over
// it as normal page content.
export default function App() {
  const bookRootRef = useRef(null)
  // The 3D book waits for the sharpest hero video, so they don't share bandwidth.
  const [heroLoaded, setHeroLoaded] = useState(false)
  const handleHeroLoaded = useCallback(() => setHeroLoaded(true), [])

  return (
    <div style={{ background: '#0a0a0a' }}>
      <Hero onFullyLoaded={handleHeroLoaded} />
      <div ref={bookRootRef} style={{ position: 'relative' }}>
        <BookScene rootRef={bookRootRef} canPreload={heroLoaded} />
        {/* Pull the sections up over the pinned canvas */}
        <div style={{ marginTop: '-100vh', position: 'relative', zIndex: 1 }}>
          <BookSection1 />
          <BookSection2 />
        </div>
      </div>
    </div>
  )
}
