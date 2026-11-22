# Jug splat asset

Install Playwright and Chromium locally from the repository root.

```powershell
npm i -D playwright
npx playwright install chromium
```

Run these two commands in PowerShell from the repository root. They use Blender 5.2.2, Node, and the site's installed Three.js and Spark packages.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' -b --factory-startup --python-exit-code 1 --python tools/splat/mesh_to_splats.py -- tools/splat/source/jug/plastic_bottle_gallon_2k.gltf .qa/asset/jug.ply 200000
node tools/splat/ply_to_spz.mjs .qa/asset/jug.ply public/splats/jug.spz
```

The bake extends the scan's shallow neck interior to capture its shadow. A cool sky and an area light illuminate the texture. Scratches and threads receive denser sampling. Each disc uses 0.72 times its local spacing for in-surface sigma, 0.135 of that for thickness, and 0.97 opacity before compression. The handle is on −X and the broad, stained face points toward +Z.

Run `node tools/splat/preview.mjs public/splats/jug.spz` to render four 1200 × 1200 views in `.qa/asset/`. Set `CHROME_EXE` to override the default Chromium executable. If Blender's system temp directory is unavailable, create `.qa/asset/tmp` and set `$env:TEMP` and `$env:TMP` to its absolute path before running the bake.
