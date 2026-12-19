import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createInbox, callArguments, operation } from '../src/client/inbox.ts'

let registration: { id: string, factory: (req: (id: string) => unknown) => Record<string, unknown> }
globalThis.window = { __ModuleLoader__: { load(entry) { registration = entry } } }
await import('../client.js')
assert.equal(registration.id, '@miorin/dsh-approval-inbox')
const req = createRequire(import.meta.url)
const plugin = registration.factory(id => {
  assert.ok(!id.startsWith('@miorin/'), `development library was not bundled: ${id}`)
  if (id !== '@deepseek-ai/dsh-client-ui-primitives') return req(id)
  return { StateDot: () => null }
})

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

function mountPlugin(t, conditional = true, initiallySuppressed = false) {
  const f = fixture()
  const { source, listeners } = f
  const effects = [], hubEffects = [], slots = new Map(), locales = new Map()
  const actions = []
  const registeredSources = new Map()
  const sessionListeners = new Set()
  const localeListeners = new Set()
  let injectCallback
  assert.deepEqual(plugin.inject, ['locale', 'slots', 'sessions', 'workspaces', 'uiSession', 'uiWorkspace'])
  plugin.apply({
    uiSession: { pendingInteractions: source },
    sessions: {
      list: {
        getSnapshot: () => ({ byId: { a: { displayTitle: 'Alpha' } } }),
        subscribe(fn) { sessionListeners.add(fn); return () => sessionListeners.delete(fn) },
      },
    },
    workspaces: {
      list: {
        getSnapshot: () => ({ items: [{ title: 'Workspace', sessionIds: ['a'] }] }),
        subscribe: () => () => {},
      },
    },
    uiWorkspace: { openSession(id) { actions.push(['open', id]) } },
    effect(install) { effects.push(install()) },
    inject(names, cb) {
      assert.deepEqual(names, ['sidebarActivityHub'])
      injectCallback = cb
    },
    locale: {
      register(ns, labels) { locales.set(ns, labels); return () => locales.delete(ns) },
      bind(ns) { return key => locales.get(ns)?.zh?.[key] ?? key },
      resolveText: text => typeof text === 'string' ? text : text.zh ?? text.en ?? '',
      getSnapshot: () => ({ active: 'zh', revision: 1 }),
      subscribe(fn) { localeListeners.add(fn); return () => localeListeners.delete(fn) },
    },
    slots: {
      inject: (_, install) => install(),
      register(opts, render) { slots.set(opts.name, { opts, render }); return () => slots.delete(opts.name) },
    },
  })

  const labels = locales.get('dsh-approval-inbox')
  assert.equal(Object.keys(labels).length, 8)
  assert.equal('questionTag' in labels.en || 'planTag' in labels.en, false)
  for (const locale of Object.values(labels)) assert.deepEqual(Object.keys(locale).sort(), Object.keys(labels.en).sort())
  // Without Activity hub, conversation.composer MUST NOT be intercepted.
  assert.equal(slots.has('conversation.composer'), false)
  assert.equal(slots.has('sidebar.footer.action'), false)
  assert.equal(slots.get('plugins.bundle.config').opts.key, '@miorin/dsh-approval-inbox')

  // The hub subscribes only while the source is eligible.
  const sourceId = conditional ? 'dsh-approval-inbox.approval' : 'dsh-approval-inbox'
  let stop
  const resume = () => { stop ??= registeredSources.get(sourceId).items.subscribe(() => {}) }
  function suspend() {
    stop?.()
    stop = undefined
    assert.equal(slots.has('conversation.composer'), false)
    assert.equal(listeners.size + sessionListeners.size + localeListeners.size, 0)
  }
  function install(src) {
    assert.equal(src.id, sourceId)
    assert.equal(registeredSources.size, 0)
    assert.equal(listeners.size + sessionListeners.size + localeListeners.size, 0)
    assert.equal(slots.has('conversation.composer'), false)
    registeredSources.set(src.id, src)
    if (!initiallySuppressed) resume()
    return () => { suspend(); registeredSources.delete(src.id) }
  }
  const hubApi = {
    version: 1,
    surface: { getSnapshot: () => ({ wide: true, popoverOpen: false, listVisible: true }), subscribe: () => () => {} },
    registerSource: conditional ? () => assert.fail('use conditional registration when available') : install,
    registerConditionalSource: conditional ? (src, suppressedBy) => {
      assert.deepEqual(suppressedBy, ['dsh-approval-inbox'])
      return install(src)
    } : undefined,
  }
  const connect = () => injectCallback({
    get: name => name === 'sidebarActivityHub' ? hubApi : undefined,
    effect(install) { hubEffects.push(install()) },
  })
  const disconnect = () => {
    for (const dispose of hubEffects.splice(0).reverse()) dispose()
    assert.equal(slots.has('conversation.composer'), false)
    assert.equal(slots.has('plugins.bundle.config'), true)
    assert.equal(registeredSources.size + listeners.size + sessionListeners.size + localeListeners.size, 0)
  }
  t.after(() => {
    disconnect()
    for (const dispose of effects.reverse()) dispose()
    assert.equal(slots.size + locales.size, 0)
  })
  connect()
  const hubSource = registeredSources.get(sourceId)
  const activate = id => hubSource.onActivate(id, {
    event: { clientX: 0, clientY: 0, detail: 0 }, closePopover() { actions.push(['close']) },
  })
  return { ...f, slots, hubSource, activate, actions, disconnect, connect, registeredSources, suspend, resume }
}

