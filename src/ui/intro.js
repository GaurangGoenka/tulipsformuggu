import { config } from '../config.js'

const intro = document.querySelector('#intro')
const line = intro.querySelector('p')
const letters = Array.from(config.introText)
line.setAttribute('aria-label', config.introText)
const pieces = letters.map(letter => {
  const span = document.createElement('span')
  span.textContent = letter
  span.setAttribute('aria-hidden', 'true')
  line.append(span)
  return span
})

export function timings(reduced) {
  const t = config.timings
  return reduced ? { ...t, ...t.reduced } : t
}

// One clock drives the entire reveal, including replay. No pending timeouts.
export function writeIntro(elapsed, t) {
  const end = t.typeMs + t.holdMs + t.fadeMs
  intro.hidden = elapsed >= end
  if (!intro.hidden) {
    const progress = t.typeMs ? Math.min(1, elapsed / t.typeMs) : 1
    for (let i = 0; i < pieces.length; i++) {
      const opacity = progress * (pieces.length + 2) - i
      pieces[i].style.opacity = Math.max(0, Math.min(1, opacity / 3))
    }
    intro.style.opacity = Math.min(1, (end - elapsed) / Math.max(1, t.fadeMs))
  }
  return elapsed - end
}
