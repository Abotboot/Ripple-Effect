import { mkdir, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { withSparkBrowser } from './spark_browser.mjs'

const [input, output = '.qa/asset', ...extra] = process.argv.slice(2)
const size = 1200
const views = [
  { name: 'front', direction: [0, 0, 1] },
  { name: 'three-quarter', direction: [-0.55, 0.3, 1] },
  { name: 'side', direction: [-1, 0, 0] },
  { name: 'top-down', direction: [0, 1, 0.27], closeup: true },
]

if (!input || extra.length) {
  console.error('Usage: node tools/splat/preview.mjs <in.spz> [out-dir]')
  process.exitCode = 1
} else {
  try {
    const inputPath = resolve(input)
    if (!(await stat(inputPath)).isFile()) throw new Error(`Expected a file at ${inputPath}`)
    await mkdir(output, { recursive: true })
    await withSparkBrowser(inputPath, 'spz', size, async (page, url) => {
      const info = await page.evaluate(async ({ url, size }) => {
        const THREE = await import('three')
        const { SparkRenderer, SplatMesh } = await import('@sparkjsdev/spark')
        const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false })
        renderer.setSize(size, size)
        document.body.appendChild(renderer.domElement)
        const gl = renderer.getContext()
        const debug = gl.getExtension('WEBGL_debug_renderer_info')
        const gpu = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
        const scene = new THREE.Scene()
        scene.background = new THREE.Color('#04090a')
        const spark = new SparkRenderer({
          renderer,
          autoUpdate: false,
          enableLod: false,
          sortRadial: false,
        })
        const mesh = new SplatMesh({ url, lod: false })
        scene.add(spark, mesh)
        await mesh.initialized
        if (!mesh.numSplats) throw new Error('SPZ contains no splats')

        const bounds = mesh.getBoundingBox()
        const center = bounds.getCenter(new THREE.Vector3())
        const extent = bounds.getSize(new THREE.Vector3())
        const scale = extent.length()
        if (!Number.isFinite(scale) || scale <= 0) throw new Error('SPZ has invalid bounds')

        const rim = new THREE.Box3()
        mesh.forEachSplat((index, position) => {
          if (position.x > center.x && position.y >= bounds.max.y - 0.03 * extent.y) {
            rim.expandByPoint(position)
          }
        })
        const neck = rim.isEmpty() ? center : rim.getCenter(new THREE.Vector3())
        const rimSize = rim.getSize(new THREE.Vector3())
        const corners = [bounds.min.x, bounds.max.x].flatMap(x =>
          [bounds.min.y, bounds.max.y].flatMap(y =>
            [bounds.min.z, bounds.max.z].map(z => new THREE.Vector3(x, y, z)),
          ),
        )

        window.renderSplatView = async ({ direction, closeup }) => {
          const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, scale * 0.01, scale * 6)
          const target = closeup ? neck : center
          if (closeup) camera.up.set(0, 0, -1)
          camera.position.copy(target).addScaledVector(new THREE.Vector3(...direction).normalize(), scale * 3)
          camera.lookAt(target)
          camera.updateMatrixWorld()

          const projected = new THREE.Box3().setFromPoints(
            corners.map(point => point.clone().applyMatrix4(camera.matrixWorldInverse)),
          ).getSize(new THREE.Vector3())
          const frameWidth = closeup
            ? Math.max(extent.y * 0.43, rimSize.x * 1.8, rimSize.z * 1.8)
            : Math.max(projected.x, projected.y) * 1.12
          camera.left = camera.bottom = -frameWidth / 2
          camera.right = camera.top = frameWidth / 2
          camera.updateProjectionMatrix()
          renderer.render(scene, camera)
          await spark.update({ scene, camera })
          renderer.render(scene, camera)
        }
        return { numSplats: mesh.numSplats, gpu }
      }, { url, size })
      console.log(`numSplats=${info.numSplats} | ${info.gpu}`)
      for (const view of views) {
        await page.evaluate(view => window.renderSplatView(view), view)
        const path = join(output, `${view.name}.png`)
        await page.screenshot({ path })
        console.log(`Wrote ${path}`)
      }
    })
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
