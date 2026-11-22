import * as THREE from 'three'

export function createAtmosphere(camera: THREE.PerspectiveCamera) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const uniforms = {
    inverseProjection: { value: camera.projectionMatrixInverse },
    viewToWorld: { value: camera.matrixWorld },
    eye: { value: camera.position },
    progress: { value: 0 },
    time: { value: 0 },
  }
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `
      uniform mat4 inverseProjection, viewToWorld;
      varying vec3 sightline;
      void main() {
        vec4 eye = inverseProjection * vec4(position.xy, 1., 1.);
        sightline = mat3(viewToWorld) * eye.xyz;
        gl_Position = vec4(position.xy, 1., 1.);
      }
    `,
    fragmentShader: `
      uniform float progress, time;
      uniform vec3 eye;
      varying vec3 sightline;

      float hash(vec2 p) {
        vec3 q = fract(p.xyx * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x),
                   mix(hash(i+vec2(0.,1.)), hash(i+1.), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(sightline);
        const vec3 ink = vec3(4.,9.,10.)/255.;
        const vec3 shadow = vec3(6.,17.,19.)/255.;
        const vec3 water = vec3(12.,38.,40.)/255.;
        const vec3 haze = vec3(143.,183.,176.)/255.;
        const vec3 pale = vec3(200.,255.,238.)/255.;
        const vec3 morning = vec3(68.,97.,93.)/255.;
        float y = d.y;
        float bearing = d.x / max(.32,-d.z);
        float air = smoothstep(-.10,.08,eye.y);
        float dawn = smoothstep(.86,1.,progress);
        vec3 sky = ink;
        if (air > 0.) {
          float low = exp(-5.8*abs(y));
          float key = exp(-2.1*(bearing-.57)*(bearing-.57));
          sky = mix(ink,water,low*(.77+.23*key));
          sky = mix(sky,haze,.14*exp2(-362.*y*y)*(.83+.17*key));
          vec2 wind = vec2(bearing*3.8+time*.002, y*23.);
          float cloud = noise(wind)*.68+noise(wind*2.53)*.32-.50;
          sky += haze*cloud*.080*low*smoothstep(.002,.042,y);
          sky = mix(sky,morning,dawn*(.72+.28*low));
        }

        vec3 depth = ink;
        if (air < 1.) {
          float gap = smoothstep(.36,.47,progress)*(1.-smoothstep(.57,.71,progress));
          float overhead = smoothstep(-.38,.48,y);
          float opening = exp(-1.9*(bearing-.39)*(bearing-.39));
          depth = mix(mix(shadow,water,.10),mix(water,haze,.16),overhead*(.44+.56*opening));
          float angle = (bearing-.54)/max(.42,1.05-y);
          float sway = sin(time*.571)*.052;
          float rays = 0.;
          for (int i=0; i<5; i++) {
            float k = float(i);
            float offset = (angle+.90-k*.30-.063*sin(k*5.1)-sway)/(.027+.010*cos(k*2.));
            rays += exp(-offset*offset)*(.77+.23*sin(k*2.9+time*.19));
          }
          depth += pale*.05*rays*(.24+.76*overhead)*opening;
          depth = mix(depth,mix(ink,water,.13+.05*overhead),gap);
          depth = mix(vec3(4.,16.,15.)/255.,depth,exp(.44*min(eye.y,0.)));
          depth *= 1.-.07*smoothstep(.60,.70,progress);
        }
        if (progress > .60 && progress < .80) {
          float side = eye.x+1.9*d.x-mix(-3.,3.,(progress-.60)*5.);
          depth = mix(depth,pale,.03*exp(-side*side/(2.*.11*.11)));
        }
        vec3 rgb = mix(depth,sky,air);
        rgb += (hash(gl_FragCoord.xy)-.5)/255.;
        gl_FragColor = vec4(rgb,1.);
      }
    `,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  return {
    mesh,
    update(time: number, story: number) {
      uniforms.time.value = time
      uniforms.progress.value = story
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
