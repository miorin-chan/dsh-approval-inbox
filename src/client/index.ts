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
  type ReadableSource,
} from './hub-client.js'
import { createInbox, type Entry, type Inbox } from './inbox.js'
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

function createApprovalFeed(
  ctx: Context,
  inbox: Inbox,
  selection: ReadableSource<ActiveReview | undefined>,
): ReadableSource<readonly ActivityItem[]> & { dispose(): void } {
  const listeners = new Set<() => void>()
  let snapshot: readonly ActivityItem[] = []
  let timer: ReturnType<typeof setInterval> | undefined

  const syncTimer = (hasPending: boolean): void => {
    if (hasPending && timer === undefined) {
      timer = setInterval(rebuild, 15000)
    } else if (!hasPending && timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }
  }

  const rebuild = (): void => {
    const t = ctx.locale.bind(NS)
    const sessions = ctx.sessions.list.getSnapshot()
    const rows = inbox.getSnapshot()
    const activeId = selection.getSnapshot()?.entryId
    const now = Date.now()

    let pendingCount = 0
    snapshot = rows.map((entry: Entry): ActivityItem => {
      const { request: p, receipt } = entry
      if (!receipt) pendingCount += 1
      const title = reason(ctx, p)
      const sessionTitle = sessions.byId[p.sessionId]?.displayTitle || p.sessionId
      const outcome = receipt === 'allowed-once' ? t('allowed') : t('rejected')
      return {
        id: String(entry.id),
        title,
        kindLabel: t('kindTag'),
        subtitle: sessionTitle,
        meta: receipt ? outcome : formatAge(t, entry.since, now),
        urgency: 'attention',
        tone: receipt === 'allowed-once' ? 'success' : receipt === 'rejected' ? 'error' : 'warn',
        timestamp: entry.since,
        interactive: receipt === undefined,
        active: activeId === entry.id,
        receipt: receipt === 'allowed-once' ? 'success' : receipt === 'rejected' ? 'error' : undefined,
        tooltip: `${title}\n${sessionTitle}`,
        ariaHasPopup: 'dialog',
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
      syncTimer(false)
      unsubInbox()
      unsubSessions()
      unsubLocale()
      unsubSelection()
      listeners.clear()
    },
  }
}

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: locale`)

  const inbox = createInbox(ctx.uiSession.pendingInteractions)
  ctx.effect(() => () => inbox.dispose(), `${NS}: inbox`)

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

  ctx.inject([ACTIVITY_HUB_SERVICE] as never, (scope: Context) => {
    const candidate: unknown = scope.get(ACTIVITY_HUB_SERVICE as never)
    if (!isActivityHubV1(candidate)) return

    scope.effect(() => {
      hubAvailable.set(true)
      const selection = createStateSource<ActiveReview | undefined>(undefined)
      const keepMounted = createStateSource(false)
      const unsubKeep = selection.subscribe(() => keepMounted.set(selection.getSnapshot() !== undefined))
      const feed = createApprovalFeed(ctx, inbox, selection)

      // Only intercept conversation.composer while Activity hub is live, so disabling
      // or omitting Activity hub cleanly falls back to DSH's native approval card.
      const uncomposer = ctx.slots.inject(COMPOSER_SLOT, () => ctx.slots.register({
        name: COMPOSER_SLOT,
        priority: 0,
        locale: NS,
        select: ({ pendingInteraction: p }: ComposerChainProps) => p?.kind === 'approval' ? p : null,
      }, props => createElement(CurrentApproval, { ...props, ctx, inbox })))

      const unregister = candidate.registerSource({
        id: NS,
        order: 10,
        subscribeWhen: 'always',
        items: feed,
        keepMounted,
        onActivate(itemId, { rowElement, event }) {
          if (selection.getSnapshot() !== undefined) return
          const entry = inbox.getSnapshot().find(row => String(row.id) === itemId)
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
        renderOverlay: overlay => createElement(ApprovalOverlayHost, {
          ctx,
          inbox,
          selection,
          clear: () => selection.set(undefined),
          overlay,
        }),
      })

      return () => {
        unregister()
        uncomposer()
        selection.set(undefined)
        unsubKeep()
        feed.dispose()
        keepMounted.dispose()
        selection.dispose()
        hubAvailable.set(false)
      }
    }, `${NS}: activity hub bridge`)
  })
}
