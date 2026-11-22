import * as THREE from 'three'
import { SparkRenderer } from '@sparkjsdev/spark'
import { createAtmosphere } from './atmosphere'
import { createJug, createParticles } from './particles'
import { createWater } from './water'

const turn = 2 * Math.PI
const radians = THREE.MathUtils.degToRad

// Camera keys pair eye and target positions in water coordinates.
const cameraKeys = new Float32Array([
  -0.35,  0.42, 3.60,   0.35,  0.05,  0,
  -0.14,  0.38, 2.85,   0.40,  0.04,  0,
   0.10,  0.30, 2.10,   0.45,  0.00,  0,
   0.18,  0.00, 1.88,   0.45, -0.16,  0,
   0.25, -0.55, 1.70,   0.45, -0.45,  0,
   0.00, -0.85, 2.30,   0.30, -0.70,  0,
  -0.30, -0.70, 2.00,   0.30, -0.60,  0,
  -0.18,  0.00, 2.12,   0.22, -0.20, -0.32,
   0.00,  2.60, 3.40,   0.00,  0.00, -1.20,
])

function cameraTrack(pinnedScreens: number) {
  const lead = 1 / pinnedScreens
  const curve = new THREE.CubicInterpolant([-lead, 0, .20, .27, .40, .60, .80, .85, 1], cameraKeys, 6)
  Object.assign(curve, { settings: { endingStart: THREE.ZeroSlopeEnding, endingEnd: THREE.ZeroSlopeEnding } })
  return (hero: number, story: number) => curve.evaluate(story + (hero - 1) * lead) as Float32Array
}

export function createScene(canvas: HTMLCanvasElement, mobile: boolean, warn: (error: unknown) => void) {
  const options = { antialias: false, alpha: false, powerPreference: 'high-performance' } as const
  const context = canvas.getContext('webgl2', options)
  if (!context || !('texStorage3D' in context) || context.isContextLost()) throw new Error('WebGL2 is unavailable')

  const resources: Array<{ dispose(): void }> = []
  function own<T extends { dispose(): void }>(resource: T) {
    resources.push(resource)
    return resource
  }
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    for (const resource of resources.reverse()) {
      try { resource.dispose() } catch (error) { warn(error) }
    }
    resources.length = 0
  }

  try {
    const renderer = own(new THREE.WebGLRenderer({ canvas, context, ...options }))
    renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      throw new Error([gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].filter(Boolean).join('\n') || 'Opening shader failed to link')
    }
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 80)
    const desktopTrack = cameraTrack(4.6)
    const compactTrack = cameraTrack(3.6)
    let compact = mobile
    const jugX = mobile ? 0.12 : 0.45
    const sky = own(createAtmosphere(camera))
    const spark = own(new SparkRenderer({
      renderer, enableLod: false, enableDriveLod: false,
      maxStdDev: Math.sqrt(6), maxPixelRadius: 100,
    }))
    let updateError: Error | undefined
    // Spark 2.4 routes background update rejections through this method.
    spark['dropErrorIfDisposed'] = error => {
      if (!disposed) updateError = new Error('Spark background update failed', { cause: error })
    }
    const workerFailed = (event: Event) => {
      event.preventDefault()
      updateError = new Error('Spark sorter worker failed', { cause: event })
    }
    const water = createWater(mobile)
    own(water.mesh)
    const particles = createParticles(mobile)
    own(particles.mesh)
    scene.add(sky.mesh, spark, water.mesh, particles.mesh)

    const jug = createJug(mobile)
    let hasJug = false
    const jugReady = jug.mesh.initialized.then(() => {
      if (disposed) { jug.mesh.dispose(); return }
      own(jug.mesh)
      hasJug = true
      scene.add(jug.mesh)
    }, error => {
      jug.mesh.dispose()
      if (!disposed) warn(new Error('Could not load jug.spz', { cause: error }))
    })
    const ready = Promise.all([water.mesh.initialized, particles.mesh.initialized, jugReady])
    let sorted = false
    const focus = new THREE.Vector3()
    const jugPosition = new THREE.Vector3()
    const ray = new THREE.Raycaster()
    const screenPoint = new THREE.Vector2()
    const hit = new THREE.Vector3()
    const surface = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

    return {
      ready,
      dispose,
      count: () => water.mesh.numSplats + particles.mesh.numSplats + (hasJug ? jug.mesh.numSplats : 0),
      thin: () => particles.thin(),
      resize(width: number, height: number, ratio: number) {
        compact = width <= 900
        camera.fov = compact ? 44 : 32
        camera.setViewOffset(width, height, width * (compact ? -0.015 : -0.19), height * (compact ? 0.05 : -0.035), width, height)
        renderer.setPixelRatio(ratio)
        renderer.setSize(width, height, false)
        renderer.getDrawingBufferSize(spark.renderSize)
      },
      ripple(x: number, y: number, time: number, strength: number) {
        if (camera.position.y < 0.07) return
        ray.setFromCamera(screenPoint.set(x, y), camera)
        if (ray.ray.intersectPlane(surface, hit) && hit.distanceTo(camera.position) < 9) {
          water.ripple(hit.x, hit.z, time, strength)
        }
      },
      async draw(time: number, hero: number, story: number, mouseX: number, mouseY: number, canPresent: () => boolean) {
        const key = compact ? compactTrack(hero, story) : desktopTrack(hero, story)
        camera.position.fromArray(key)
        focus.fromArray(key, 3)
        if (compact) {
          camera.position.x *= 0.4
          focus.x *= 0.32
          focus.y -= 0.20 * (1 - THREE.MathUtils.smootherstep(story, 0.20, 0.40))
        }
        focus.x += (jugX - (compact ? 0.12 : 0.45)) * (1 - THREE.MathUtils.smootherstep(story, 0.60, 0.85))
        const phase = time * turn / 18
        const yaw = radians(1.2 * Math.sin(phase) + 1.5 * mouseX)
        camera.position.sub(focus).applyAxisAngle(camera.up, yaw).add(focus)
        camera.lookAt(focus)
        camera.rotateX(radians(0.6 * Math.cos(phase) + 0.8 * mouseY))
        camera.updateMatrixWorld()
        const swell = Math.sin(time * turn / 5.2)
        const chop = Math.sin(time * turn / 7.9)
        jugPosition.set(jugX, 0.085 + 0.010 * swell + 0.004 * chop, 0)
        if (hasJug) {
          jug.mesh.position.copy(jugPosition)
          jug.mesh.rotation.set(radians(7 + chop), 0.48 + radians(7) * Math.sin(time * turn / 16), radians(-14 + 1.5 * swell))
          jug.mesh.visible = story < 0.34
          if (jug.mesh.visible) jug.update(time, story, camera.position)
        }
        particles.mesh.visible = story > 0.19 && story < 0.995
        if (particles.mesh.visible) particles.update(time, story, camera.position)
        water.update(time, story, camera.position, jugPosition, hasJug)
        sky.update(time, story)
        scene.updateMatrixWorld()
        if (!sorted) {
          await spark.update({ scene, camera })
          sorted = true
          const worker = spark.sortWorker?.worker
          worker?.addEventListener('error', workerFailed)
          worker?.addEventListener('messageerror', workerFailed)
        }
        if (disposed || !canPresent()) return false
        const error = updateError ?? water.mesh.generatorError ?? particles.mesh.generatorError
          ?? (hasJug ? jug.mesh.generatorError : undefined)
        if (error !== undefined) throw error
        if (spark.activeSplats === 0) return false
        renderer.render(scene, camera)
        return true
      },
    }
  } catch (error) {
    dispose()
    throw error
  }
}
