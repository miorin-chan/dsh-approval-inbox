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
  return { StateDot: () => null, extractMarkdownPlainText(text, options) {
    assert.deepEqual(options, { mode: 'first-line' })
    return text.split('\n')[0].replace(/^# /, '')
  } }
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

function question(sessionId, kind = 'question', channel = 'waterfall') {
  const listeners = new Set()
  let state = { channel, closed: false }
  return {
    kind, sessionId, key: 'shared-key', listeners,
    questions: kind === 'plan-review'
      ? [{ id: 'plan', question: 'Approve?', detail: '# Migration\n\nDetails' }]
      : [{ id: 'one', question: 'Which branch?' }, { id: 'two', question: 'Which remote?' }],
    getSnapshot: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    update(change) { state = { ...state, ...change }; for (const notify of listeners) notify() },
    answer: () => assert.fail('native card owns submission'),
    dismiss: () => assert.fail('native card owns dismissal'),
  }
}

function mountPlugin(t) {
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
  for (const locale of Object.values(labels)) assert.deepEqual(Object.keys(locale).sort(), Object.keys(labels.en).sort())
  // Without Activity hub, conversation.composer MUST NOT be intercepted.
  assert.equal(slots.has('conversation.composer'), false)
  assert.equal(slots.has('sidebar.footer.action'), false)
  assert.equal(slots.get('plugins.bundle.config').opts.key, '@miorin/dsh-approval-inbox')

  // Connecting Activity hub activates both the hub source and composer takeover.
  const hubApi = {
    version: 1,
    surface: { getSnapshot: () => ({ wide: true, popoverOpen: false, listVisible: true }), subscribe: () => () => {} },
    registerSource(src) {
      registeredSources.set(src.id, src)
      return () => { registeredSources.delete(src.id) }
    },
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
  const hubSource = registeredSources.get('dsh-approval-inbox')
  const activate = id => hubSource.onActivate(id, { closePopover() { actions.push(['close']) } })
  return { ...f, slots, hubSource, activate, actions, disconnect, connect, registeredSources }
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

test('one row per native card, even for batches, with direct navigation and no composer takeover', t => {
  const { slots, hubSource, publish, activate, actions } = mountPlugin(t)
  const q = question('a'), plan = question('b', 'plan-review')
  const { select } = slots.get('conversation.composer').opts
  for (const p of [q, plan]) assert.equal(select({ pendingInteraction: p }), null)
  publish(q, plan)
  const rows = hubSource.items.getSnapshot()
  assert.deepEqual(rows.map(r => [r.title, r.kindLabel, r.subtitle]), [
    ['Which branch?', '提问', 'Alpha'], ['Migration', '计划审阅', 'b'],
  ])
  publish(plan, q)
  assert.deepEqual(hubSource.items.getSnapshot(), rows)
  for (const row of rows) {
    assert.equal(row.urgency, 'attention')
    assert.equal(row.interactive, true)
    assert.equal(row.ariaHasPopup, undefined)
    activate(row.id)
  }
  assert.deepEqual(actions, [['close'], ['open', 'a'], ['close'], ['open', 'b']])
  assert.equal(hubSource.keepMounted.getSnapshot(), false)
  assert.deepEqual(hubSource.items.getSnapshot(), rows)
})

test('channel changes update pending rows without ticking, reviving read-only records or leaking listeners', t => {
  const { hubSource, publish, activate, actions, disconnect, connect, registeredSources } = mountPlugin(t)
  const q = question('a', 'question', 'none'), history = { ...question('b'), review: [] }
  const rows = hubSource.items.getSnapshot
  publish(q, history)
  assert.deepEqual(rows(), [])
  assert.equal(history.listeners.size, 0)
  q.update({ channel: 'waterfall' })
  const initial = rows()
  assert.equal(initial.length, 1)
  q.update({ remainingMs: 1200 })
  assert.equal(rows(), initial)
  q.update({ channel: 'none' })
  activate(initial[0].id)
  assert.deepEqual(rows(), [])
  q.update({ channel: 'rpc' })
  assert.deepEqual(rows(), initial)
  const late = [...q.listeners][0]
  const replacement = question('a', 'plan-review')
  publish(replacement)
  assert.equal(q.listeners.size, 0)
  late()
  activate(initial[0].id)
  assert.equal(rows().length, 1)
  const id = rows()[0].id
  assert.notEqual(id, initial[0].id)
  replacement.update({ closed: true })
  assert.deepEqual(rows(), [])
  assert.equal(replacement.listeners.size, 0)
  activate(id)
  publish(q)
  publish()
  assert.deepEqual(rows(), [])
  assert.equal(q.listeners.size, 0)
  publish(q)
  disconnect()
  assert.equal(q.listeners.size, 0)
  assert.deepEqual(rows(), [])
  activate(initial[0].id)
  assert.deepEqual(actions, [])
  connect()
  assert.equal(q.listeners.size, 1)
  assert.equal(registeredSources.get('dsh-approval-inbox').items.getSnapshot().length, 1)
})

test('simultaneous approvals, questions and plan reviews keep FIFO under hub timestamp/key ordering', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 5000 })
  const { request, publish, hubSource } = mountPlugin(t)
  const cards = Array.from({ length: 12 }, (_, i) => i % 3 === 0 ? request(String(i))
    : question(String(i), i % 3 === 1 ? 'question' : 'plan-review'))
  publish(...cards)
  publish(...cards.toReversed())
  const sorted = hubSource.items.getSnapshot().toSorted((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))
  assert.deepEqual(sorted.map(row => row.subtitle), cards.map(p => p.sessionId))
})

test('malformed questions and unanswerable approvals are ignored across map replacement', () => {
  const f = fixture(), a = f.request(), b = f.request('b')
  f.publish(a, b, { ...f.request('c'), kind: 'question' }, { ...f.request('d'), answerable: false },
    { ...question('e'), getSnapshot: undefined }, { ...question('f'), questions: [{}] })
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
