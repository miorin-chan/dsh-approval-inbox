import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMotion, needsStack, placeReview } from '../src/client/motion.ts'

const desktop = { width: 1280, height: 800 }
const buttons = { width: 164, height: 46 }

test('desktop opens above the row with stable controls when the details grow', () => {
  const origin = { x: 140, y: 604 }
  const { actions, panel } = placeReview(desktop, origin, buttons)
  assert.equal(actions.reverse, false)
  assert.equal(actions.left + 5 - origin.x, 29)
  assert.equal(actions.left + 5 + 60 + 6 - origin.x, 95)
  assert.equal(actions.top + buttons.height / 2, origin.y)
  assert.equal(panel.width, 452)
  for (const height of [190, 300, panel.maxHeight]) {
    assert.equal(panel.top(height) + height, actions.top - 8)
  }
})

test('short screens use the free side or the area below the launch point', () => {
  const origin = { x: 90, y: 164 }
  const wide = placeReview({ width: 740, height: 320 }, origin, buttons)
  assert.ok(wide.panel.left > wide.actions.left + buttons.width)
  assert.equal(wide.panel.maxHeight, 300)
  const narrow = placeReview({ width: 375, height: 550 }, origin, buttons)
  assert.ok(narrow.panel.down)
  assert.ok(narrow.panel.top(180) > narrow.actions.top + buttons.height)
})

test('long translations stack only when horizontal placement would put Allow closer', () => {
  assert.equal(needsStack(320, 160, 152, 54), false)
  assert.equal(needsStack(320, 160, 268, 80), true)
  assert.equal(needsStack(320, 30, 268, 80), false)
  assert.equal(needsStack(320, 30, 310, 100), true)
})

test('edge, center and mirrored taps keep both surfaces clear and Reject nearer', () => {
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [568, 320], [740, 390], [768, 640], [1440, 900]]) {
    for (const x of [10, 20, 92, 137, 160, 188, 260, width / 2, width - 10]) {
      for (const y of [10, 120, height / 2, height - 136, height - 10]) {
        for (const [reject, allow] of [[54, 82], [80, 172], [100, 198]]) {
          const natural = reject + allow + 16
          const stacked = needsStack(width, x, natural, reject)
          const bar = stacked ? { width: allow + 10, height: 100 } : { width: natural, height: 52 }
          const { panel, actions } = placeReview({ width, height }, { x, y }, bar, stacked)
          const left = actions.left, top = actions.top, right = left + bar.width, bottom = top + bar.height
          assert.ok(left >= 10 && top >= 10 && right <= width - 10 && bottom <= height - 10)
          const distance = (l: number, t: number, r: number, b: number) =>
            Math.hypot(Math.max(0, l - x, x - r), Math.max(0, t - y, y - b))
          function buttonDistance(size: number, last: boolean) {
            const buttonWidth = stacked ? bar.width - 10 : size
            const l = !stacked && last ? right - buttonWidth - 5 : left + 5
            const t = stacked && last ? bottom - 47 : top + 5
            return distance(l, t, l + buttonWidth, t + 42)
          }
          const reversed = stacked ? actions.columnReverse : actions.reverse
          const rejectDistance = buttonDistance(reject, reversed)
          const allowDistance = buttonDistance(allow, !reversed)
          assert.ok(rejectDistance > 22 && rejectDistance < allowDistance, JSON.stringify({ width, height, x, y, bar, actions }))
          const panelTop = panel.top(panel.maxHeight), panelBottom = panelTop + panel.maxHeight
          assert.ok(panel.left >= 10 && panel.left + panel.width <= width - 10)
          assert.ok(panelTop >= 10 && panelBottom <= height - 10)
          assert.ok(distance(panel.left, panelTop, panel.left + panel.width, panelBottom) > 22)
          assert.ok(panel.left >= right + 8 || panelBottom <= top - 8 || panelTop >= bottom + 8)
        }
      }
    }
  }
})

test('keyboard activation uses the row center, and reduced motion skips animation', async () => {
  const row = { getBoundingClientRect: () => ({ left: 10, top: 580, width: 260, height: 44 }) } as HTMLButtonElement
  let reduced = false
  const surface = { ownerDocument: { defaultView: { matchMedia: () => ({ matches: reduced }) } } } as unknown as HTMLElement
  const keyboard = createMotion(row, { detail: 0, clientX: 0, clientY: 0 }, surface, surface)
  assert.ok(keyboard.insideOrigin(140, 602))
  assert.ok(keyboard.insideOrigin(162, 602))
  assert.ok(!keyboard.insideOrigin(163, 602))
  await keyboard.play(false)
  reduced = true
  const pointer = createMotion(row, { detail: 1, clientX: 42, clientY: 588 }, surface, surface)
  assert.ok(pointer.insideOrigin(42, 588))
  assert.ok(!pointer.insideOrigin(140, 602))
  await pointer.play(true)
})

test('closing interrupts both opening animations at their visible frame, disposal settles both promises', async () => {
  const frame = { transform: 'matrix(1,0,0,1,0,12)', opacity: '0.5', clipPath: 'inset(45% 0 0 0)' }
  const view = { matchMedia: () => ({ matches: false }), getComputedStyle: () => frame }
  const calls: { frames: Keyframe[], duration: number }[] = []
  let cancellations = 0
  const style = { removeProperty() {} }
  const row = { style, getBoundingClientRect: () => ({ left: 10, top: 550 }) } as unknown as HTMLButtonElement
  const element = {
    ownerDocument: { defaultView: view }, style, classList: { remove() {} },
    animate(frames: Keyframe[], options: KeyframeAnimationOptions) {
      calls.push({ frames, duration: Number(options.duration) })
      let cancel!: () => void
      const finished = new Promise<void>((_, reject) => {
        cancel = () => { cancellations++; reject(new Error('cancelled')) }
      })
      return { finished, cancel, playState: 'running' }
    },
  }
  const motion = createMotion(row, { detail: 1, clientX: 130, clientY: 572 },
    element as unknown as HTMLElement, { ...element } as unknown as HTMLElement)
  const opening = motion.play(false)
  const closing = motion.play(true)
  assert.deepEqual(calls.map(call => call.duration), [140, 140, 110, 110])
  assert.deepEqual(calls[2].frames[0], frame)
  assert.deepEqual(calls[3].frames[0], frame)
  assert.equal(calls[2].frames.at(-1)?.transform, 'translateY(24px)')
  assert.equal(calls[3].frames.at(-1)?.transform, 'translateX(-16px)')
  assert.equal(cancellations, 2)
  motion.dispose()
  motion.dispose()
  assert.equal(cancellations, 4)
  await Promise.all([opening, closing])
})
