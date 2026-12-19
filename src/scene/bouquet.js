import * as THREE from 'three'
import { config } from '../config.js'
import { makeModel } from './model.js'

// The atlas is sampled in display coordinates. Letters keep their orientation
// on back faces and stay the same physical size when the camera moves.
function makeLetters(message) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const line = message + '  '
  const font = 'bold 21px monospace'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(line).width)
  canvas.height = 104
  ctx.font = font
  ctx.fillStyle = 'white'
  for (let row = 0; row < 4; row++) {
    const offset = (row * 47) % canvas.width
    ctx.fillText(line, -offset, 21 + 26 * row)
    ctx.fillText(line, canvas.width - offset, 21 + 26 * row)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

const vertexShader = `
  attribute vec3 tone;
  attribute vec3 closed;
  attribute vec4 meta;
  uniform vec4 stages;
  varying vec3 vColour;
  varying vec3 vNormal;
  varying vec3 vData;

  void main() {
    float id = meta.x;
    vec3 p = position;
    if (id < -1.5) {
      // Tighten the bow around its knot.
      vec3 knot = vec3(0., -1.63, .65);
      float tie = smoothstep(.0, .88, stages.z);
      p = knot + (p - knot) * tie * (1. + .09 * sin(5. * stages.z) * (1. - stages.z));
    } else if (id < -.5) {
      // Unfurl upward from the gathered waist with a slight curl.
      float wrap = smoothstep(.0, 1., stages.x);
      p.y = -2.8 + (p.y + 2.8) * wrap;
      float a = (1. - wrap) * (1.5 + .23 * p.y);
      p.xz = mat2(cos(a),sin(a),-sin(a),cos(a)) * p.xz * wrap;
    } else {
      float delay = .59 * id / 12.;
      float fly = smoothstep(delay, delay + .41, stages.y);
      float open = smoothstep(.17 * fract(id * .37), .82 + .18 * fract(id * .61), stages.w);
      p += closed * (1. - open);
      float side = mod(id, 2.) < .5 ? -1. : 1.;
      float arc = sin(fly * 3.14159265);
      p *= smoothstep(0., .58, fly);
      p += vec3(side * (6. + mod(id, 3.)), 5. + mod(id, 4.), -1.) * (1. - fly);
      p.y += arc * .46 - .09 * sin(6.283185 * (1. - fly));
    }
    vColour = tone;
    vNormal = normalMatrix * normal;
    vData = meta.yzw;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`

// Palette stops are authored directly in display RGB. The shader writes the
// display colour itself, including a sunset rim and a fine luminous dot screen.
const fragmentShader = `
  uniform sampler2D letters;
  uniform vec2 tile;
  uniform float pixelRatio;
  uniform float phase;
  uniform vec3 sunlight;
  varying vec3 vColour;
  varying vec3 vNormal;
  varying vec3 vData;

  void main() {
    vec3 n = normalize(vNormal);
    if (n.z < 0.) n = -n;
    vec3 light = normalize(vec3(-.56, .65, .59));
    float lambert = max(0., dot(n, light));
    float rim = pow(1. - clamp(n.z, 0., 1.), 2.);
    vec2 px = gl_FragCoord.xy / pixelRatio;
    vec2 cell = fract(px / 3.) - .5;
    float pointLight = 1. - smoothstep(.03, .43, length(cell));
    float wave = .5 + .5 * sin(phase + px.y * .042 + px.x * .013);
    float kind = vData.x;
    vec3 base = vColour * (.78 + .28 * lambert);
    base += sunlight * (.12 * rim + .034 * lambert);
    if (kind > .5 && kind < 1.5) {
      float ink = texture2D(letters, px / tile).a;
      float edge = smoothstep(.91, 1., vData.z);
      base *= .71 + .16 * edge;
      base += (vColour * .66 + vec3(.22, .14, .1)) * ink * (.84 + wave * .26);
      base += vec3(.11, .052, .07) * (wave * .42 + edge);
    } else {
      base *= .90 + .24 * pointLight;
      if (kind > 1.5 && kind < 2.5) {
        float trim = smoothstep(.983, .998, vData.z);
        base += sunlight * trim * .16;
      }
      if (kind > 2.5) {
        float shine = pow(max(dot(n, normalize(vec3(-.25, .32, 1.))), 0.), 16.);
        base += sunlight * shine * (.16 + wave * .06);
      }
    }
    gl_FragColor = vec4(base, 1.);
  }
`

export function createBouquet() {
  const buffers = makeModel()
  const geometry = new THREE.BufferGeometry()
  for (const name of ['position', 'tone', 'meta', 'closed']) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(buffers[name], name === 'meta' ? 4 : 3))
  }
  geometry.setIndex(buffers.index)
  geometry.computeVertexNormals()
  const coarse = new THREE.Uint16BufferAttribute(buffers.coarse, 1)
  // Release the JS staging arrays once typed buffers own the data.
  for (const key of Object.keys(buffers)) buffers[key] = null
  const textures = config.petalMessages.map(makeLetters)
  const stages = new THREE.Vector4(0, 0, 0, 0)
  const uniforms = {
    stages: { value: stages },
    letters: { value: textures[0] },
    tile: { value: new THREE.Vector2() },
    pixelRatio: { value: 1 },
    phase: { value: 0 },
    sunlight: { value: new THREE.Color(config.colours.gold).convertLinearToSRGB() },
  }
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  const clamp = value => Math.max(0, Math.min(1, value))
  let previous = -1

  return {
    mesh,
    simplify() { geometry.setIndex(coarse) },
    resize(ratio) { uniforms.pixelRatio.value = ratio },
    update(progress, clock, message, reduced, t) {
      const p = reduced ? 1 : progress
      stages.set(clamp(p / t.wrapped),
        clamp((p - t.wrapped) / (t.arranged - t.wrapped)),
        clamp((p - t.arranged) / (t.tied - t.arranged)),
        clamp((p - t.tied) / (1 - t.tied)))
      uniforms.phase.value = reduced ? 0 : (clock / t.shimmerMs) * 2 * Math.PI
      if (message !== previous) {
        const texture = textures[message]
        uniforms.letters.value = texture
        uniforms.tile.value.set(texture.image.width / 3, texture.image.height / 3)
        previous = message
      }
    },
  }
}