test('only intercepts composer while Activity hub is live, with 8 locales and symmetric disposal', t => {
  const { slots, request, publish, hubSource } = mountPlugin(t)
  const { select } = slots.get('conversation.composer').opts
  assert.equal(slots.has('plugins.bundle.config'), false)
  const p = request('a')
  assert.equal(select({ pendingInteraction: p }), p)
  assert.equal(select({ pendingInteraction: { kind: 'question' } }), null)
  assert.equal(select({}), null)

  publish(p)
  assert.ok(hubSource)
  assert.equal(hubSource.order, 10)
  assert.equal(hubSource.subscribeWhen, 'always')
  const items = hubSource.items.getSnapshot()
  assert.equal(items.length, 1)
  assert.equal(items[0].kindLabel, '审批')
  assert.equal(items[0].subtitle, 'Alpha')
  assert.equal(items[0].urgency, 'attention')
})

for (const conditional of [true, false]) {
  test(`${conditional ? 'conditional' : 'legacy'} registration only collects approvals, even after reconnect`, t => {
    const { slots, hubSource, request, publish, activate, actions, disconnect, connect, registeredSources } = mountPlugin(t, conditional)
    const { select } = slots.get('conversation.composer').opts
    const others = ['question', 'plan-review', 'unknown'].map((kind, i) => ({
      ...request(String(i)), kind,
      get questions() { assert.fail(`inspected ${kind}`) },
      getSnapshot() { assert.fail(`read ${kind}`) },
      subscribe() { assert.fail(`subscribed to ${kind}`) },
    }))
    for (const p of others) assert.equal(select({ pendingInteraction: p }), null)
    const approval = request('0')
    publish(approval, ...others.slice(1))
    const rows = hubSource.items.getSnapshot()
    assert.deepEqual(rows.map(row => [row.kindLabel, row.ariaHasPopup]), [['审批', 'dialog']])
    publish(...others)
    activate(rows[0].id)
    assert.equal(hubSource.keepMounted.getSnapshot(), false)
    assert.deepEqual(hubSource.items.getSnapshot(), [])
    publish(approval)
    activate(rows[0].id)
    assert.equal(hubSource.keepMounted.getSnapshot(), true)
    disconnect()
    assert.equal(hubSource.keepMounted.getSnapshot(), false)
    assert.deepEqual(hubSource.items.getSnapshot(), [])
    connect()
    assert.equal(registeredSources.get(hubSource.id).items.getSnapshot().length, 1)
    activate(rows[0].id)
    assert.equal(hubSource.keepMounted.getSnapshot(), false)
    assert.deepEqual(actions, [])
  })
}

test('suppression releases all listeners, timers, selection and composer until resubscribed', t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const clearTimer = t.mock.method(globalThis, 'clearInterval')
  const { slots, hubSource, request, publish, activate, suspend, resume, listeners, disconnect } = mountPlugin(t, true, true)
  const { items, keepMounted } = hubSource
  const initial = request('a')
  publish(initial)
  assert.equal(listeners.size, 0)
  assert.equal(slots.has('conversation.composer'), false)
  assert.equal(hubSource.renderOverlay({}), null)
  assert.deepEqual(items.getSnapshot(), [])

  resume()
  assert.equal(slots.has('conversation.composer'), true)
  const old = items.getSnapshot()[0].id
  const late = [...listeners][0]
  activate(old)
  assert.equal(keepMounted.getSnapshot(), true)
  let ticks = 0
  const unsubscribe = items.subscribe(() => ticks++)
  assert.equal(listeners.size, 1)
  t.mock.timers.tick(15000)
  assert.equal(ticks, 1)
  unsubscribe()
  unsubscribe()
  assert.equal(keepMounted.getSnapshot(), true)
  suspend()
  assert.equal(clearTimer.mock.callCount(), 1)
  late()
  assert.equal(keepMounted.getSnapshot(), false)
  assert.equal(hubSource.renderOverlay({}), null)
  assert.deepEqual(items.getSnapshot(), [])
  publish(request('b'))
  resume()
  const replacement = items.getSnapshot()[0].id
  assert.notEqual(replacement, old)
  activate(old)
  assert.equal(keepMounted.getSnapshot(), false)
  activate(replacement)
  assert.equal(keepMounted.getSnapshot(), true)
  disconnect()
  assert.equal(clearTimer.mock.callCount(), 2)
  items.subscribe(() => assert.fail('disposed source resumed'))()
  assert.equal(listeners.size, 0)
  assert.equal(slots.has('conversation.composer'), false)
})

test('simultaneous approvals keep FIFO under hub timestamp/key ordering', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 5000 })
  const { request, publish, hubSource } = mountPlugin(t)
  const cards = Array.from({ length: 12 }, (_, i) => request(String(i)))
  publish(...cards)
  publish(...cards.toReversed())
  const sorted = hubSource.items.getSnapshot().toSorted((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))
  assert.deepEqual(sorted.map(row => row.subtitle), cards.map(p => p.sessionId))
})

test('unanswerable approvals are ignored across map replacement', () => {
  const f = fixture(), a = f.request(), b = f.request('b')
  f.publish(a, b, { ...f.request('d'), answerable: false })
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

test('native disclosure is passive and scoped to the original request object', () => {
  const { source, publish, request, answers } = fixture()
  const inbox = createInbox(source)
  const first = request(), replacement = request()
  publish(first)
  assert.equal(inbox.nativeOpen(first), false)
  inbox.showNative(first, true)
  assert.equal(inbox.nativeOpen(first), true)
  inbox.showNative(first, false)
  assert.equal(inbox.current(first), true)
  publish(replacement)
  inbox.showNative(first, true)
  assert.equal(inbox.nativeOpen(first), false)
  assert.equal(inbox.nativeOpen(replacement), false)
  inbox.dispose()
  assert.deepEqual(answers, [])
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
