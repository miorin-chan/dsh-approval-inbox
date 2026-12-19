import { createElement } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import type { ComposerChainProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import {
  ACTIVITY_HUB_SERVICE,
  isActivityHubV1,
  type ActivityItem,
  type ActivitySource,
  type ReadableSource,
} from './hub-client.js'
import { counter, createInbox, type Entry, type Inbox } from './inbox.js'
import { LABELS, NS } from './locale.js'
import { ApprovalOverlayHost, CurrentApproval, HubNotice, reason, type ActiveReview } from './view.js'

export const inject = ['locale', 'slots', 'sessions', 'workspaces', 'uiSession', 'uiWorkspace']

const CONFIG_SLOT = 'plugins.bundle.config'
const COMPOSER_SLOT = 'conversation.composer'
const PACKAGE_NAME = `@miorin/${NS}`

function createStateSource<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set(next: T) {
      if (Object.is(value, next)) return
      value = next
      for (const listener of listeners) listener()
    },
    dispose() {
      listeners.clear()
    },
  }
}

function formatAge(t: TranslateNS<typeof NS>, since: number, now: number): string {
  const minutes = Math.floor((now - since) / 60000)
  if (minutes < 1) return t('justNow')
  if (minutes < 60) return t('minutes', { count: minutes })
  return t('hours', { count: Math.floor(minutes / 60) })
}

// The hub breaks equal timestamps by string key. Preserve FIFO even across 9 → 10.
function rowId(entry: Entry): string {
  return String(entry.id).padStart(16, '0')
}

function createApprovalFeed(
  ctx: Context,
  inbox: Inbox,
  selection: ReadableSource<ActiveReview | undefined>,
): ReadableSource<readonly ActivityItem[]> & { dispose(): void } {
  const listeners = new Set<() => void>()
  let snapshot: readonly ActivityItem[] = []
  let timer: ReturnType<typeof setInterval> | undefined
  let disposed = false

  const syncTimer = (hasPending: boolean): void => {
    if (hasPending && timer === undefined) {
      timer = setInterval(rebuild, 15000)
    } else if (!hasPending && timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }
  }

  const rebuild = (): void => {
    if (disposed) return
    const t = ctx.locale.bind(NS)
    const sessions = ctx.sessions.list.getSnapshot()
    const rows = inbox.getSnapshot()
    const activeId = selection.getSnapshot()?.entryId
    const now = Date.now()

    let pendingCount = 0
    snapshot = rows.map((entry: Entry): ActivityItem => {
      const { request: p, receipt } = entry
      if (!receipt) pendingCount += 1
      const sessionTitle = sessions.byId[p.sessionId]?.displayTitle || p.sessionId
      const title = reason(ctx, p)
      const outcome = receipt === 'allowed-once' ? t('allowed') : t('rejected')
      return {
        id: rowId(entry), subtitle: sessionTitle, timestamp: entry.since, urgency: 'attention',
        title,
        kindLabel: t('kindTag'),
        meta: receipt ? outcome : formatAge(t, entry.since, now),
        tone: receipt === 'allowed-once' ? 'success' : receipt === 'rejected' ? 'error' : 'warn',
        interactive: receipt === undefined,
        active: activeId === entry.id,
        receipt: receipt === 'allowed-once' ? 'success' : receipt === 'rejected' ? 'error' : undefined,
        tooltip: `${title}\n${sessionTitle}`,
        ariaHasPopup: 'dialog',
        sessionId: p.sessionId,
      }
    })
    syncTimer(pendingCount > 0)
    for (const listener of listeners) listener()
  }

  const unsubInbox = inbox.subscribe(rebuild)
  const unsubSessions = ctx.sessions.list.subscribe(rebuild)
  const unsubLocale = ctx.locale.subscribe(rebuild)
  const unsubSelection = selection.subscribe(rebuild)
  rebuild()

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    dispose() {
      disposed = true
      syncTimer(false)
      snapshot = []
      unsubInbox()
      unsubSessions()
      unsubLocale()
      unsubSelection()
      listeners.clear()
    },
  }
}

