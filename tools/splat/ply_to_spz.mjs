import { randomUUID } from 'node:crypto'
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { withSparkBrowser } from './spark_browser.mjs'

const [input, output, ...extra] = process.argv.slice(2)
if (!input || !output || extra.length) {
  console.error('Usage: node tools/splat/ply_to_spz.mjs <in.ply> <out.spz>')
  process.exitCode = 1
} else {
  try {
    const inputPath = resolve(input)
    const outputPath = resolve(output)
    if (inputPath.toLowerCase() === outputPath.toLowerCase()) {
      throw new Error('Input and output must be different files')
    }
    if (!(await stat(inputPath)).isFile()) throw new Error(`Expected a file at ${inputPath}`)

    const base64 = await withSparkBrowser(inputPath, 'ply', 320, (page, url) =>
      page.evaluate(async assetUrl => {
        const { transcodeSpz } = await import('@sparkjsdev/spark')
        const response = await fetch(assetUrl)
        if (!response.ok) throw new Error(`PLY fetch failed with HTTP ${response.status}`)
        const fileBytes = new Uint8Array(await response.arrayBuffer())
        const result = await transcodeSpz({ inputs: [{ fileBytes, fileType: 'ply' }], maxSh: 0 })
        return result.fileBytes.toBase64()
      }, url),
    )

    const bytes = Buffer.from(base64, 'base64')
    if (!bytes.length) throw new Error('Spark returned an empty SPZ')
    await mkdir(dirname(outputPath), { recursive: true })
    // Publish atomically so the dev server never serves a partial SPZ.
    const temporary = `${outputPath}.${randomUUID()}.tmp`
    try {
      await writeFile(temporary, bytes, { flag: 'wx' })
      await rename(temporary, outputPath)
    } finally {
      await rm(temporary, { force: true })
    }
    console.log(`Wrote ${bytes.length} bytes to ${outputPath}`)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
