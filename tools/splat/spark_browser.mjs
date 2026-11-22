import { once } from 'node:events'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const imports = {
  three: '/three.module.js',
  'three/addons/postprocessing/Pass.js': '/Pass.js',
  '@sparkjsdev/spark': '/spark.module.js',
}

export async function withSparkBrowser(inputPath, extension, size, run) {
  let playwright
  try {
    playwright = require('playwright')
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error
    throw new Error('Playwright is missing. Run npm i -D playwright, then npx playwright install chromium.')
  }
  const threeBuild = dirname(require.resolve('three'))
  const sparkDist = dirname(require.resolve('@sparkjsdev/spark'))
  const assetUrl = `/input.${extension}`
  const routes = new Map([
    [assetUrl, [inputPath, 'application/octet-stream']],
    ['/three.module.js', [resolve(threeBuild, 'three.module.js'), 'text/javascript']],
    ['/three.core.js', [resolve(threeBuild, 'three.core.js'), 'text/javascript']],
    ['/Pass.js', [resolve(threeBuild, '../examples/jsm/postprocessing/Pass.js'), 'text/javascript']],
    ['/spark.module.js', [resolve(sparkDist, 'spark.module.js'), 'text/javascript']],
  ])
  const html = `<!doctype html><meta charset="utf-8"><title>Spark asset check</title>
    <style>body{margin:0;background:#04090a}canvas{display:block}</style>
    <script type="importmap">${JSON.stringify({ imports })}</script>`
  const server = createServer(async (req, res) => {
    if (req.method !== 'GET') {
      res.writeHead(405).end()
    } else if (req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html)
    } else if (routes.has(req.url)) {
      const [path, mime] = routes.get(req.url)
      try {
        const file = await stat(path)
        if (!file.isFile()) throw new Error('Expected a file')
        res.writeHead(200, { 'Content-Type': mime, 'Content-Length': file.size })
        const stream = createReadStream(path)
        stream.on('error', () => res.destroy())
        res.on('close', () => stream.destroy())
        stream.pipe(res)
      } catch {
        res.writeHead(404).end()
      }
    } else {
      res.writeHead(404).end()
    }
  })

  let browser
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = `http://127.0.0.1:${server.address().port}`
    browser = await playwright.chromium.launch({
      executablePath: process.env.CHROME_EXE ?? playwright.chromium.executablePath(),
      headless: true,
      args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'],
    })
    const page = await browser.newPage({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      return url.origin === origin ? route.continue() : route.abort()
    })
    await page.goto(origin)
    return await run(page, assetUrl)
  } finally {
    try {
      await browser?.close()
    } finally {
      if (server.listening) {
        await new Promise(resolve => {
          server.close(resolve)
          server.closeAllConnections()
        })
      }
    }
  }
}
