// The hero video in several sizes, smallest first (see README for the encodes).
const AV1 = ['/video/hero-av1-640.mp4', '/video/hero-av1-1280.mp4', '/video/hero-av1-1920.mp4']
const H264 = ['/video/hero-h264-480.mp4', '/video/hero-h264-960.mp4', '/video/hero-h264-1920.mp4']

// Phones held sideways stop at a size that suits their screen and data plan.
const PHONE_AV1 = AV1.slice(0, 2)
const PHONE_H264 = [H264[0], '/video/hero-h264-1600.mp4']

// Phones held upright only show the middle of the picture, so these versions
// are cropped to it. index.html starts downloading the first one early; keep
// the path and the media query there in sync.
const UPRIGHT = ['/video/hero-upright-384.mp4', '/video/hero-upright-480.mp4']
const UPRIGHT_QUERY = '(max-aspect-ratio: 9/16)'

const AV1_TYPE = 'video/mp4; codecs="av01.0.08M.10"'

// AV1 looks better for its size, but is only quick enough to scrub when the
// device decodes it in hardware.
async function hasFastAv1() {
  try {
    const info = await navigator.mediaCapabilities.decodingInfo({
      type: 'file',
      video: { contentType: AV1_TYPE, width: 1920, height: 1080, bitrate: 3_000_000, framerate: 60 },
    })
    return info.supported && info.powerEfficient
  } catch {
    return false
  }
}

/** Picks the versions this device should load, in order. */
export async function getHeroSources() {
  const av1 = await hasFastAv1()
  if (window.matchMedia(UPRIGHT_QUERY).matches) {
    if (navigator.connection?.saveData) return UPRIGHT
    return [...UPRIGHT, `/video/hero-upright-${av1 ? 'av1' : 'h264'}-1080.mp4`]
  }
  if (navigator.connection?.saveData) return (av1 ? AV1 : H264).slice(0, 2)
  const isPhone = Math.min(window.innerWidth, window.innerHeight) < 600
  if (isPhone) return av1 ? PHONE_AV1 : PHONE_H264
  return av1 ? AV1 : H264
}
