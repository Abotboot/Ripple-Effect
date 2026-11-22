import { dyno, SplatMesh } from '@sparkjsdev/spark'
import * as THREE from 'three'

const READING_LIGHTS = 42
// The recurring drop occupies the eighth packet.
const RIPPLE_SLOTS = 7

const WATER_SHADER = `
  const vec3 waterShadow = vec3(6.,17.,19.)/255.;
  const vec3 waterMid = vec3(12.,38.,40.)/255.;
  const vec3 waterHaze = vec3(143.,183.,176.)/255.;
  const vec3 waterPale = vec3(200.,255.,238.)/255.;
  const vec3 waterDawn = vec3(68.,97.,93.)/255.;
  const vec3 waterKey = vec3(.5064,.4695,-.7233);
  const vec2 readingSource = vec2(0.,-1.2);

  vec3 waterPacket(vec2 p, vec4 drop, float t) {
    float age = t-drop.z;
    if (age <= 0. || age >= 9. || drop.w <= 0.) return vec3(0.);
    vec2 delta = p-drop.xy;
    float radius = length(delta), edge = radius-age*.24;
    if (abs(edge) > .90) return vec3(0.);
    float envelope = .014*drop.w*exp(-edge*edge/(.35*.35)-age*.20)
      * smoothstep(0.,.22,age)*(1.-smoothstep(7.,9.,age))/(1.+radius*.55);
    float phase = edge*25.;
    return vec3(envelope*sin(phase), delta/max(radius,.012)*envelope
      * (25.*cos(phase)-2.*edge/(.35*.35)*sin(phase)));
  }

  vec4 waterRotate(vec4 a, vec4 b) {
    return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz), a.w*b.w-dot(a.xyz,b.xyz));
  }

  float waterFront(float story) {
    float last = max(0.,story-.944);
    return 20.*(story-.80)+5300.*last*last;
  }

  vec3 waterNoise(vec2 p) {
    uvec2 cell = uvec2(ivec2(floor(p)));
    uvec4 bits = cell.x+1031u*cell.y+uvec4(0u,1u,1031u,1032u);
    bits ^= bits >> 16u;
    bits *= 0x7feb352du;
    bits ^= bits >> 15u;
    vec4 h = vec4(bits >> 8u)/16777216.;
    vec2 f = fract(p);
    vec2 w = f*f*(3.-2.*f), dw = 6.*f*(1.-f);
    return vec3(mix(mix(h.x,h.y,w.x),mix(h.z,h.w,w.x),w.y)-.5,
      mix(h.y-h.x,h.w-h.z,w.y)*dw.x,mix(h.z-h.x,h.w-h.y,w.x)*dw.y);
  }

  vec3 waterSwell(vec2 p, float t, float detail, out vec2 fineSlope) {
    const vec2 a = vec2(.812,2.607), b = vec2(-3.50,4.513);
    float bend = dot(p,vec2(1.12,-.38))+t*.11;
    float drift = dot(p,vec2(.78,1.31))-t*.087;
    float u = dot(p,a)-t*.492+.45*sin(bend), v = dot(p,b)-t*1.771+.58*sin(drift);
    vec2 du = a+.45*vec2(1.12,-.38)*cos(bend), dv = b+.58*vec2(.78,1.31)*cos(drift);
    vec3 wave = vec3(.010*sin(u)+.006*sin(v), .010*du*cos(u)+.006*dv*cos(v));
    float chop = dot(p,vec2(1.7,-2.3))+t*.18;
    float gust = dot(p,vec2(3.3,1.1))+.93*sin(v*.65)+t*.23;
    float roughness = .62+.38*sin(chop+.91*sin(gust));
    float c = dot(p,vec2(15.2,27.5))+2.2*sin(chop)+1.8*sin(gust)-t*1.08;
    float d = dot(p,vec2(-31.1,17.2))+1.8*sin(u+.4*v)+t*1.37;
    const vec2 along = vec2(6.7,2.5), across = vec2(-5.7,19.4);
    vec3 chopNoise = waterNoise(vec2(dot(p,along)+.45*sin(drift)+t*.13,dot(p,across)+.72*sin(chop)-t*.27));
    fineSlope = detail*(.0014*roughness*cos(c)*(vec2(15.2,27.5)+2.2*vec2(1.7,-2.3)*cos(chop)
        + 1.8*cos(gust)*(vec2(3.3,1.1)+.6045*dv*cos(v*.65)))
      + .0010*cos(d)*(vec2(-31.1,17.2)+1.8*(du+.4*dv)*cos(u+.4*v))
      + .0032*(chopNoise.y*along+chopNoise.z*across));
    wave.x += detail*(.0014*roughness*sin(c)+.0010*sin(d)+.0032*chopNoise.x);
    return wave;
  }

  void waterShade(inout Gsplat splat, float t, float story, vec3 eye, vec4 jug, vec3 packet) {
    vec2 p = splat.center.xz;
    float radius = length(p-readingSource);
    float dawn = smoothstep(.86,1.,story);
    // Source height distinguishes rings from reading lights.
    if (splat.center.y > .5) {
      float birth = .80+.05*(splat.center.y-1.);
      float r = waterFront(story)-waterFront(birth);
      if (r <= 0. || r > 12. || eye.y < 0.) { splat.rgba.a = 0.; return; }
      vec2 outward = p;
      p = readingSource+r*outward;
      vec2 chop;
      vec3 swell = waterSwell(p,t,.62,chop);
      splat.center = vec3(p.x,swell.x*(1.-.38*dawn)+.010,p.y);
      vec3 view = eye-splat.center;
      float dist = length(view);
      float foreshortening = dot(outward,view.xz)/dist;
      splat.scales.x *= r;
      splat.scales.z *= dist*inversesqrt(max(.12,1.-foreshortening*foreshortening));
      float light = .56+.28*dot(outward,normalize(waterKey.xz))+.16*sin(p.x*8.+p.y*4.-t*.37);
      splat.rgba = vec4(mix(waterHaze,waterPale,.43),smoothstep(0.,.14,r)*light*.69);
      return;
    }
    if (splat.center.y > .045) {
      float reveal = 1.-smoothstep(waterFront(story-.015),waterFront(story),radius);
      if (reveal <= 0.) { splat.rgba.a = 0.; return; }
      vec2 chop;
      float surface = waterSwell(p,t,.62,chop).x*(1.-.38*dawn);
      splat.center.y = surface+(splat.center.y > .095 ? .019 : .027);
      splat.rgba = vec4(waterPale*mix(.91,1.,splat.rgba.r),splat.rgba.a*reveal);
      return;
    }

    if (splat.rgba.g > .5 && eye.y < -.10) { splat.rgba.a = 0.; return; }
    float distanceToEye = length(p-eye.xz);
    float detail = 1.-smoothstep(3.,12.,distanceToEye);
    vec2 fine;
    vec3 wave = waterSwell(p,t,detail,fine);
    vec2 q = p-jug.xz;
    float intact = jug.w*(1.-smoothstep(.045,.31,story));
    float lee = 1.-intact*(1.-smoothstep(.21,.68,length(q)))*.72;
    wave = (wave+packet)*(lee*(1.-.38*dawn));
    float meniscus = 0.;
    if (intact > 0. && abs(q.x) < .34 && q.y > 0. && q.y < .34) {
      float front = .245-.34*q.x-.63*q.x*q.x-.19*smoothstep(.14,.36,-q.x)
        -.12*smoothstep(.24,.36,q.x)-.045*(1.-smoothstep(-.16,.06,jug.y));
      float wall = (q.y-front)/.016;
      meniscus = intact*exp(-wall*wall)*(1.-smoothstep(.27,.335,abs(q.x)));
      wave.x += .0045*meniscus;
      wave.z -= .5625*wall*meniscus;
    }
    fine *= lee*(1.-.48*dawn);
    splat.center.y += wave.x;
    vec2 slope = wave.yz+fine;
    vec4 tilt = normalize(vec4(-slope.y,0.,slope.x,1.+sqrt(1.+dot(slope,slope))));
    splat.quaternion = waterRotate(tilt,splat.quaternion);
    vec3 view = normalize(eye-splat.center+vec3(0.,.00001,0.));
    vec3 normal = normalize(vec3(-slope.x,1.,-slope.y));
    vec3 refl = reflect(-view,normal);
    float air = smoothstep(-.10,.08,eye.y);
    if (splat.rgba.g > .5) {
      vec2 facet = slope+vec2(.23,.10)*sin(dot(p,vec2(46.,-31.))-.94*t)
        + vec2(-.11,.14)*cos(dot(p,vec2(29.,59.))+1.31*t)-vec2(.53,.28)*splat.rgba.r;
      vec3 flash = reflect(-view,normalize(vec3(-facet.x,1.,-facet.y)));
      float glint = smoothstep(.99905,.99978,dot(flash,waterKey));
      splat.quaternion = normalize(vec4(-facet.y,0.,facet.x,1.+sqrt(1.+dot(facet,facet))));
      splat.rgba = vec4(waterPale,splat.rgba.a*.9*glint*air);
      return;
    }
    float gap = smoothstep(.36,.47,story)*(1.-smoothstep(.57,.71,story));
    float incidence = abs(dot(view,normal));
    vec3 rgb = waterShadow;
    if (air < 1.) {
      float aperture = smoothstep(-.18,.27,-view.y);
      float dip = dot(slope,vec2(-.52,.85));
      float light = smoothstep(-.055,.105,dip)*(.37+.63*aperture);
      rgb = mix(waterMid,waterHaze,.07+.24*light);
      rgb = mix(rgb,mix(waterShadow,waterMid,.14),gap*.89);
      rgb = mix(vec3(4.,16.,15.)/255.,rgb,exp(.44*min(eye.y,0.)));
      rgb *= 1.-.07*smoothstep(.60,.70,story);
    }
    if (air > 0.) {
      float fresnel = pow(clamp(1.-incidence,0.,1.),3.);
      vec2 broadSlope = wave.yz+.78*fine;
      vec3 broad = reflect(-view,normalize(vec3(-broadSlope.x,1.,-broadSlope.y)));
      float opening = exp2(-115.*(broad.y-.055)*(broad.y-.055))*smoothstep(-.080,.046,broad.y);
      float azimuth = max(0.,dot(broad.xz,normalize(waterKey.xz))/max(.01,length(broad.xz)));
      float key = max(0.,dot(refl,waterKey));
      vec3 surface = mix(waterShadow,waterMid,.13+.87*fresnel);
      float clouds = .78+.22*sin(12.*broad.x+7.*broad.y+1.4*cos(9.*broad.y-6.*broad.x));
      surface = mix(surface,waterHaze,opening*(.065+.19*fresnel)*(.57+.43*azimuth)*clouds);
      surface += waterPale*.070*pow(key,39.);
      if (intact > 0. && abs(q.x)<1.6 && q.y>-.6 && q.y<eye.z-jug.z) {
        float shadow = dot((q-vec2(-.13,.24))/vec2(.37,.30),(q-vec2(-.13,.24))/vec2(.37,.30));
        surface *= 1.-.46*intact*exp(-shadow);
        vec3 ray = reflect(-view,normalize(vec3(-.70*slope.x,1.,-.70*slope.y)));
        float travel = (q.y-.13)/max(.18,-ray.z);
        vec2 hit = vec2(q.x,splat.center.y)+ray.xy*travel;
        hit.y = hit.y*.86-jug.y;
        float h = hit.y;
        float shoulder = smoothstep(.08,.36,h);
        float body = 1.-smoothstep(.84,1.10,abs(hit.x-.063*shoulder)/mix(.291,.16,shoulder));
        body *= 1.-smoothstep(.24,.47,h);
        float handle = length((hit-vec2(-.07,.29))/vec2(.135,.192));
        body *= smoothstep(.40,.82,handle);
        float silhouette = max(body,(1.-smoothstep(.87,1.10,handle))*smoothstep(.32,.76,handle));
        float reflection = .22*silhouette*smoothstep(-.05,.13,travel)*(1.-smoothstep(1.4,2.4,travel));
        float shard = smoothstep(-.065,.075,dot(slope,vec2(.41,.91)));
        surface = mix(surface,vec3(.80,.785,.68)*(.36+.64*shard),reflection*intact);
        surface += waterHaze*.23*meniscus;
      }
      float elevation = abs(view.y)/max(.01,length(view.yz));
      float near = smoothstep(.12,.70,elevation);
      float morning = smoothstep(.86+.028*near,.971+.029*near,story);
      surface = mix(surface,waterDawn,morning*(.85-.43*near));
      surface += waterHaze*morning*.68*dot(slope,vec2(.46,-.89));
      surface = mix(surface,waterDawn,smoothstep(.964,1.,story)*smoothstep(.59,.67,elevation));
      float ring = 0.;
      if (story > .80 && story < .99) {
        for (int i=0; i<4; i++) {
          float birth = .80+.05*float(i);
          float crest = waterFront(story)-waterFront(birth);
          float edge = radius-crest;
          ring += exp(-abs(edge+.035)/.054)*smoothstep(0.,.12,crest);
        }
      }
      surface += waterHaze*ring*.082;
      rgb = mix(rgb,surface,air);
    }
    float window = smoothstep(.022,.31,-view.y);
    float veil = mix((1.-smoothstep(2.8,10.,distanceToEye))*window*window,1.,air);
    vec3 toEye = eye-splat.center;
    veil *= smoothstep(.0049,.0784,dot(toEye,toEye));
    splat.rgba = vec4(rgb,splat.rgba.a*veil);
  }
`

