import { useEffect } from 'react'
import { downloadVideo } from '../downloadVideo'

const FPS = 30
const FRAME_COUNT = 741
const SMOOTHING = 7 // higher = follows the scroll more tightly

const clamp01 = (v) => Math.max(0, Math.min(1, v))

/**
 * Scrubs a video with the scroll position of `trackRef`.
 *
 * - `getSources` resolves to versions of the same video, smallest first. Each one is
 *   downloaded completely before it is shown, so the video can always follow
 *   the scroll: a slow connection means a softer picture, never a stuck one.
 * - Scroll progress is damped every animation frame, so a wheel tick glides
 *   through the frames in between instead of jumping over them.
 * - Only one seek is in flight at a time; it always goes to the newest frame.
 * - The loop stops when nothing is moving.
 *
 * All versions need a short keyframe interval (see README) to seek quickly.
 * `getSources`, `onProgress`, `onReady` and `onQuality` must keep the same identity.
 */
export function useScrubVideo({ trackRef, videoARef, videoBRef, getSources, onProgress, onReady, onQuality }) {
  useEffect(() => {
    const track = trackRef.current
    const videos = [videoARef.current, videoBRef.current]
    if (!track || !videos[0] || !videos[1]) return

    const abort = new AbortController()
    const { signal } = abort
    let active = null
    let raf = 0
    let lastTime = 0
    let shownFrame = -1

    const readProgress = () => {
      const rect = track.getBoundingClientRect()
      return clamp01(-rect.top / (rect.height - window.innerHeight || 1))
    }

    let current = readProgress()

    const frameTime = (frame) => (frame + 0.5) / FPS
    const wantedFrame = () => Math.round(current * (FRAME_COUNT - 1))

    // Returns false while the frame we want is not on its way yet.
    const seek = () => {
      const frame = wantedFrame()
      if (!active || frame === shownFrame) return true
      if (active.seeking) return false
      shownFrame = frame
      active.currentTime = frameTime(frame)
      return true
    }

    const tick = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1)
      lastTime = now

      const target = readProgress()
      current += (target - current) * (1 - Math.exp(-SMOOTHING * dt))
      const settled = Math.abs(target - current) < 0.0002
      if (settled) current = target

      onProgress(current)
      const seeked = seek()
      raf = settled && seeked ? 0 : requestAnimationFrame(tick)
    }

    const wake = () => {
      if (raf) return
      lastTime = performance.now()
      raf = requestAnimationFrame(tick)
    }

    window.addEventListener('scroll', wake, { passive: true, signal })
    window.addEventListener('resize', wake, { passive: true, signal })

    // Resolves on the event, or after `ms`: phones don't always send media
    // events for a paused video, and the page must never wait for one forever.
    const once = (video, event, ms) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, ms)
        const listen = (name, done) =>
          video.addEventListener(
            name,
            () => {
              clearTimeout(timer)
              done()
            },
            { signal, once: true },
          )
        listen(event, resolve)
        listen('error', () => reject(video.error))
      })

    const unload = (video) => {
      const url = video.src
      video.style.opacity = ''
      video.removeAttribute('src')
      video.load()
      if (url) URL.revokeObjectURL(url)
    }

    // Phones load and paint no frames until a video has been played once.
    const isTouch = window.matchMedia('(pointer: coarse)').matches
    const primed = new WeakSet()
    const prime = async (video) => {
      if (!isTouch || primed.has(video)) return
      try {
        await Promise.race([
          video.play(),
          new Promise((_, reject) => setTimeout(reject, 3000)),
        ])
        primed.add(video)
      } catch {
        // Refused, e.g. in low power mode; the first touch tries again.
      }
      video.pause()
    }

    // Playing is always allowed from a touch.
    const primeOnTouch = async () => {
      if (!active || primed.has(active)) return
      await prime(active)
      if (signal.aborted) return
      shownFrame = -1
      wake()
    }
    if (isTouch) window.addEventListener('touchend', primeOnTouch, { passive: true, signal })

    const show = async (blob) => {
      const previous = active
      const next = videos.find((video) => video !== previous)

      // Only wait for the metadata: iPhones hold back the first frame until
      // the video has been played.
      const loaded = once(next, 'loadedmetadata', 8000)
      primed.delete(next)
      next.src = URL.createObjectURL(blob)
      next.load()
      await loaded
      await prime(next)
      if (signal.aborted) return

      // Line the new version up with the current frame before revealing it.
      const seeked = once(next, 'seeked', 3000)
      next.currentTime = frameTime(wantedFrame())
      await seeked
      if (signal.aborted) return

      active = next
      shownFrame = -1
      next.style.opacity = '1'
      if (previous) unload(previous)
      wake()
    }

    // Progress towards the sharpest version, over all versions after the first.
    let lastPercent = -1
    const reportQuality = (index, count) => (fraction) => {
      const percent = Math.floor(((index - 1 + fraction) / (count - 1)) * 100)
      if (percent === lastPercent || signal.aborted) return
      lastPercent = percent
      onQuality(percent)
    }

    const loadAll = async () => {
      const sources = await getSources()
      for (const [index, src] of sources.entries()) {
        try {
          const blob = await downloadVideo(src, signal, index === 0 ? undefined : reportQuality(index, sources.length))
          if (signal.aborted) return
          await show(blob)
        } catch {
          // Keep whatever is showing and try the next version.
        }
        if (signal.aborted) return
        if (index === 0) onReady()
      }
      onQuality(null)
    }

    loadAll()
    onProgress(current)

    return () => {
      abort.abort()
      cancelAnimationFrame(raf)
      videos.forEach(unload)
    }
  }, [trackRef, videoARef, videoBRef, getSources, onProgress, onReady, onQuality])
}
