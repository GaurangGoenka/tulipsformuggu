import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import './styles.css'
import { softwareRenderer } from './scene/software.js'
import { createBouquet } from './scene/bouquet.js'
import { createPetals } from './scene/petals.js'
import { config } from './config.js'
import { timings, writeIntro } from './ui/intro.js'
import { replay, resetMessages, updateMessages } from './ui/messages.js'

const stage = document.querySelector('#stage')
const canvas = document.querySelector('#bouquet')
const sky = document.querySelector('#petals')
const petals = createPetals(sky)
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(34, 1, .1, 50)
const controls = new OrbitControls(camera, canvas)
controls.enableDamping = true
controls.dampingFactor = .091
controls.minDistance = 8
controls.maxDistance = 17
controls.minPolarAngle = Math.PI * .19
controls.maxPolarAngle = Math.PI * .76
controls.maxTargetRadius = .68
controls.rotateSpeed = .65
controls.zoomSpeed = .72
controls.panSpeed = .65
controls.touches.TWO = THREE.TOUCH.DOLLY_PAN
const bouquet = createBouquet()
scene.add(bouquet.mesh)
const media = matchMedia('(prefers-reduced-motion: reduce)')
let reduced, t, start, previous, lastInput, visible, live, touching
let skyDirty = true
let lastSceneMessage = -1
let dirty = true
controls.addEventListener('change', () => { dirty = true })
let low = false
let frames = 0, sampleTime = 0, slow = 0, rotationClock = 0
let renderer
const context = canvas.getContext('webgl2', { antialias: true, alpha: true })
if (context) {
  renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setClearColor(0, 0)
} else {
  // Keep the same interactive geometry on devices without WebGL 2.
  renderer = softwareRenderer(canvas, bouquet)
  simplify()
}

function resize() {
  const width = Math.max(1, stage.clientWidth)
  const height = Math.max(1, stage.clientHeight)
  const ratio = Math.min(window.devicePixelRatio || 1, low ? 1 : 2)
  camera.aspect = width / height
  // Fit the complete bouquet in the reserved stage at the home distance.
  const viewHeight = Math.max(7.25, 5.8 / camera.aspect)
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(viewHeight / 24))
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(ratio)
  renderer.setSize(width, height, false)
  bouquet.resize(ratio)
  petals.resize(low)
  dirty = skyDirty = true
}

function simplify() {
  low = true
  bouquet.simplify()
  resize()
}

function restart() {
  reduced = media.matches
  t = timings(reduced)
  visible = live = touching = false
  frames = slow = rotationClock = sampleTime = 0
  start = previous = lastInput = performance.now()
  stage.classList.remove('live')
  stage.style.opacity = sky.style.opacity = '0'
  controls.enabled = controls.autoRotate = false
  // Flush any remaining momentum before returning to the home pose.
  controls.enableDamping = false
  controls.update()
  controls.target.set(0, 0, 0)
  camera.position.set(0, 12 * Math.sin(.135), 12 * Math.cos(.135))
  controls.update()
  controls.enableDamping = true
  dirty = skyDirty = true
  resetMessages(t)
  writeIntro(0, t)
}

function onStart() {
  touching = true
  controls.autoRotate = false
  lastInput = performance.now()
}
function onEnd() {
  touching = false
  lastInput = performance.now()
}
controls.addEventListener('start', onStart)
controls.addEventListener('end', onEnd)
// A stationary fingertip must also pause the orbit.
canvas.addEventListener('pointerdown', onStart)
canvas.addEventListener('pointerup', onEnd)
canvas.addEventListener('pointercancel', onEnd)
window.addEventListener('blur', onEnd)
replay.addEventListener('click', restart)
media.addEventListener('change', restart)
new ResizeObserver(resize).observe(stage)
window.addEventListener('resize', resize)

function frame(now) {
  requestAnimationFrame(frame)
  const interval = now - previous
  const dt = Math.min(Math.max(interval, 0), 80) / 1000
  previous = now
  const elapsed = now - start
  const ms = visible ? elapsed - t.typeMs - t.holdMs - t.fadeMs : writeIntro(elapsed, t)
  if (ms < 0) return
  visible = true
  const progress = Math.min(1, ms / t.bouquetMs)
  const opacity = Math.min(1, progress * (reduced ? 1 : 7))
  if (!live) stage.style.opacity = sky.style.opacity = opacity

  let message = 0
  if (progress === 1) {
    if (!live) {
      live = true
      controls.enabled = true
      stage.classList.add('live')
      lastInput = now - t.idleMs
    }
    message = updateMessages(ms - t.bouquetMs, t, reduced)
    controls.autoRotate = !reduced && !touching && now - lastInput >= t.idleMs
    // A gentle reversing orbit keeps the bow in view until the visitor drags.
    if (controls.autoRotate) rotationClock += dt
    controls.autoRotateSpeed = 60000 / t.turnMs * Math.cos(rotationClock * .117)
    controls.update(dt)
  }
  if (!reduced || skyDirty) {
    petals.draw(ms / 1000, reduced)
    skyDirty = false
  }
  if (!reduced || dirty || !live || message !== lastSceneMessage) {
    bouquet.update(progress, ms, message, reduced, t)
    if (renderer.render(scene, camera) !== false) {
      dirty = false
      lastSceneMessage = message
    }
  }

  // Two sustained slow samples, excluding shader startup and background tabs.
  if (!low && ms > 550 && interval > 0 && interval < 400 && !document.hidden) {
    frames++
    sampleTime += interval
    if (sampleTime >= 1100) {
      slow = 1000 * frames / sampleTime < 43 ? slow + 1 : 0
      if (slow >= 2) simplify()
      frames = sampleTime = 0
    }
  }
}

let hiddenAt = 0
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = performance.now()
  else if (hiddenAt) {
    previous = performance.now()
    start += previous - hiddenAt
    hiddenAt = 0
  }
})

resize()
restart()
requestAnimationFrame(frame)