export function createWater(mobile: boolean) {
  const clock = dyno.dynoFloat(0, 'waterClock')
  const story = dyno.dynoFloat(0, 'waterStory')
  const eye = dyno.dynoVec3(new THREE.Vector3(), 'waterEye')
  const jug = dyno.dynoVec4(new THREE.Vector4(), 'waterJug')
  const drops = Array.from({ length: RIPPLE_SLOTS }, (_, i) =>
    dyno.dynoVec4(new THREE.Vector4(0, 0, -100, 0), `waterDrop${i}`))

  const gsplat = { gsplat: dyno.Gsplat }
  const dropTypes = {
    drop0: 'vec4', drop1: 'vec4', drop2: 'vec4', drop3: 'vec4',
    drop4: 'vec4', drop5: 'vec4', drop6: 'vec4',
  } as const
  const modifier = dyno.dynoBlock(gsplat, gsplat, input => {
    return dyno.dyno({
      inTypes: { ...gsplat, ...dropTypes, clock: 'float', story: 'float', eye: 'vec3', jug: 'vec4' },
      outTypes: gsplat,
      inputs: {
        ...input, clock, story, eye, jug,
        drop0: drops[0], drop1: drops[1], drop2: drops[2], drop3: drops[3],
        drop4: drops[4], drop5: drops[5], drop6: drops[6],
      },
      globals: () => [WATER_SHADER],
      statements: ({ inputs, outputs }) => [`
        vec3 waterWave = vec3(0.0);
        if (${inputs.gsplat}.center.y <= 0.045) {
          ${Object.keys(dropTypes).map(key => {
            const drop = inputs[key as keyof typeof dropTypes]
            return `waterWave += waterPacket(${inputs.gsplat}.center.xz, ${drop}, ${inputs.clock});`
          }).join('\n')}
          float cycle = floor((${inputs.clock}+3.4)/9.4);
          vec4 ambient = vec4(${inputs.jug}.xz+vec2(-.38+.36*sin(cycle*2.4),.61+.33*cos(cycle*3.7)),
            cycle*9.4-3.4,.62);
          waterWave += waterPacket(${inputs.gsplat}.center.xz, ambient, ${inputs.clock});
        }
        ${outputs.gsplat} = ${inputs.gsplat};
        waterShade(${outputs.gsplat}, ${inputs.clock}, ${inputs.story},
          ${inputs.eye}, ${inputs.jug}, waterWave);
      `],
    }).outputs
  })

  const mesh = new SplatMesh({
    maxSplats: mobile ? 35_000 : 75_000,
    editable: false,
    raycastable: false,
    objectModifier: modifier,
    constructSplats: splats => {
      let seed = 0xcc9e2a6d
      const random = () => {
        seed ^= seed << 13
        seed ^= seed >>> 17
        seed ^= seed << 5
        return (seed >>> 0) / 0x100000000
      }

      const center = new THREE.Vector3()
      const scales = new THREE.Vector3()
      const rotation = new THREE.Quaternion()
      const color = new THREE.Color()
      const poolX = mobile ? 0.12 : 0.45
      const near = mobile ? 0.018 : 0.011
      const growth = mobile ? 0.014 : 0.009
      const spread = mobile ? 0.0023 : 0.0018
      for (let radius = near * 0.30; radius < 16;) {
        const contact = THREE.MathUtils.smoothstep(radius, 0.30, 0.68)
        const cell = Math.min(0.60, near + growth * radius + spread * radius * radius) * (0.65 + 0.35 * contact)
        const samples = Math.max(4, Math.round(2 * Math.PI * radius / cell))
        const offset = random()
        for (let j = 0; j < samples; j++) {
          const angle = 2 * Math.PI * (j + offset + (random() - 0.5) * 0.42) / samples
          const r = radius + (random() - 0.5) * 0.46 * cell
          center.set(poolX + r * Math.cos(angle), 0, r * Math.sin(angle))
          const opacity = 0.92 * (1 - THREE.MathUtils.smoothstep(r, 12, 16))
          scales.set(cell * 0.78, cell * 0.045, cell * 0.73)
          color.setRGB(0, 0, 0)
          splats.pushSplat(center, scales, rotation, opacity, color)
          if (r < 9 && random() < 0.14) {
            center.y = 0.004
            const size = Math.min(0.0042, cell * 0.18)
            scales.set(size * 1.4, size * 0.20, size * 0.86)
            color.setRGB(random() < (mobile ? 0.46 : 0.19) ? 1 : 0, 1, 0)
            splats.pushSplat(center, scales, rotation, opacity, color)
          }
        }
        radius += cell * 0.87
      }

      const around = mobile ? 400 : 640
      const vertical = new THREE.Vector3(0, 1, 0)
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < around; j++) {
          const angle = 2 * Math.PI * j / around
          center.set(Math.cos(angle), 1 + i, Math.sin(angle))
          rotation.setFromAxisAngle(vertical, -angle - Math.PI / 2)
          scales.set(4.7 / around, 0.00045, mobile ? 0.00098 : 0.00067)
          splats.pushSplat(center, scales, rotation, 1, color)
        }
      }

      seed = 0xb8f325a1
      rotation.identity()
      for (let i = 0; i < READING_LIGHTS; i++) {
        const radius = 0.20 + 8.7 * Math.pow((i + 0.5) / READING_LIGHTS, 2.38)
        let angle = i * 2.399963 + (random() - 0.5) * 0.68
        for (let attempt = 0; attempt < 8; attempt++) {
          const x = radius * Math.cos(angle), z = -1.2 + radius * Math.sin(angle)
          center.set(x, 0.07, z)
          const underCaption = mobile
            ? Math.abs(x) < 1.12 && z > 0.30
            : x < -1.10 && z > -3.40 && z < 0.54
          if (!underCaption) break
          angle += 2.399963
        }
        const size = 0.0054 + random() * 0.0021
        color.setRGB(random(), 0, 0)
        scales.setScalar(size)
        splats.pushSplat(center, scales, rotation, 0.99, color)
        center.y = 0.11
        scales.setScalar(size * 5.1)
        splats.pushSplat(center, scales, rotation, 0.12, color)
      }
    },
  })

  let slot = 0
  return {
    mesh,
    update(time: number, storyP: number, camera: THREE.Vector3, position: THREE.Vector3, jugPresent: boolean) {
      clock.value = time
      story.value = storyP
      eye.value.copy(camera)
      jug.value.set(position.x, position.y, position.z, jugPresent ? 1 : 0)
      mesh.updateVersion()
    },
    ripple(x: number, z: number, time: number, strength: number) {
      if (![x, z, time, strength].every(Number.isFinite) || strength <= 0) return
      drops[slot].value.set(x, z, time, Math.min(strength, 2))
      slot = (slot + 1) % RIPPLE_SLOTS
    },
  }
}
