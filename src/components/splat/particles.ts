import { PackedSplats, SplatMesh, dyno, utils, type GsplatModifier } from '@sparkjsdev/spark'
import { Color, Euler, MathUtils, Quaternion, Vector3, Vector4, type Object3D } from 'three'

// The source index supplies a stable random stream through sorting and reverse scrolling.
const hashSplat = `
  float rippleSplatHash(uint seed) {
    seed ^= seed >> 16u;
    seed *= 0x7feb352du;
    seed ^= seed >> 15u;
    seed *= 0x846ca68bu;
    seed ^= seed >> 16u;
    return float(seed >> 8u) * (1.0 / 16777216.0);
  }
`

const fragmentStride = 64
const seedVolume = new WeakMap<Object3D, (source: PackedSplats) => void>()

const suspendedMatter = `
  // Cross-axis waves give the suspended material a divergence-free current.
  vec3 rippleCurrent(vec3 p, float phase) {
    return 0.68 * sin(p.yzx * vec3(2.1, 1.7, 2.4) + vec3(0.8, 2.3, 1.1) + phase)
         + 0.32 * cos(p.zxy * vec3(4.1, 3.7, 4.5) + vec3(2.4, 0.3, 1.6) - phase * 1.4);
  }

  vec4 rippleTurn(vec3 axis, float angle) {
    return vec4(axis * sin(0.5 * angle), cos(0.5 * angle));
  }

  vec3 ripplePlume(vec3 source, vec3 grain, float anchor, float story) {
    float spread = smoothstep(0.29, 0.56, story);
    float along = 2.6 * source.x + 0.42 * source.y + (grain.x - 0.5) * (0.84 + spread);
    float width = 0.18 + 0.11 * cos(along * 4.4) + 0.92 * spread;
    return vec3(anchor + 0.12 + along * (1.0 + 0.50 * spread),
                -0.43 + source.y * 0.22 - 0.12 * along + 0.17 * sin(along * 2.8 - 0.35)
                      + (grain.y - 0.5) * width,
                0.16 + 1.6 * source.z + 0.39 * sin(along * 2.3) + (grain.z - 0.5) * (0.94 + 1.5 * spread));
  }

  vec3 rippleGrain(uint id) {
    uint seed = id * 3u + 417u;
    return vec3(rippleSplatHash(seed), rippleSplatHash(seed + 1u), rippleSplatHash(seed + 2u));
  }

  void rippleMatter(inout Gsplat s, vec3 origin, uint id, vec3 grain, vec3 eye, float story, float time,
                    float portrait, float plume, vec4 scanPlane, float scanLight) {
    uint species = id % 10u;
    float lift = species < 3u ? 0.004 : (species < 8u ? -0.003 : 0.0);
    vec3 center = origin + 0.13 * rippleCurrent(origin, time * 0.22);
    center.y += time * lift;
    vec3 box = vec3(6.0, 2.15, 5.0);
    vec3 wrapped = mod(center - vec3(-3.0, -2.2, -3.5), box);
    s.center = wrapped + vec3(-3.0, -2.2, -3.5);
    s.center.y -= 0.24 * smoothstep(0.80, 0.87, story);
    vec3 margin = min(wrapped, box - wrapped);
    float boundary = smoothstep(0.0, 0.12, min(margin.x, min(margin.y, margin.z)));

    vec3 view = eye - s.center;
    float distanceToEye = length(view);
    float nearBlur = 1.0 - smoothstep(0.25, 0.65, distanceToEye);
    float transmission = 1.0 - smoothstep(1.1, 3.85, distanceToEye);
    vec3 size = species < 3u ? vec3(0.028, 0.0016, 0.0016)
              : species < 8u ? vec3(0.007, 0.0033 + 0.0028 * grain.z, 0.0012) : vec3(0.004);
    float footprint = species < 3u ? 0.20 : (species < 8u ? 0.62 : 0.42);
    s.scales = size * (0.52 + 0.85 * grain.x) * footprint;
    s.scales = mix(s.scales, 3.0 * mix(s.scales, vec3(max(s.scales.y, 0.0035)), 0.82), nearBlur);
    vec3 axis = normalize(grain - vec3(0.51, 0.48, 0.53));
    s.quaternion = quatQuat(rippleTurn(axis, time * (species < 3u ? 0.065 : 0.12) + 2.5 * grain.z), s.quaternion);

    float gap = smoothstep(0.385, 0.46, story);
    float recovery = smoothstep(0.565, 0.60, story);
    float handoff = recovery * (1.0 - scanLight);
    const float falloff = 0.5 / (0.11 * 0.11);
    float found = 0.0;
    float sheet = 0.0;
    if (handoff > 0.0) {
      float scan = (story - 0.60) * 5.0;
      float plane = mix(mix(-0.06, -0.15, portrait), mix(0.86, 0.34, portrait), scan)
                  - 2.5 * (1.0 - recovery) + 2.5 * smoothstep(0.80, 0.84, story);
      float side = s.center.x - plane;
      found = handoff * (1.0 - smoothstep(-0.16, 0.13, side));
      sheet = handoff * exp(-side * side * falloff);
    }
    if (scanLight > 0.0) {
      float behind = dot(view, scanPlane.xyz) + scanPlane.w;
      found += scanLight * smoothstep(0.0, 0.30, behind);
      sheet += scanLight * exp(-behind * behind * falloff);
    }
    float beam = sheet * scanLight;
    s.scales *= 1.0 + 0.30 * beam;
    float revealedDepth = max(sheet, 0.66 * found) * scanLight;
    transmission = mix(transmission, 1.0 - smoothstep(3.5, 6.0, distanceToEye), revealedDepth);
    vec3 water = vec3(0.024, 0.067, 0.075);
    vec3 source = s.rgba.rgb;
    vec3 normal = quatVec(s.quaternion, vec3(0.0, 0.0, 1.0));
    float catchLight = pow(abs(dot(normal, vec3(-0.42, 0.71, 0.56))), 8.0);
    float light = (0.29 + 0.55 * catchLight) * (0.64 + 0.36 * grain.y);
    light *= 0.84 + 1.10 * plume * (1.0 - smoothstep(0.38, 0.46, story));
    light *= 1.0 - 0.24 * smoothstep(0.4, 1.9, -s.center.y);
    vec3 albedo = mix(source, vec3(dot(source, vec3(0.213, 0.715, 0.072))), 0.38 * gap);
    vec3 lit = water + albedo * vec3(0.77, 0.92, 0.91) * light * mix(1.0, mix(0.16, 0.12, scanLight), gap);
    float rim = gap * (1.0 - smoothstep(0.82, 1.2, distanceToEye));
    float grazing = 1.0 - abs(dot(normal, view / max(distanceToEye, 0.001)));
    lit += rim * (0.35 + 0.65 * grazing) * vec3(0.11, 0.21, 0.20);
    vec3 mint = vec3(0.624, 0.961, 0.839);
    vec3 pale = vec3(0.784, 1.0, 0.933);
    vec3 markedTint = mix(source * mix(vec3(0.74, 0.89, 0.87), vec3(0.44, 0.93, 0.78), scanLight), mint, 0.50);
    vec3 marked = markedTint * (0.55 * mix(0.72 + 0.28 * catchLight, 1.0, scanLight));
    lit = mix(lit, marked, found);
    vec3 flare = mix(pale * min(0.98, 2.2 * (0.40 + 0.15 * catchLight)),
                     1.25 * mix(markedTint, pale, 0.35 + 0.50 * sheet), scanLight);
    lit = mix(lit, flare, sheet);
    s.rgba.rgb = mix(water, lit, mix(transmission, 1.0, beam));
    float visibility = mix(1.0, 0.36 + 0.42 * rim, gap * (1.0 - max(sheet, found)));
    s.rgba.a = (0.55 + 0.30 * grain.y) * visibility * boundary * transmission * mix(1.0, 0.25, nearBlur)
             * smoothstep(0.08, 0.24, distanceToEye) * (1.0 - smoothstep(0.802, 0.858, story));
  }
`

