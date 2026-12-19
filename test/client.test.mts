import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createInbox, callArguments, operation } from '../src/client/inbox.ts'

let registration
globalThis.window = { __ModuleLoader__: { load(entry) { registration = entry } } }
await import('../client.js')
assert.equal(registration.id, '@miorin/dsh-approval-inbox')
const plugin = registration.factory(createRequire(import.meta.url))

function fixture() {
  let map = new Map()
  const listeners = new Set()
  const source = {
    getSnapshot: () => map,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  }
  const answers = []
  function publish(...entries) {
    map = new Map(entries.map(p => [p.sessionId, p]))
    for (const notify of listeners) notify()
  }
  const request = (sessionId = 'a') => ({
    kind: 'approval', key: 'reusable', sessionId, callId: 'call', toolName: 'bash', answerable: true,
    async answer(choice) { this.answerable = false; answers.push([this, choice]); publish() },
  })
  return { source, listeners, answers, publish, request }
}

test('only registers UI contributions, with full locale coverage and symmetric disposal', () => {
  const { source, listeners, request } = fixture()
  const effects = [], slots = new Map(), locales = new Map()
  assert.deepEqual(plugin.inject, ['locale', 'slots', 'sessions', 'uiSession', 'uiWorkspace', 'layout'])
  plugin.apply({
    uiSession: { pendingInteractions: source },
    effect(install) { effects.push(install()) },
    locale: { register(ns, labels) { locales.set(ns, labels); return () => locales.delete(ns) } },
    slots: {
      inject: (_, install) => install(),
      register(opts, render) { slots.set(opts.name, { opts, render }); return () => slots.delete(opts.name) },
    },
  })
  const labels = locales.get('dsh-approval-inbox')
  assert.equal(Object.keys(labels).length, 8)
  for (const locale of Object.values(labels)) assert.deepEqual(Object.keys(locale).sort(), Object.keys(labels.en).sort())
  assert.equal(slots.get('sidebar.footer.action').opts.order, 90)
  const { select } = slots.get('conversation.composer').opts
  const p = request()
  assert.equal(select({ pendingInteraction: p }), p)
  assert.equal(select({ pendingInteraction: { kind: 'question' } }), null)
  assert.equal(select({}), null)
  assert.equal(listeners.size, 1)
  for (const dispose of effects.reverse()) dispose()
  assert.equal(slots.size + locales.size + listeners.size, 0)
})

test('only answerable approvals appear, retaining order and identity across map replacement', () => {
  const f = fixture(), a = f.request(), b = f.request('b')
  f.publish(a, b, { ...f.request('c'), kind: 'question' }, { ...f.request('d'), answerable: false })
  const inbox = createInbox(f.source)
  const first = inbox.getSnapshot()
  assert.deepEqual(first.map(row => row.request), [a, b])
  f.publish(b, a)
  assert.deepEqual(inbox.getSnapshot(), first)
  inbox.dispose()
  assert.deepEqual(f.answers, [])
})

test('a stale or dismissed review cannot answer a replacement, even with identical key and session', async () => {
  const f = fixture(), old = f.request(), fresh = f.request(), inbox = createInbox(f.source)
  f.publish(old)
  const release = inbox.hold(old)
  inbox.showNative(old, true)
  assert.equal(inbox.nativeOpen(old), true)
  f.publish(fresh)
  assert.equal(inbox.nativeOpen(fresh), false)
  assert.equal(await inbox.answer(old, 'allowed-once'), false)
  assert.equal(await inbox.answer(fresh, 'allowed-once'), false)
  release()
  assert.equal(inbox.getSnapshot().length, 1)
  assert.equal(inbox.getSnapshot()[0].request, fresh)
  inbox.hold(fresh)
  assert.equal(await inbox.answer(fresh, 'always'), false)
  fresh.answerable = false
  assert.equal(await inbox.answer(fresh, 'rejected'), false)
  inbox.dispose()
  assert.deepEqual(f.answers, [])
})

for (const choice of ['allowed-once', 'rejected']) {
  test(`${choice} holds the row until close and defers receipt expiry during the next review`, async t => {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 42 })
    const f = fixture(), p = f.request(), inbox = createInbox(f.source)
    f.publish(p)
    const release = inbox.hold(p)
    const submitted = inbox.answer(p, choice)
    assert.equal(await inbox.answer(p, choice), false)
    assert.equal(await submitted, true)
    assert.equal(inbox.getSnapshot()[0].receipt, undefined)
    inbox.receipt(p, choice)
    release()
    assert.equal(inbox.getSnapshot()[0].receipt, choice)
    const other = f.request('b')
    f.publish(other)
    const close = inbox.hold(other)
    t.mock.timers.tick(1301)
    assert.equal(inbox.getSnapshot().length, 2)
    close()
    assert.equal(inbox.getSnapshot()[0].request, other)
    assert.deepEqual(f.answers, [[p, choice]])
    inbox.dispose()
  })
}

test('a failed attempt never records success and can only retry while still live', async () => {
  const f = fixture(), p = f.request(), inbox = createInbox(f.source)
  let attempts = 0
  p.answer = async () => { attempts++; throw Error('transport closed') }
  f.publish(p)
  inbox.hold(p)
  const pending = inbox.answer(p, 'allowed-once')
  assert.equal(await inbox.answer(p, 'rejected'), false)
  assert.equal(await pending, false)
  assert.equal(attempts, 1)
  assert.equal(inbox.getSnapshot()[0].receipt, undefined)
  await inbox.answer(p, 'rejected')
  assert.equal(attempts, 2)
  inbox.dispose()
  assert.equal(await inbox.answer(p, 'rejected'), false)
})

test('raw arguments require the same tool and call id, including malformed and absent input', () => {
  const p = fixture().request()
  const args = JSON.stringify({ command: 'printf hello' })
  const history = { entries: [{ event: { type: 'tool/call', data: { name: 'bash', callId: 'call', arguments: args } } }] }
  assert.equal(callArguments(p, history), args)
  assert.equal(callArguments({ ...p, callId: 'other' }, history), undefined)
  assert.equal(callArguments({ ...p, toolName: 'other' }, history), undefined)
  assert.equal(callArguments(p), undefined)
  assert.equal(operation(p, args), 'printf hello')
  assert.equal(operation({ ...p, toolName: 'terminal_send' }, '{"text":"hello"}'), 'hello')
  assert.equal(operation(p, '{bad json'), '{bad json')
  assert.equal(operation(p), undefined)
})