function startBridge(ctx: Context, nextId: () => number, keepMounted: ReturnType<typeof createStateSource<boolean>>) {
  const selection = createStateSource<ActiveReview | undefined>(undefined)
  selection.subscribe(() => keepMounted.set(selection.getSnapshot() !== undefined))
  const inbox = createInbox(ctx.uiSession.pendingInteractions, nextId)
  const feed = createApprovalFeed(ctx, inbox, selection)
  const uncomposer = ctx.slots.inject(COMPOSER_SLOT, () => ctx.slots.register({
    name: COMPOSER_SLOT,
    priority: 0,
    locale: NS,
    select: ({ pendingInteraction: p }: ComposerChainProps) => p?.kind === 'approval' ? p : null,
  }, props => createElement(CurrentApproval, { ...props, ctx, inbox })))
  return {
    selection, inbox, feed,
    dispose() {
      uncomposer()
      feed.dispose()
      inbox.dispose()
      selection.set(undefined)
      selection.dispose()
    },
  }
}

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: locale`)

  const hubAvailable = createStateSource(false)
  ctx.effect(() => () => hubAvailable.dispose(), `${NS}: hub availability`)

  // Mount the setup notice only while Activity hub is absent, so List Atlas
  // hides any empty settings disclosure chevron on this member when connected.
  let stopNotice: (() => void) | undefined
  const syncNotice = (): void => {
    const connected = hubAvailable.getSnapshot()
    if (!connected && stopNotice === undefined) {
      stopNotice = ctx.slots.inject(CONFIG_SLOT, () => ctx.slots.register({
        name: CONFIG_SLOT,
        key: PACKAGE_NAME,
        locale: NS,
      }, ({ view, t }) => view === 'page'
        ? createElement(HubNotice, { t, hubAvailable })
        : null))
    } else if (connected && stopNotice !== undefined) {
      const dispose = stopNotice
      stopNotice = undefined
      dispose()
    }
  }
  ctx.effect(() => {
    const unsub = hubAvailable.subscribe(syncNotice)
    syncNotice()
    return () => {
      unsub()
      stopNotice?.()
      stopNotice = undefined
    }
  }, `${NS}: detail notice`)

  const nextId = counter()
  ctx.inject([ACTIVITY_HUB_SERVICE] as never, (scope: Context) => {
    const candidate: unknown = scope.get(ACTIVITY_HUB_SERVICE as never)
    if (!isActivityHubV1(candidate)) return

    scope.effect(() => {
      hubAvailable.set(true)
      const keepMounted = createStateSource(false)
      let bridge: ReturnType<typeof startBridge> | undefined
      let disposed = false
      let subscribers = 0
      function stopBridge() {
        const previous = bridge
        bridge = undefined
        previous?.dispose()
      }

      const source: ActivitySource = {
        id: `${NS}.approval`,
        order: 10,
        subscribeWhen: 'always',
        // A suppressed source remains registered, but owns no session listeners, timers or composer slot.
        items: {
          getSnapshot: () => bridge?.feed.getSnapshot() ?? [],
          subscribe(listener) {
            if (disposed) return () => {}
            bridge ??= startBridge(ctx, nextId, keepMounted)
            subscribers++
            const unsubscribe = bridge.feed.subscribe(() => listener())
            let active = true
            return () => {
              if (!active) return
              active = false
              unsubscribe()
              if (--subscribers === 0) stopBridge()
            }
          },
        },
        keepMounted,
        onActivate(itemId, { rowElement, event }) {
          if (!bridge) return
          const { inbox, selection } = bridge
          if (selection.getSnapshot() !== undefined) return
          const entry = inbox.getSnapshot().find(row => rowId(row) === itemId)
          if (!entry || entry.receipt || !inbox.current(entry.request)) return
          const p = entry.request
          const name = ctx.sessions.list.getSnapshot().byId[p.sessionId]?.displayTitle || p.sessionId
          const workspace = ctx.workspaces.list.getSnapshot().items.find(w => w.sessionIds.includes(p.sessionId))?.title
          selection.set({
            entryId: entry.id,
            row: rowElement,
            clientX: event.clientX,
            clientY: event.clientY,
            detail: event.detail,
            p,
            title: reason(ctx, p),
            name,
            workspace,
          })
        },
        renderOverlay(overlay) {
          if (!bridge) return null
          const { inbox, selection } = bridge
          return createElement(ApprovalOverlayHost, { ctx, inbox, selection, clear: () => selection.set(undefined), overlay })
        },
      }
      // Older hubs only deduplicate equal IDs, so reuse the former mixed source's key there.
      const unregister = typeof candidate.registerConditionalSource === 'function'
        ? candidate.registerConditionalSource(source, [NS])
        : candidate.registerSource({ ...source, id: NS })

      return () => {
        disposed = true
        unregister()
        stopBridge()
        keepMounted.dispose()
        hubAvailable.set(false)
      }
    }, `${NS}: activity hub bridge`)
  })
}