const jugSurface = `
  uint rippleCell(vec3 cell) {
    uvec3 c = uvec3(ivec3(cell));
    return c.x * 73856093u ^ c.y * 19349669u ^ c.z * 83492791u;
  }

  void rippleImmersion(inout Gsplat s, float eyeY) {
    if (s.center.y >= 0.0 || eyeY <= 0.0) return;
    float haze = (1.0 - exp(9.2 * min(s.center.y, 0.0))) * smoothstep(0.0, 0.16, eyeY);
    s.rgba.rgb = mix(s.rgba.rgb, vec3(0.022, 0.063, 0.066), haze);
    s.rgba.a *= 1.0 - 0.79 * haze;
  }

  void ripplePeel(inout Gsplat s, vec3 local, vec4 pose, vec3 eye, float story, float time, float portrait) {
    mat2 cut = mat2(0.940, 0.342, -0.342, 0.940);
    vec3 grid = vec3(cut * local.xy, local.z);
    vec3 warp = 0.014 * sin(grid.yzx * 21.0 + grid.zxy * 13.0 + 1.7)
              + 0.008 * sin(grid.zxy * 47.0 - grid.yzx * 31.0);
    vec3 cell = floor((grid + warp) / 0.06);
    vec3 pivot = (cell + 0.5) * 0.06 - warp;
    pivot.xy = transpose(cut) * pivot.xy;
    uint sheetId = rippleCell(cell);
    float sheetGrain = rippleSplatHash(sheetId);
    float topDown = clamp(0.50 - pivot.y, 0.0, 1.0);
    float handle = (1.0 - smoothstep(-0.18, -0.02, pivot.x)) * smoothstep(0.04, 0.25, pivot.y);
    float body = 1.0 - smoothstep(-0.04, 0.30, pivot.y);
    float front = clamp(topDown + 0.17 * sin(9.5 * pivot.x - 5.0 * pivot.z + 3.0 * pivot.y) + 0.14 * body, 0.0, 1.0);
    float release = max(0.04, 0.04 + 0.22 * (0.61 * topDown + 0.24 * front + 0.15 * sheetGrain)
                              + 0.046 * body - 0.018 * handle);
    release = min(release, 0.265);
    if (story <= release) { rippleImmersion(s, eye.y); return; }
    float travel = smoothstep(release, min(release + 0.15, 0.305), story);
    float split = smoothstep(0.30, 0.83, travel);
    bool retained = uint(s.index) % ${fragmentStride}u == 0u;
    if (!retained && travel >= 1.0) { s.rgba.a = 0.0; return; }

    vec3 chip = floor((grid + warp) / 0.019);
    vec3 chipPivot = (chip + 0.5) * 0.019 - warp;
    chipPivot.xy = transpose(cut) * chipPivot.xy;
    vec3 fleck = rippleGrain(rippleCell(chip));
    vec3 axis = normalize(vec3(0.35 - sheetGrain, 0.52, rippleSplatHash(sheetId + 7u) - 0.58));
    vec4 fold = rippleTurn(axis, (0.80 + 1.35 * sheetGrain) * travel);
    vec4 spin = rippleTurn(normalize(fleck - vec3(0.49, 0.52, 0.47)), 2.50 * split * (0.55 + 0.45 * fleck.y));
    float chipScale = mix(1.0, 0.16, smoothstep(0.36, 0.94, travel));
    vec3 chipOffset = (local - chipPivot) * chipScale;
    vec3 folded = quatVec(fold, chipPivot - pivot + quatVec(spin, chipOffset));
    vec3 normal = normalize(vec3(pivot.x * 1.8 + 0.03, 0.28 + pivot.y, pivot.z * 1.7 + 0.04));
    vec3 current = rippleCurrent(pivot * 1.8, travel * 1.9);
    vec3 drift = 1.4 * travel * travel * (0.34 * current + vec3(0.25, -0.34, 0.07));
    drift += travel * (0.16 + 0.11 * sheetGrain) * quatVec(pose, normal);
    drift += split * travel * (fleck - 0.5) * vec3(0.44, 0.33, 0.40);
    s.center += quatVec(pose, folded - (local - pivot)) + drift;
    vec4 localRotation = quatQuat(vec4(-pose.xyz, pose.w), s.quaternion);
    s.quaternion = quatQuat(pose, quatQuat(fold, quatQuat(spin, localRotation)));
    s.scales *= chipScale;
    vec3 diffuse = s.rgba.rgb;
    rippleImmersion(s, eye.y);
    float submerged = smoothstep(0.0, 0.26, -s.center.y) * (1.0 - smoothstep(0.0, 0.16, eye.y));
    s.rgba.rgb = mix(s.rgba.rgb, vec3(0.024, 0.067, 0.075) + diffuse * vec3(0.39, 0.49, 0.47), submerged * split);
    if (!retained) {
      s.rgba.a *= 1.0 - smoothstep(0.53, 1.0, travel);
      return;
    }

    uint id = uint(s.index) / ${fragmentStride}u;
    vec3 grain = rippleGrain(id);
    vec3 destination = ripplePlume(local, grain, mix(0.45, 0.12, portrait), story);
    Gsplat particle = s;
    particle.rgba.rgb = diffuse;
    particle.quaternion = localRotation;
    rippleMatter(particle, destination, id, grain, eye, story, time, portrait, 1.0, vec4(0.0), 0.0);
    float driftToCloud = smoothstep(0.40, 1.0, travel);
    s.center = mix(s.center, particle.center, driftToCloud);
    s.scales = mix(s.scales, particle.scales, driftToCloud);
    if (dot(s.quaternion, particle.quaternion) < 0.0) particle.quaternion *= -1.0;
    s.quaternion = normalize(mix(s.quaternion, particle.quaternion, driftToCloud));
    s.rgba = mix(s.rgba, particle.rgba, driftToCloud);
    float transfer = smoothstep(0.305, 0.335, story);
    s.rgba.a *= (1.0 - transfer) / (1.0 - s.rgba.a * transfer);
  }
`

