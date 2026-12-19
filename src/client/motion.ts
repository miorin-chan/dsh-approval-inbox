type Point = { x: number, y: number }
type Size = { width: number, height: number }
type Trigger = { clientX: number, clientY: number, detail: number }

const edge = 10
const safeRadius = 22
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

// Long translations can place Allow under a central tap even after shifting the bar vertically.
// Stack only if Reject cannot cover the part of the bar nearest to that tap.
export function needsStack(width: number, x: number, barWidth: number, rejectWidth: number) {
  return barWidth > width - 2 * edge || barWidth - rejectWidth > Math.max(x, width - x) - edge
}

/** Compute the available space before measuring the details at their final width. */
export function placeReview(view: Size, origin: Point, bar: Size, stacked = false) {
  const right = view.width - edge
  const bottom = view.height - edge
  const x = clamp(origin.x, edge, right)
  const y = clamp(origin.y, edge, bottom)
  const gap = view.width < 768 ? 26 : 24
  const reverse = right - x < bar.width + safeRadius && x - edge > right - x
  const barX = clamp(reverse ? x - gap - bar.width : x + gap, edge, right - bar.width)
  const tight = stacked || (reverse ? x - barX - bar.width : barX - x) < safeRadius
  const barAbove = tight && (y + 24 + bar.height > bottom || y < view.height / 2 && y >= edge + 24 + bar.height)
  const barY = tight ? (barAbove ? y - 24 - bar.height : y + 24) : clamp(y - bar.height / 2, edge, bottom - bar.height)

  const upper = Math.min(barY - 8, y - 28)
  const lower = Math.max(barY + bar.height + 8, y + 28)
  const above = upper - edge
  const below = bottom - lower
  const beside = Math.max(x + 24, barX + bar.width + 10)
  const side = Math.max(above, below) < 222 && right - beside >= 290
  const down = !side && above < 220 && below > above
  const left = side ? beside : edge
  const maxHeight = Math.max(0, side ? bottom - edge : down ? below : above)
  return {
    actions: { left: barX, top: barY, reverse, tight, columnReverse: stacked && barAbove },
    panel: {
      left, width: Math.min(452, right - left), maxHeight, down,
      top: (height: number) => side ? clamp(y - height + bar.height / 2, edge, bottom - height)
        : down ? lower : upper - height,
    },
  }
}

export function createMotion(row: HTMLButtonElement, event: Trigger, panel: HTMLElement, actions: HTMLElement) {
  const doc = panel.ownerDocument
  const win = doc.defaultView!
  const start = row.getBoundingClientRect()
  const pointer = event.detail > 0
  const dx = pointer ? event.clientX - start.left : start.width / 2
  const dy = pointer ? event.clientY - start.top : start.height / 2
  let origin = { x: start.left + dx, y: start.top + dy }
  let down = false
  let reverse = false
  let disposed = false
  const animations = new Map<HTMLElement, Animation>()

  function position() {
    if (disposed) return
    const rect = row.getBoundingClientRect()
    if (rect.width && rect.height) {
      origin = {
        x: rect.left + (pointer ? clamp(dx, 0, rect.width) : rect.width / 2),
        y: rect.top + (pointer ? clamp(dy, 0, rect.height) : rect.height / 2),
      }
    }
    const view = { width: doc.documentElement.clientWidth, height: doc.documentElement.clientHeight }
    actions.style.flexDirection = ''
    actions.style.maxWidth = ''
    const reject = actions.firstElementChild as HTMLElement | null
    const stacked = needsStack(view.width, origin.x, actions.offsetWidth, reject?.offsetWidth ?? actions.offsetWidth)
    if (stacked) {
      actions.style.maxWidth = `${view.width - 2 * edge}px`
      actions.style.flexDirection = 'column'
    }
    const width = actions.offsetWidth
    const layout = placeReview(view, origin, { width, height: actions.offsetHeight }, stacked)
    const bar = layout.actions
    const detail = layout.panel
    down = detail.down
    reverse = bar.reverse
    actions.classList.toggle('reverse', reverse)
    if (bar.columnReverse) actions.style.flexDirection = 'column-reverse'
    actions.style.left = `${bar.left}px`
    actions.style.top = `${bar.top}px`
    const cut = reverse ? rect.right - bar.left - width : bar.left - rect.left
    const fade = bar.tight || cut >= rect.width + 8 ? 'none'
      : `linear-gradient(to ${reverse ? 'left' : 'right'}, black ${cut - 30}px, transparent ${cut - 4}px)`
    row.style.setProperty('--fade', fade)
    panel.classList.toggle('short', detail.maxHeight < 212)
    panel.style.left = `${detail.left}px`
    panel.style.width = `${detail.width}px`
    panel.style.maxHeight = `${detail.maxHeight}px`
    panel.style.top = `${detail.top(panel.offsetHeight)}px`
  }

  function cancel() {
    for (const animation of animations.values()) animation.cancel()
    animations.clear()
  }

  async function play(closing: boolean) {
    if (disposed || !pointer || doc.hidden || win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      cancel()
      return
    }
    const options: KeyframeAnimationOptions = closing
      ? { duration: 110, easing: 'cubic-bezier(.34,0,.36,1)', fill: 'forwards' }
      : { duration: 140, easing: 'cubic-bezier(.18,.79,.22,1)' }
    function slide(el: HTMLElement, transform: string, clip: string) {
      const folded = { transform, clipPath: `inset(${clip} round 16px)`, opacity: 0 }
      const full: Keyframe = { transform: 'translate(0px, 0px)', clipPath: 'inset(0% 0% 0% 0% round 16px)', opacity: 1 }
      const previous = animations.get(el)
      // Sample before cancelling so a dismissal during opening reverses from the visible frame.
      if (previous && previous.playState !== 'finished') {
        const style = win.getComputedStyle(el)
        full.transform = style.transform
        full.opacity = style.opacity
        if (style.clipPath !== 'none') full.clipPath = style.clipPath
      }
      previous?.cancel()
      const hold = { opacity: full.opacity, offset: .58 }
      const animation = el.animate(closing ? [full, hold, folded] : [folded, full], options)
      animations.set(el, animation)
      return animation.finished
    }
    await Promise.allSettled([
      slide(panel, `translateY(${down ? -24 : 24}px)`, down ? '0% 0% 90% 0%' : '90% 0% 0% 0%'),
      slide(actions, `translateX(${reverse ? 16 : -16}px)`, reverse ? '0% 0% 0% 93%' : '0% 93% 0% 0%'),
    ])
  }

  function dispose() {
    if (disposed) return
    disposed = true
    cancel()
    row.style.removeProperty('--fade')
    panel.classList.remove('short')
    actions.classList.remove('reverse')
    for (const key of ['top', 'left', 'width', 'max-height']) panel.style.removeProperty(key)
    for (const key of ['top', 'left', 'max-width', 'flex-direction']) actions.style.removeProperty(key)
  }

  return {
    position, play, dispose,
    insideOrigin: (x: number, y: number) => Math.hypot(x - origin.x, y - origin.y) <= safeRadius,
  }
}
