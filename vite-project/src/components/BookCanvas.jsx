import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'

const MODEL_URL = '/models/deathnote.glb'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function lerp(a, b, t) { return a + (b - a) * t }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
function norm(p, lo, hi) { return clamp((p - lo) / (hi - lo), 0, 1) }
function ease(t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t }

// ─── Animation story ──────────────────────────────────────────────────────────
//
//  ACT 1  p 0.00 → 0.20   DROP IN
//         Book falls from y=+4 down to y=0.
//         Settles on the right, slight entry tilt clears on landing.
//
//  ACT 2  p 0.20 → 0.55   FULL FLIP — Section 1
//         Book stays right, does ONE complete Y rotation (0 → 2π).
//         Front cover → spine → back cover → spine → front cover.
//
//  ACT 3  p 0.55 → 0.70   SLIDE LEFT
//         Translates from right to left while rotation continues.
//         Section 1 fades out, Section 2 fades in.
//
//  ACT 4  p 0.70 → 1.00   Section 2
//         Book stays left, completes another half-turn (2π → 3π).

// `sideX` is how far the book sits from the centre; 0 on narrow screens.
function getTargets(p, sideX) {
  const isMobile = sideX === 0
  const targetXRight = sideX
  const targetXLeft  = -sideX
  const baseY        = isMobile ? 0.35 : 0.0

  // ── X position ──
  let x
  if (p < 0.50) {
    x = targetXRight
  } else if (p <= 0.68) {
    x = lerp(targetXRight, targetXLeft, ease(norm(p, 0.50, 0.68)))
  } else {
    x = targetXLeft
  }

  // ── Y position ──
  let y
  if (p < 0.15) {
    y = lerp(4.0, baseY, ease(norm(p, 0.00, 0.15)))
  } else {
    y = baseY + Math.sin(p * Math.PI * 4) * 0.08
  }

  // ── Rotation Y — continuous flip across both sections ──
  let rotY
  if (p < 0.15) {
    rotY = lerp(0.4, 0.0, ease(norm(p, 0.00, 0.15)))
  } else if (p <= 0.50) {
    rotY = lerp(0.0, Math.PI * 2, norm(p, 0.15, 0.50))
  } else if (p <= 0.68) {
    rotY = Math.PI * 2 + lerp(0.0, Math.PI, norm(p, 0.50, 0.68))
  } else {
    rotY = Math.PI * 3 + lerp(0.0, Math.PI * 2, norm(p, 0.68, 1.00))
  }

  // ── Rotation X / Z ──
  const rotX = p < 0.15
    ? lerp(0.15, 0.04, ease(norm(p, 0.00, 0.15)))
    : 0.04 + Math.sin(p * Math.PI * 2) * 0.03

  const rotZ = p < 0.15
    ? lerp(0.12, 0.01, ease(norm(p, 0.00, 0.15)))
    : 0.01 + Math.cos(p * Math.PI * 2) * 0.02

  return { x, y, rotX, rotY, rotZ }
}

// Middle of the empty margin beside the 900px text column, in world units.
// Returns 0 when the margin is too narrow to hold the book.
const COLUMN_WIDTH = 900
const MIN_MARGIN = 200

function getSideX(size, viewport) {
  const margin = (size.width - COLUMN_WIDTH) / 2
  if (margin < MIN_MARGIN) return 0
  return ((COLUMN_WIDTH + margin) / 2) * (viewport.width / size.width)
}

// ─── Shinigami Realm Embers ───────────────────────────────────────────────────

const EMBER_COUNT = 40

const emberPositions = new Float32Array(EMBER_COUNT * 3)
const emberSpeeds = new Float32Array(EMBER_COUNT * 2) // units per second (x, y)
for (let i = 0; i < EMBER_COUNT; i++) {
  emberPositions[i * 3 + 0] = (Math.random() - 0.5) * 7
  emberPositions[i * 3 + 1] = (Math.random() - 0.5) * 5
  emberPositions[i * 3 + 2] = (Math.random() - 0.5) * 5
  emberSpeeds[i * 2 + 0] = (Math.random() - 0.5) * 0.24
  emberSpeeds[i * 2 + 1] = 0.18 + Math.random() * 0.3
}

function Embers() {
  const attributeRef = useRef()

  useFrame((_, delta) => {
    const attribute = attributeRef.current
    if (!attribute) return
    const dt = Math.min(delta, 0.1)
    const pos = attribute.array
    for (let i = 0; i < EMBER_COUNT; i++) {
      pos[i * 3 + 0] += emberSpeeds[i * 2 + 0] * dt
      pos[i * 3 + 1] += emberSpeeds[i * 2 + 1] * dt
      if (pos[i * 3 + 1] > 3.0) {
        pos[i * 3 + 1] = -3.0
        pos[i * 3 + 0] = (Math.random() - 0.5) * 7
      }
    }
    attribute.needsUpdate = true
  })

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute ref={attributeRef} attach="attributes-position" args={[emberPositions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.04}
        color="#a81515"
        transparent
        opacity={0.55}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  )
}