export function createJug(mobile: boolean) {
  const timeUniform = dyno.dynoFloat(0, 'jugTime')
  const story = dyno.dynoFloat(0, 'jugStory')
  const cameraUniform = dyno.dynoVec3(new Vector3(), 'jugEye')
  const position = dyno.dynoVec3(new Vector3(), 'jugPosition')
  const rotation = dyno.dynoVec4(new Quaternion(), 'jugRotation')
  const coverage = dyno.dynoFloat(1, 'surfaceCoverage')
  const worldModifier: GsplatModifier = dyno.dynoBlock(
    { gsplat: dyno.Gsplat }, { gsplat: dyno.Gsplat },
    ({ gsplat }) => dyno.dyno({
      inTypes: { gsplat: dyno.Gsplat, time: 'float', story: 'float', eye: 'vec3', pivot: 'vec3', pose: 'vec4', coverage: 'float' },
      outTypes: { gsplat: dyno.Gsplat },
      inputs: { gsplat, time: timeUniform, story, eye: cameraUniform, pivot: position, pose: rotation, coverage },
      globals: () => [hashSplat, suspendedMatter, jugSurface],
      statements: ({ inputs, outputs }) => [`
        ${outputs.gsplat} = ${inputs.gsplat};
        ${outputs.gsplat}.scales.xy *= ${inputs.coverage};
        if (${inputs.story} <= 0.04) {
          rippleImmersion(${outputs.gsplat}, ${inputs.eye}.y);
        } else {
          vec4 inversePose = vec4(-${inputs.pose}.xyz, ${inputs.pose}.w);
          vec3 local = quatVec(inversePose, ${inputs.gsplat}.center - ${inputs.pivot});
          ripplePeel(${outputs.gsplat}, local, ${inputs.pose}, ${inputs.eye}, ${inputs.story}, ${inputs.time}, ${mobile ? '1.0' : '0.0'});
        }
      `],
    }).outputs,
  )

  const mesh = new SplatMesh({
    url: '/splats/jug.spz',
    worldModifier,
    enableLod: false,
    editable: false,
    raycastable: false,
    constructSplats: splats => {
      const source = splats.packedArray
      if (!source || splats.numSplats === 0) throw new Error('The jug has no packed splats')

      // Sample the full asset because the SPZ can be spatially sorted.
      const count = Math.min(splats.numSplats, mobile ? 115_000 : 285_000)
      if (count < splats.numSplats) {
        coverage.value = Math.sqrt(splats.numSplats / count)
        const capacity = utils.computeMaxSplats(count)
        const packed = new Uint32Array(capacity * 4)
        for (let index = 0; index < count; index++) {
          const sourceIndex = Math.floor((index + 0.5) * splats.numSplats / count) * 4
          for (let word = 0; word < 4; word++) packed[index * 4 + word] = source[sourceIndex + word]
        }
        splats.initialize({ packedArray: packed, numSplats: count, splatEncoding: splats.splatEncoding })
      }
    },
  })
  mesh.maxSh = 0
  mesh.addEventListener('added', () => {
    const source = mesh.packedSplats
    if (!source) return
    // A real source flake supplies both sides of each optical hand-off.
    for (const sibling of mesh.parent?.children ?? []) seedVolume.get(sibling)?.(source)
  })

  return {
    mesh,
    update(time: number, storyP: number, camera: Vector3) {
      cameraUniform.value.copy(camera)
      position.value.copy(mesh.position)
      rotation.value.copy(mesh.quaternion)
      timeUniform.value = time
      story.value = storyP
      mesh.updateVersion()
    },
  }
}

