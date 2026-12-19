import { config } from '../config.js'

const tau = Math.PI * 2
const c = config.colours

// Cache the soft gradients and silhouettes. The animation loop only draws sprites.
function sprite(size, draw) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = size
  const pen = tile.getContext('2d')
  pen.translate(size / 2, size / 2)
  pen.scale(size / 2, size / 2)
  draw(pen)
  return tile
}

function glow(colour, size) {
  return sprite(size, pen => {
    const light = pen.createRadialGradient(0, 0, 0, 0, 0, 1)
    light.addColorStop(0, colour)
    light.addColorStop(.36, colour + '73')
    light.addColorStop(1, colour + '00')
    pen.fillStyle = light
    pen.fillRect(-1, -1, 2, 2)
  })
}

function petal(ramp) {
  return sprite(80, pen => {
    const fill = pen.createLinearGradient(-.65, .58, .39, -.64)
    fill.addColorStop(0, ramp[0])
    fill.addColorStop(.65, ramp[1])
    fill.addColorStop(1, ramp[2])
    pen.fillStyle = fill
    pen.beginPath()
    pen.moveTo(-.82, .55)
    pen.bezierCurveTo(-.78, -.49, -.07, -.95, .8, -.51)
    pen.bezierCurveTo(.63, .44, .11, .71, -.82, .55)
    pen.fill()
  })
}

export function createPetals(canvas) {
  const ctx = canvas.getContext('2d')
  const haze = glow(c.halo, 384), amber = glow(c.sunset, 384)
  const light = glow(c.gold, 40)
  const pink = c.tulips.map(petal)
  const spark = sprite(64, pen => {
    pen.drawImage(light, -1, -1, 2, 2)
    pen.fillStyle = c.ink
    pen.beginPath()
    pen.moveTo(0, -1)
    for (let j = 0; j < 4; j++) {
      pen.quadraticCurveTo(.06, -.06, 1, 0)
      pen.rotate(Math.PI / 2)
    }
    pen.fill()
  })
  const dots = Array.from({ length: 154 }, (_, i) => ({
    x: Math.random(), y: Math.random(), w: 2 + Math.random() ** 3 * 10,
    phase: i * 1.62, speed: .008 + Math.random() * .018,
  }))
  const falling = Array.from({ length: 20 }, (_, i) => ({
    x: Math.random(), y: Math.random(), speed: .033 + Math.random() * .037,
    w: 10 + 21 * Math.random(), phase: i * 4.29, image: pink[i % pink.length],
  }))
  let width, height, scale, count, leaves

  return {
    resize(low) {
      width = canvas.clientWidth
      height = canvas.clientHeight
      scale = Math.min(window.devicePixelRatio || 1, low ? 1 : 1.5)
      canvas.width = Math.round(width * scale)
      canvas.height = Math.round(height * scale)
      count = Math.min(dots.length, Math.round(width * height / (low ? 7800 : 3200)))
      leaves = Math.min(falling.length, low ? 6 : Math.ceil(width / 42))
    },
    draw(seconds, reduced) {
      const t = reduced ? 0 : seconds
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const diameter = Math.min(height * .96, width * 1.64)
      ctx.globalAlpha = .19
      ctx.drawImage(haze, width / 2 - diameter * .5, height * .45 - diameter * .5, diameter, diameter)
      ctx.globalAlpha = .12
      ctx.drawImage(amber, width / 2 - .58 * diameter, height * .43 - .36 * diameter,
        diameter * .72, diameter * .72)
      for (let i = 0; i < count; i++) {
        const p = dots[i]
        const x = p.x * width + Math.sin(p.phase + .35 * t) * 19
        const y = (1 - (p.y + p.speed * t) % 1) * height
        const shine = .5 + .5 * Math.cos(p.phase + t * 1.3)
        const star = i % 10 === 0
        const size = star ? 9 + 11 * shine : p.w
        ctx.globalAlpha = .24 + shine * .72
        ctx.drawImage(star ? spark : light, x - size / 2, y - size / 2, size, size)
      }
      for (let i = 0; i < leaves; i++) {
        const p = falling[i]
        const a = p.phase + .76 * t
        const x = p.x * width + 33 * Math.sin(a)
        const y = (p.y + t * p.speed) % 1 * (height + 60) - 30
        ctx.globalAlpha = .26 + .31 * (p.w / 31)
        ctx.setTransform(scale, 0, 0, scale, scale * x, scale * y)
        ctx.rotate(.77 * a + .42 * Math.sin(2 * a))
        ctx.scale(.36 + .64 * Math.abs(Math.cos(a)), 1)
        ctx.drawImage(p.image, -p.w / 2, -p.w / 2, p.w, p.w)
      }
      ctx.globalAlpha = 1
    },
  }
}
