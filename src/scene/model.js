import { config } from '../config.js'

const { sin, cos, abs, pow, PI } = Math
const tau = PI * 2
const c = config.colours
const mix = (a, b, t) => a + (b - a) * t
const blend = (a, b, t) => a.map((x, i) => mix(x, b[i], t))
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
const gold = rgb(c.gold)
const colours = new Map()
function shade(ramp, value) {
  if (!colours.has(ramp)) colours.set(ramp, ramp.map(rgb))
  const [a, b, d] = colours.get(ramp)
  const s = Math.min(1, Math.max(0, value))
  return s < .5 ? blend(a, b, 2 * s) : blend(b, d, 2 * s - 1)
}

// Each head starts at the base of its cup. Staggered tiers keep the silhouettes
// distinct from the opening angle, while giving the arrangement real depth.
// x, y, z, outward tilt, forward tilt, size, palette
const flowers = [
  [-1.12, 1.75, -.74, -.29, -.12, .94, 1],
  [ -.13, 2.05, -.91, -.08, -.09, 1.06, 0],
  [  .98, 1.82, -.68,  .26, -.12, .97, 3],
  [-1.86,  .97, -.12, -.42,  .02, .88, 0],
  [-1.01, 1.13,  .04, -.12,  .08, .98, 2],
  [  .03, 1.28,  .18,  .09,  .14, 1.05, 3],
  [ 1.04, 1.07,  .08,  .23,  .05, 1.02, 0],
  [ 1.88,  .92, -.12,  .49,  .09, .9, 1],
  [-1.46,  .32,  .61, -.38,  .34, .94, 3],
  [ -.51,  .51,  .93, -.14,  .32, 1.04, 0],
  [  .52,  .38,  .96,  .16,  .36, .98, 1],
  [ 1.43,  .37,  .66,  .42,  .29, .93, 2],
]

