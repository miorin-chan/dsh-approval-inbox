import { useLayoutEffect, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import { KnobRow, KnobsPanel } from '@miorin/dsh-plugin-knobs-ui'
import type { ActivityOverlayContext, ReadableSource } from './hub-client.js'
import type { Inbox, Request } from './inbox.js'
import type { NS } from './locale.js'
import { Review, type Selection } from './review.js'
import { approvalAccent, reviewStyles } from './styles.js'

const PACKAGE_NAME = '@miorin/dsh-approval-inbox'

export function reason(ctx: Context, p: Request): string {
  return (p.displayReason && ctx.locale.resolveText(p.displayReason)) || p.reason || p.toolName
}

export interface ActiveReview extends Selection {
  readonly entryId: number
}

/** Public slot anchors scope the style to the elected tool request. The built-in card
 * remains available in the conversation, including when the sidebar is off-screen. */
export function CurrentApproval({ ctx, t, matched: p, renderFactorySlot, inbox }:
  PropsLocale<typeof NS> & PropsRenderFactories & { ctx: Context, inbox: Inbox, matched: Request }) {
  const open = useSyncExternalStore(inbox.subscribe, () => inbox.nativeOpen(p))
  return <div className="dai-native">
    <style>{`
      [data-slot="conversation.composer"]:has(> .dai-native) > :has([data-slot="conversation.composer.bar"]) { display:contents!important }
      .dai-native { text-align:center; font:inherit; }
      .dai-native > button { cursor:pointer; font:inherit; font-size:12px; background:none; border:0; padding:2px 8px; color:${approvalAccent}; }
      .dai-native > button:hover { text-decoration:underline; }
      .dai-native > div { text-align:start; }
    `}</style>
    <button type="button" aria-expanded={open} onClick={() => inbox.showNative(p, !open)}>
      {open ? t('close') : t('inbox')} · {p.toolName} {open ? '▴' : '▾'}
    </button>
    {open && <div>{renderFactorySlot('conversation.approval.card', {
      requestKey: p.key, title: reason(ctx, p), callId: p.callId,
      canAnswer: () => inbox.current(p),
      onAllow: async () => { if (inbox.current(p)) await p.answer('allowed-once') },
      onReject: async () => { if (inbox.current(p)) await p.answer('rejected') },
    })}</div>}
  </div>
}

export function ApprovalOverlayHost({ ctx, inbox, selection, clear, overlay }: {
  ctx: Context
  inbox: Inbox
  selection: ReadableSource<ActiveReview | undefined>
  clear: () => void
  overlay: ActivityOverlayContext
}) {
  const active = useSyncExternalStore(selection.subscribe, selection.getSnapshot)
  useSyncExternalStore(ctx.locale.subscribe.bind(ctx.locale), ctx.locale.getSnapshot.bind(ctx.locale))
  const t = ctx.locale.bind('dsh-approval-inbox')

  useLayoutEffect(() => {
    if (active) return inbox.hold(active.p)
  }, [active, inbox])

  if (!active) return null
  return <>
    <style>{reviewStyles}</style>
    <Review
      ctx={ctx}
      inbox={inbox}
      t={t}
      active={active}
      onExit={(decision, navigate) => {
        if (decision) inbox.receipt(active.p, decision)
        clear()
        if (navigate) {
          overlay.closePopover()
          inbox.showNative(active.p, true)
          ctx.uiWorkspace.openSession(active.p.sessionId)
        } else if (decision || !inbox.current(active.p)) {
          overlay.focusHeading()
        } else {
          active.row.focus({ preventScroll: true })
        }
      }}
    />
  </>
}

export function HubNotice({ t, hubAvailable }: PropsLocale<typeof NS> & { hubAvailable: ReadableSource<boolean> }) {
  const connected = useSyncExternalStore(hubAvailable.subscribe, hubAvailable.getSnapshot)
  if (connected) return null
  return <KnobsPanel scope={PACKAGE_NAME} heading={t('inbox')}>
    <KnobRow
      data-dsh-approval-hub-notice=""
      title={t('hubRequiredTitle')}
      indicator={<StateDot state="warning" size={10} />}
      description={t('hubRequiredHint')}
      control={null}
    />
  </KnobsPanel>
}
