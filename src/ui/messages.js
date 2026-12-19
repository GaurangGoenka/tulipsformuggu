import { config } from '../config.js'

const $ = selector => document.querySelector(selector)
export const replay = $('#replay')
const words = $('#words')
const card = $('#card')
const header = $('header')
const palette = config.colours
const root = document.documentElement
for (const [name, value] of Object.entries(palette)) {
  if (typeof value === 'string') root.style.setProperty('--' + name, value)
}
document.title = config.titleText
$('meta[name="theme-color"]').content = palette.background
replay.title = config.replayLabel
replay.setAttribute('aria-label', config.replayLabel)
$('#bouquet').setAttribute('aria-label', config.sceneLabel)

// Accent the final word (the name) but keep a single editable title.
const split = config.titleText.trim().lastIndexOf(' ') + 1
$('#greeting').textContent = config.titleText.slice(0, split)
$('em').textContent = config.titleText.slice(split)
$('#card p').textContent = config.bottomMessage.replace('. ', '.\n')

// Build each line once. The moving text stays in screen space at every angle.
const phrases = config.petalMessages.map(message => {
  const line = document.createElement('span')
  line.className = 'line'
  line.setAttribute('aria-label', message)
  Array.from(message).forEach((letter, i) => {
    const ch = document.createElement('span')
    ch.textContent = letter === ' ' ? '\u00a0' : letter
    ch.style.animationDelay = -i * 105 + 'ms'
    ch.setAttribute('aria-hidden', 'true')
    line.append(ch)
  })
  return line
})

let last = -1
export function resetMessages(t) {
  last = -1
  header.classList.remove('show')
  card.classList.remove('show')
  card.setAttribute('aria-hidden', 'true')
  words.replaceChildren()
  $('.phrase').classList.remove('show')
  replay.hidden = true
  root.style.setProperty('--title-time', t.titleMs + 'ms')
  root.style.setProperty('--card-time', t.cardPopMs + 'ms')
  root.style.setProperty('--wave-time', t.shimmerMs + 'ms')
}

export function updateMessages(ms, t, reduced) {
  if (last < 0) {
    header.classList.add('show')
    $('.phrase').classList.add('show')
    replay.hidden = false
  }
  const cycle = ms / t.messageMs
  const index = Math.floor(cycle) % phrases.length
  if (index !== last) {
    words.replaceChildren(phrases[index])
    last = index
  }
  const phase = cycle % 1
  words.style.opacity = reduced ? 1 : Math.min(1, phase * 8, (1 - phase) * 8)
  if (ms >= t.cardDelayMs && !card.classList.contains('show')) {
    card.removeAttribute('aria-hidden')
    card.classList.add('show')
  }
  return index
}