// Generate a single indexed surface. The CPU never rebuilds it during replay.
export function makeModel() {
  const position = [], tone = [], meta = [], closed = [], index = [], coarse = []
  let group = -1
  let seed = 58342
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647

  // 'kind' selects the surface finish in the fragment shader.
  function patch(cols, rows, kind, sample) {
    const start = position.length / 3
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        const u = x / cols, v = y / rows
        const [p, colour, bud = p] = sample(u, v)
        position.push(...p)
        tone.push(...colour)
        closed.push(bud[0] - p[0], bud[1] - p[1], bud[2] - p[2])
        meta.push(group, kind, u, v)
        if (x < cols && y < rows) {
          const i = start + y * (cols + 1) + x, j = i + cols + 1
          index.push(i, i + 1, j, i + 1, j + 1, j)
          // Reuse the same vertices at lower detail, keeping patch boundaries.
          const sx = cols > 6 ? 2 : 1, sy = rows > 6 ? 2 : 1
          if (x % sx === 0 && y % sy === 0) {
            const right = i + Math.min(sx, cols - x)
            const step = (cols + 1) * Math.min(sy, rows - y)
            coarse.push(i, right, i + step, right, right + step, i + step)
          }
        }
      }
    }
  }

  function bead(p, rx, ry, rz, ramp, n = 7) {
    patch(n, Math.max(4, Math.floor(n * .65)), 0, (u, v) => {
      const a = tau * u, b = PI * (v - .5)
      return [[p[0] + rx * sin(a) * cos(b), p[1] + ry * sin(b),
        p[2] + rz * cos(a) * cos(b)], shade(ramp, .22 + .75 * v)]
    })
  }

  // Tapered tubes follow the gently bent stalks and the branches of each spray.
  function stem(start, end, radius, bend = 0, rows = 9) {
    patch(6, rows, 0, (u, v) => {
      const a = u * tau, r = radius * (1.15 - .32 * v)
      const p = blend(start, end, v)
      p[0] += r * sin(a) + sin(v * PI) * bend
      p[2] += r * cos(a)
      return [p, shade(c.stem, .42 + .15 * v + .19 * cos(a + .85))]
    })
  }

  function leaf(start, end, width, bend, twist) {
    patch(8, 19, 0, (u, v) => {
      const k = u * 2 - 1, a = twist * (.25 + v)
      const w = width * pow(sin(PI * v), .79) * (1.3 - .63 * v)
      const p = blend(start, end, v)
      p[0] += bend * sin(v * PI) + w * k * cos(a)
      p[1] += .09 * sin(v * PI) * k
      p[2] += w * (k * sin(a) + .58 * abs(k)) + .11 * sin(v * tau)
      const rib = k === 0 ? .27 : 0
      return [p, shade(c.leaf, .15 + .4 * v + .18 * k + rib + .19 * pow(k, 6))]
    })
  }

  function tulip([x, y, z, lean, pitch, size, tint], i) {
    group = i
    stem([x * .08, -1.75, z * .15], [x, y + .04, z], .046, -x * .06)
    const side = i % 2 ? -1 : 1
    leaf([x * .32, -1.12, z * .42], [x + .53 * side, y + .6, z - .14],
      .19, -.2 * side, side * .83)

    function local(a, h, r) {
      const dx = r * sin(a), dz = r * cos(a)
      const dy = h * cos(pitch) - dz * sin(pitch)
      return [x + size * (dx * cos(lean) + dy * sin(lean)),
        y + size * (dy * cos(lean) - dx * sin(lean)),
        z + size * (h * sin(pitch) + dz * cos(pitch))]
    }
    bead([x, y + .06, z], .14, .11, .14, c.stem)
    // The three whorls open by different amounts. Their tips roll away
    // from the cup while the base stays anchored at the stem.
    for (let layer = 0; layer < 3; layer++) {
      for (let j = 0; j < 3; j++) {
        const angle = j * tau / 3 + layer * 1.02 + i * 1.96
        const height = .965 + .044 * layer + .085 * rand()
        patch(15, 15, 1, (u, v) => {
          const k = 2 * u - 1, edge = pow(abs(k), 2.55)
          const tip = pow(v, 3)
          const a = angle + k * (1.25 - .22 * tip) + .24 * v
          const h = height * v - (.235 * edge + .033 * sin(6 * k + i)) * tip
          const belly = (.39 - .064 * layer) * pow(sin(v * 2.23), .62)
          const r = .042 + belly * (1 - .22 * edge)
          const open = (.13 - .073 * layer) * pow(v, 4)
          const p = local(a, h - .084 * tip * (2 - layer), r + open)
          const bud = local(a, h, r * .83 - (.15 - .042 * layer) * tip)
          const glow = .09 + .57 * v + .14 * cos(k * 3.1) + .04 * layer
            + .31 * pow(v, 12) + .21 * pow(abs(k), 12) + .025 * sin(u * 41 + i)
          return [p, shade(c.tulips[tint], glow), bud]
        })
      }
    }
    for (let n = 0; n < 6; n++) {
      const a = n * tau / 6
      const end = local(a, .66 + .12 * rand(), .12)
      stem([x, y, z], end, .012, 0, 2)
      bead(end, .036, .06, .036, c.blossom, 5)
    }
  }

  function spray(x, y, z, side) {
    const base = [x * .44, -1, z * .4]
    const tip = [x, y, z]
    stem(base, tip, .014)
    for (let k = 0; k < 10; k++) {
      const foot = blend(base, tip, .62 + k * .04)
      const p = [foot[0] + (k % 2 ? 1 : -1) * (.05 + rand() * .25),
        foot[1] + .11 + .23 * rand(), foot[2] + .24 * rand()]
      stem(foot, p, .009, 0, 2)
      const r = .028 + .036 * rand()
      bead(p, r * .79, r * .76, r * .8, c.blossom, 5)
      if (k % 3 !== 0) {
        for (let n = 0; n < 5; n++) {
          const a = n * tau / 5 + k
          bead([p[0] + r * cos(a), p[1] + r * sin(a), p[2] + side * r * .3],
            r * .61, r * .57, r * .55, c.blossom, 4)
        }
      }
    }
  }

  function paper() {
    group = -1
    function fold(a) {
      return .065 * sin(9 * a) + .024 * sin(17 * a + .7) + .026 * cos(6 * a)
    }
    // Ivory cone with a low front opening and a high, scalloped back.
    patch(112, 15, 2, (u, v) => {
      const a = u * tau
      const r = (.35 + 1.89 * v) * (1 + fold(a) * .63)
      const y = -1.64 + v * (1.91 - 1.08 * cos(a) + .14 * cos(7 * a))
      return [[r * sin(a), y, r * .65 * cos(a)],
        shade(c.paper, .28 + .32 * v + fold(a) * 1.72)]
    })
    // Overlapping lapels. Narrow bands of gold trace the cut edges.
    for (const side of [-1, 1]) {
      for (let sheet = 0; sheet < 2; sheet++) {
        const panel = (u, v) => {
          const a = side * (-.52 + u * 2.54 + sheet * .5)
          const fan = .48 + v * (1.12 + .85 * Math.min(1, 1.9 * u))
          const r = fan * (1 + .3 * fold(a) - .056 * sheet)
          const h = .71 + 2.32 * pow(u, 1.2) + .09 * side + .33 * sheet
          const y = -1.64 + v * (h - 2.8 * Math.max(0, u - .81))
          const z = r * .716 * cos(a) + .064 * v * (side + 1) + .055 * v * (1 - u)
          const s = .24 + .51 * v + .12 * cos(12 * u + side) + .93 * fold(a)
          return [[r * sin(a), y, z], shade(c.paper, s + .14 * pow(u, 10))]
        }
        patch(48, 16, 2, panel)
        patch(48, 1, 0, (u, v) => {
          const p = panel(u, .997 + v * .009)[0]
          p[2] += .012
          return [p, gold]
        })
      }
    }
    // The cut paper fans out again below the gathered waist.
    patch(144, 16, 2, (u, v) => {
      const a = tau * u
      const r = (.37 + .56 * pow(v, 1.23)) * (1 + 1.6 * fold(a + .13 * v))
      const y = -1.55 - v * (1.48 + .12 * sin(5 * a) + .095 * cos(8 * a))
      return [[r * sin(a), y, .72 * r * cos(a)],
        shade(c.paper, .26 + .42 * v + 2.35 * fold(a + .13 * v))]
    })
  }

  function bow() {
    group = -2
    patch(68, 7, 3, (u, v) => {
      const a = u * tau, r = .51 - .036 * sin(v * PI)
      return [[r * sin(a), -1.79 + .31 * v + .036 * sin(2 * a), r * cos(a)],
        shade(c.ribbon, .28 + .39 * v)]
    })
    for (const s of [-1, 1]) {
      // Each free end twists along its length and finishes in a swallowtail.
      patch(12, 36, 3, (u, v) => {
        const k = 2 * u - 1
        const w = .14 + .059 * v
        const x = .13 + .97 * v + .14 * sin(1.76 * tau * v)
        const y = -1.66 - v * (1.22 + s * .13) + .142 * (1 - abs(k)) * pow(v, 9)
        return [[s * (x + w * k), y + k * .063, .59 + .12 * sin(v * 8) + k * .084 * cos(v * 7)],
          shade(c.ribbon, .49 + .23 * sin(v * 12 + .53 * k) + .18 * k)]
      })
      // A curved strip doubles back on itself, leaving a dark opening.
      patch(14, 52, 3, (u, v) => {
        const k = 2 * u - 1
        const arc = pow(sin(PI * v), .82)
        const x = .045 + 1.09 * arc + .082 * k * sin(v * tau - .32)
        const y = -1.64 + (.264 + s * .048) * arc - .149 * sin(v * tau) +
          (.093 + .158 * arc) * k
        const z = .61 + .32 * sin(v * tau) - .08 * k * k + .085 * arc
        return [[s * x, y, z], shade(c.ribbon,
          .32 + .24 * arc + .14 * sin(v * tau) + .18 * k + .15 * sin(v * 16 + 1.3))]
      })
    }
    bead([0, -1.63, .78], .239, .205, .2, c.ribbon, 22)
    bead([-.065, -1.58, .955], .042, .044, .025, c.blossom)
  }

  paper()
  flowers.forEach(tulip)
  group = 12
  for (const s of [-1, 1]) {
    leaf([s * .36, -.98, -.22], [s * 2.51, 1.56, -.34], .24, s * .26, .63 * s)
    leaf([s * .25, -1, -.37], [s * 1.92, 2.4, -.6], .2, -s * .16, -s * .53)
    leaf([s * .23, -.92, .41], [s * 1.08, 1.46, 1.09], .146, s * .06, .55)
    leaf([s * .19, -.96, .3], [s * 2.25, .77, .65], .19, s * .17, -s * .6)
    spray(s * 2.22, .83, .5, s)
    spray(s * 1.66, 1.89, -.19, s)
    spray(s * .61, 2.19, -.46, s)
    spray(s * .99, .9, 1.03, s)
  }
  spray(.02, .67, 1.28, 1)
  bow()
  return { position, tone, closed, meta, index, coarse }
}
