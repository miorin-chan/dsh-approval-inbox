import type { Context } from '@deepseek-ai/cordis'
import type { PendingApproval, ApprovalDecision } from '@deepseek-ai/dsh-client-ui-approval/client'
import type { PendingQuestion } from '@deepseek-ai/dsh-client-ui-user-questions/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type { SessionEventWindow } from '@deepseek-ai/dsh-api-session-controller/client'

export type Request = PendingApproval
export type Decision = Extract<ApprovalDecision, 'allowed-once' | 'rejected'>
type Interaction = Request | PendingQuestion
export type Entry = { id: number, request: Interaction, since: number, receipt?: Decision }
type Pending = Context['uiSession']['pendingInteractions']

function answerable(p: Interaction): boolean {
  if (p.kind === 'approval') return p.answerable
  const { closed, channel } = p.getSnapshot()
  return !closed && p.review === undefined && (channel === 'waterfall' || channel === 'rpc')
}

/** Keys can be reused by a new client generation. Only the exact selected object may answer. */
export function createInbox(source: Pending) {
  let sequence = 0
  let rows: Entry[] = []
  let disposed = false
  const listeners = new Set<() => void>()
  const held = new Set<Request>()
  const sending = new Set<Request>()
  const expiry = new Map<Request, number>()
  const known = new WeakMap<Interaction, Entry>()
  const watches = new Map<PendingQuestion, () => void>()
  const nativeCards = new WeakSet<Request>()
  function current(p: Interaction) {
    return !disposed && source.getSnapshot().get(p.sessionId) === p && answerable(p)
  }
  function watch(p: PendingQuestion) {
    // The composer publishes the card before its answer channel opens. Ignore countdown ticks.
    let ready = answerable(p)
    watches.set(p, p.subscribe(() => {
      if (disposed || !watches.has(p)) return
      const next = answerable(p)
      if (next === ready && !p.getSnapshot().closed) return
      ready = next
      refresh()
    }))
  }
  function refresh() {
    if (disposed) return
    const pending = source.getSnapshot()
    for (const [p, stop] of watches) {
      if (pending.get(p.sessionId) === p && !p.getSnapshot().closed) continue
      watches.delete(p)
      stop()
    }
    const next = rows.filter(({ request: p }) => current(p)
      || (p.kind === 'approval' && (held.has(p) || sending.has(p) || expiry.has(p))))
    const visible = new Set(next.map(row => row.request))
    for (const [id, p] of pending) {
      if (p.sessionId !== id || visible.has(p)) continue
      if (p.kind === 'question' || p.kind === 'plan-review') {
        if (p.review !== undefined || typeof p.questions?.[0]?.question !== 'string'
          || typeof p.getSnapshot !== 'function' || typeof p.subscribe !== 'function' || p.getSnapshot().closed) continue
        if (!watches.has(p)) watch(p)
      } else if (p.kind !== 'approval') continue
      if (!answerable(p)) continue
      const row = known.get(p) ?? { id: ++sequence, request: p, since: Date.now() }
      known.set(p, row)
      next.push(row)
    }
    rows = next
    for (const notify of listeners) notify()
  }
  function expire() {
    if (held.size) return
    for (const [p, time] of expiry) if (time <= Date.now()) expiry.delete(p)
    refresh()
  }
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const stop = source.subscribe(refresh)
  refresh()
  return {
    current,
    nativeOpen: (p: Request) => nativeCards.has(p),
    showNative(p: Request, open: boolean) {
      if (!current(p)) return
      if (open) nativeCards.add(p)
      else nativeCards.delete(p)
      for (const notify of listeners) notify()
    },
    getSnapshot: () => rows,
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    hold(p: Request) {
      held.add(p)
      return () => { held.delete(p); expire() }
    },
    async answer(p: Request, choice: Decision) {
      if (!current(p) || sending.has(p) || expiry.has(p) || !held.has(p)) return false
      if (choice !== 'allowed-once' && choice !== 'rejected') return false
      sending.add(p)
      try {
        await p.answer(choice)
        return !disposed
      } catch {
        return false
      } finally {
        sending.delete(p)
      }
    },
    // Commit after the return animation, even if the host removed the request synchronously.
    receipt(p: Request, decision: Decision) {
      if (disposed) return
      expiry.set(p, Date.now() + 1300)
      rows = rows.map(row => row.request === p ? { ...row, receipt: decision } : row)
      const timer = setTimeout(() => { timers.delete(timer); expire() }, 1300)
      timers.add(timer)
      refresh()
    },
    dispose() {
      disposed = true
      stop()
      for (const unsubscribe of watches.values()) unsubscribe()
      watches.clear()
      for (const timer of timers) clearTimeout(timer)
      listeners.clear()
      held.clear()
      expiry.clear()
      rows = []
    },
  }
}
export type Inbox = ReturnType<typeof createInbox>

/** Inspect only the already loaded event window for the request's session. Never infer by recency. */
export function callArguments(p: Request, history?: SessionEventWindow): string | undefined {
  if (!p.callId || !history) return
  const entries = history.entries
  for (let i = entries.length - 1; i >= 0; i--) {
    const { event } = entries[i]
    if (event.type === 'tool/call' && event.data.callId === p.callId) {
      return event.data.name === p.toolName ? event.data.arguments : undefined
    }
  }
}

export function operation(p: Request, raw?: string) {
  if (raw) {
    try {
      const args: unknown = JSON.parse(raw)
      if (args && typeof args === 'object') {
        const field = p.toolName === 'terminal_send' ? 'text' : 'command'
        const value = (args as Record<string, unknown>)[field]
        if (typeof value === 'string' && value.trim()) return value
      }
    } catch { /* Malformed arguments remain available as verbatim text. */ }
    return raw
  }
  return undefined
}