export function createParticles(mobile: boolean) {
  const timeUniform = new dyno.DynoFloat({ value: 0 })
  const story = new dyno.DynoFloat({ value: 0 })
  const cameraUniform = new dyno.DynoVec3({ value: new Vector3() })
  const scanPlane = dyno.dynoVec4(new Vector4(), 'identifierPlane')
  const scanLight = dyno.dynoFloat(0, 'identifierLight')
  const plumeCount = dyno.dynoInt(0, 'suspendedJugFragments')
  const objectModifier: GsplatModifier = dyno.dynoBlock(
    { gsplat: dyno.Gsplat },
    { gsplat: dyno.Gsplat },
    ({ gsplat }) => dyno.dyno({
      inTypes: { gsplat: dyno.Gsplat, time: 'float', story: 'float', camera: 'vec3', count: 'int', plane: 'vec4', scan: 'float' },
      outTypes: { gsplat: dyno.Gsplat },
      inputs: { gsplat, time: timeUniform, story, camera: cameraUniform, count: plumeCount, plane: scanPlane, scan: scanLight },
      globals: () => [hashSplat, suspendedMatter],
      statements: ({ inputs, outputs }) => [`
        ${outputs.gsplat} = ${inputs.gsplat};
        {
          uint id = uint(${inputs.gsplat}.index);
          vec3 grain = rippleGrain(id);
          vec3 origin = ${inputs.gsplat}.center;
          bool fromJug = ${inputs.gsplat}.index < ${inputs.count};
          if (fromJug) origin = ripplePlume(origin, grain, ${mobile ? '0.12' : '0.45'}, ${inputs.story});
          rippleMatter(${outputs.gsplat}, origin, id, grain, ${inputs.camera}, ${inputs.story}, ${inputs.time},
                       ${mobile ? '1.0' : '0.0'}, fromJug ? 1.0 : 0.0, ${inputs.plane}, ${inputs.scan});
          float weight = fromJug ? smoothstep(0.305, 0.335, ${inputs.story}) : smoothstep(0.20, 0.28, ${inputs.story});
          ${outputs.gsplat}.rgba.a *= weight;
        }
      `],
    }).outputs,
  )

  const count = mobile ? 18_000 : 48_000
  const splats = new PackedSplats({ maxSplats: count })
  const center = new Vector3()
  const scale = new Vector3().setScalar(0.006)
  const rotation = new Quaternion()
  const angles = new Euler()
  const colors = [0xe8e2d2, 0xc9b99a, 0x9aa39f].map(hex => new Color(hex).convertLinearToSRGB())
  let state = 0x332fc1
  const random = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  for (let index = 0; index < count; index++) {
    center.set(6 * random() - 3, -2.2 + 2.15 * random(), -3.5 + 5 * random())
    angles.set(random() * 2 * Math.PI, Math.asin(2 * random() - 1), random() * 2 * Math.PI)
    rotation.setFromEuler(angles)
    splats.pushSplat(center, scale, rotation, 0.8, colors[Math.floor(random() * colors.length)])
  }

  const mesh = new SplatMesh({ packedSplats: splats, objectModifier, editable: false, raycastable: false })
  mesh.numSplats = splats.numSplats
  seedVolume.set(mesh, source => {
    plumeCount.value = Math.min(splats.numSplats, Math.ceil(source.numSplats / fragmentStride))
    for (let i = 0; i < plumeCount.value; i++) {
      const flake = source.getSplat(i * fragmentStride)
      splats.setSplat(i, flake.center, flake.scales, flake.quaternion, flake.opacity, flake.color)
    }
    splats.needsUpdate = true
  })
  return {
    mesh,
    update(time: number, storyP: number, camera: Vector3) {
      timeUniform.value = time
      story.value = storyP
      cameraUniform.value.copy(camera)
      scanLight.value = MathUtils.smoothstep(storyP, 0.60, 0.61) * (1 - MathUtils.smoothstep(storyP, 0.795, 0.80))
      if (scanLight.value > 0) {
        const travel = MathUtils.clamp((storyP - 0.61) / 0.18, 0, 1)
        const offset = (travel - 0.5) * (mobile ? 0.76 : 1.58)
        // A shorter sweep at the lens keeps parallax across the lit plane.
        const lensOffset = 0.28 * offset
        const slope = ((mobile ? 0.15 : 0.30) + offset - camera.x - lensOffset) / camera.z
        scanPlane.value.set(1, -0.24, slope, lensOffset).multiplyScalar(1 / Math.hypot(1, 0.24, slope))
      }
      mesh.updateVersion()
    },
    thin() {
      const reducedCount = mobile ? 12_000 : 30_000
      if (splats.numSplats === reducedCount) return
      splats.numSplats = reducedCount
      mesh.numSplats = reducedCount
      mesh.updateMappingVersion()
    },
  }
}