// ─── Book model ───────────────────────────────────────────────────────────────

function BookModel({ getProgress }) {
  const groupRef = useRef()
  const { scene } = useGLTF(MODEL_URL, false, false)

  // Normalise the model: longest side 1.5 units, centred on its own origin so
  // it turns around its middle.
  const { scale, offset } = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    return { scale: 1.5 / Math.max(size.x, size.y, size.z), offset: center.negate() }
  }, [scene])

  useFrame((state, delta) => {
    const g = groupRef.current
    if (!g) return

    const t = getTargets(getProgress(), getSideX(state.size, state.viewport))
    const time = state.clock.elapsedTime
    // Frame-rate independent smoothing: same feel at 60, 120 or 144 Hz
    const k = 1 - Math.exp(-7.5 * delta)

    // Targets include a subtle ambient "breathing"
    g.position.x = lerp(g.position.x, t.x, k)
    g.position.y = lerp(g.position.y, t.y + Math.sin(time * 1.6) * 0.03, k)
    g.rotation.x = lerp(g.rotation.x, t.rotX + Math.cos(time * 1.4) * 0.015, k)
    g.rotation.y = lerp(g.rotation.y, t.rotY, k)
    g.rotation.z = lerp(g.rotation.z, t.rotZ + Math.sin(time * 1.2) * 0.015, k)
  })

  return (
    <group ref={groupRef} position={[0, 4, 0]}>
      <group rotation-x={Math.PI / 2} scale={scale}>
        <group position={offset}>
          <primitive object={scene} />
        </group>
      </group>
    </group>
  )
}

// ─── Lights ───────────────────────────────────────────────────────────────────

function Lights() {
  return (
    <>
      <ambientLight intensity={0.5} color="#c8b89a" />
      {/* Front key light */}
      <directionalLight position={[2, 6, 5]} intensity={2.4} color="#f5e6cc" />
      {/* Back fill */}
      <directionalLight position={[-2, 5, -5]} intensity={1.6} color="#d8cdb0" />
      {/* Dramatic crimson rim */}
      <directionalLight position={[-5, 2, 0]} intensity={1.2} color="#9e0000" />
      {/* Warm candle glow */}
      <pointLight position={[3, 3, 3]} intensity={1.1} color="#d4a359" distance={15} decay={2} />
      {/* Sinister crimson point */}
      <pointLight position={[-3, -2, -2]} intensity={0.7} color="#700000" distance={12} decay={2} />
    </>
  )
}

// ─── Warm-up ──────────────────────────────────────────────────────────────────

const pause = () => new Promise((resolve) => setTimeout(resolve, 50))

/**
 * Compiles shaders off the main thread and uploads textures one at a time, so
 * preparing the scene doesn't freeze the hero while it is being scrolled.
 */
function WarmUp({ onReady }) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)

  useEffect(() => {
    let cancelled = false

    const run = async () => {
      await gl.compileAsync(scene, camera)

      const textures = new Set()
      scene.traverse(({ material }) => {
        if (!material) return
        for (const value of Object.values(material)) {
          if (value?.isTexture) textures.add(value)
        }
      })
      for (const texture of textures) {
        await pause()
        if (cancelled) return
        gl.initTexture(texture)
      }
    }

    // Rendering still works without the warm-up, so start it either way.
    run()
      .catch(() => {})
      .then(() => {
        if (!cancelled) onReady()
      })

    return () => {
      cancelled = true
    }
  }, [gl, scene, camera, onReady])

  return null
}

// ─── Canvas ───────────────────────────────────────────────────────────────────

export default function BookCanvas({ getProgress, active }) {
  const [ready, setReady] = useState(false)
  const handleReady = useCallback(() => setReady(true), [])

  return (
    <Canvas
      style={{ position: 'absolute', inset: 0 }}
      camera={{ position: [0, 0, 5], fov: 45 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true, stencil: false, powerPreference: 'high-performance' }}
      frameloop={active && ready ? 'always' : 'never'}
    >
      <Lights />
      <Embers />
      <Suspense fallback={null}>
        <BookModel getProgress={getProgress} />
        <WarmUp onReady={handleReady} />
      </Suspense>
    </Canvas>
  )
}

useGLTF.preload(MODEL_URL, false, false)
