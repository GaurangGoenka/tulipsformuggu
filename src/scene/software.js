import { Matrix4 } from 'three'

// Canvas fallback for WebGL-disabled browsers. The orbit camera, coarse mesh,
// animation controls and lettering are shared with the WebGL path.
const smooth = x => {
  x = Math.max(0, Math.min(1, x))
  return x * x * (3 - 2 * x)
}

export function softwareRenderer(canvas, bouquet) {
  const pen = canvas.getContext('2d')
  const geometry = bouquet.mesh.geometry
  const { position, meta, tone, normal, closed } = geometry.attributes
  const pos = position.array, tag = meta.array, bud = closed.array
  const palette = tone.array, normals = normal.array
  const uniforms = bouquet.mesh.material.uniforms
  const projected = new Float32Array(pos.length)
  const shading = new Float32Array(position.count)
  const matrix = new Matrix4()
  const motions = new Float32Array(15 * 5)
  const masks = new Map()
  let image, depth, w, h, density
  let previous = -Infinity

  function motion() {
    const s = uniforms.stages.value
    for (let id = -2; id <= 12; id++) {
      const i = (id + 2) * 5
      if (id < 0) {
        const scale = smooth(id === -2 ? s.z : s.x)
        motions[i] = scale
        motions[i + 2] = (id === -2 ? -1.63 : -2.8) * (1 - scale)
      } else {
        const fly = smooth((s.y - .59 * id / 12) / .41)
        motions[i] = smooth(fly / .58)
        motions[i + 1] = (id % 2 ? 1 : -1) * (6 + id % 3) * (1 - fly)
        motions[i + 2] = (5 + id % 4) * (1 - fly) + Math.sin(fly * Math.PI) * .46
        motions[i + 3] = fly - 1
        motions[i + 4] = 1 - smooth(s.w)
      }
    }
  }

  function project(camera) {
    camera.updateMatrixWorld()
    const m = matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements
    const v = camera.matrixWorldInverse.elements
    for (let i = 0; i < position.count; i++) {
      const j = 3 * i, k = (tag[4 * i] + 2) * 5
      const f = motions[k], b = motions[k + 4]
      const x = (pos[j] + bud[j] * b) * f + motions[k + 1]
      const y = (pos[j + 1] + bud[j + 1] * b) * f + motions[k + 2]
      const z = (pos[j + 2] + bud[j + 2] * b) * f + motions[k + 3]
      const d = m[3] * x + m[7] * y + m[11] * z + m[15]
      projected[j] = w * .5 * (1 + (m[0] * x + m[4] * y + m[8] * z + m[12]) / d)
      projected[j + 1] = h * .5 * (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / d)
      projected[j + 2] = d
      const nx = normals[j], ny = normals[j + 1], nz = normals[j + 2]
      const a = nx * v[0] + ny * v[4] + nz * v[8]
      const r = nx * v[1] + ny * v[5] + nz * v[9]
      const l = nx * v[2] + ny * v[6] + nz * v[10]
      const light = Math.sign(l) * (-.55 * a + .64 * r + .58 * l)
      shading[i] = 202 + 68 * Math.max(0, light) + 28 * (1 - Math.abs(l)) ** 2
    }
  }

  function rasterize(mask) {
    const ix = geometry.index.array, out = image.data, p = projected
    depth.fill(Infinity)
    out.fill(0)
    for (let tri = 0; tri < ix.length; tri += 3) {
      const a = 3 * ix[tri], b = 3 * ix[tri + 1], c = 3 * ix[tri + 2]
      const x = p[a], y = p[a + 1], dx = p[b] - x, dy = p[b + 1] - y
      const ex = p[c] - x, ey = p[c + 1] - y
      const det = dx * ey - dy * ex
      if (Math.abs(det) < 1e-5) continue
      const minX = Math.max(0, Math.ceil(x + Math.min(0, dx, ex)))
      const maxX = Math.min(w - 1, x + Math.max(0, dx, ex))
      const minY = Math.max(0, Math.ceil(y + Math.min(0, dy, ey)))
      const maxY = Math.min(h - 1, y + Math.max(0, dy, ey))
      const flower = tag[ix[tri] * 4 + 1] === 1
      for (let row = minY; row <= maxY; row++) {
        const ty = row - y
        for (let col = minX; col <= maxX; col++) {
          const tx = col - x
          const u = (tx * ey - ty * ex) / det
          const v = (ty * dx - tx * dy) / det
          const t = 1 - u - v
          if (u < 0 || v < 0 || t < 0) continue
          const z = p[a + 2] * t + p[b + 2] * u + p[c + 2] * v
          const pixel = row * w + col
          if (z >= depth[pixel]) continue
          depth[pixel] = z
          let level = shading[ix[tri]] * t + shading[ix[tri + 1]] * u + shading[ix[tri + 2]] * v
          if (flower) {
            const mx = Math.floor(col * 3 / density) % mask.width
            const my = Math.floor(row * 3 / density) % mask.height
            level *= .77 + mask.data[(my * mask.width + mx) * 4 + 3] / 335
          }
          for (let k = 0; k < 3; k++) {
            out[pixel * 4 + k] = (palette[a + k] * t + palette[b + k] * u + palette[c + k] * v) * level
          }
          out[pixel * 4 + 3] = 255
        }
      }
    }
    pen.putImageData(image, 0, 0)
  }

  return {
    setPixelRatio() {},
    setSize(width, height) {
      density = Math.min(1, 620 / height, 1200 / width)
      w = canvas.width = Math.max(1, Math.round(width * density))
      h = canvas.height = Math.max(1, Math.round(height * density))
      image = pen.createImageData(w, h)
      depth = new Float32Array(w * h)
      previous = -Infinity
    },
    render(scene, camera) {
      const now = performance.now()
      if (now - previous < 1000 / 32) return false
      previous = now
      const tile = uniforms.letters.value.image
      if (!masks.has(tile)) {
        masks.set(tile, tile.getContext('2d').getImageData(0, 0, tile.width, tile.height))
      }
      motion()
      project(camera)
      rasterize(masks.get(tile))
    },
  }
}
