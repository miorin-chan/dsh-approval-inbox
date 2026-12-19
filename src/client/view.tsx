import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { PanelInfo } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { PropsLocale, PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { NS } from './locale.js'
import type { Entry, Inbox, Request } from './inbox.js'
import { Review, type Selection } from './review.js'
import { styles } from './styles.js'

type Common = PropsLocale<typeof NS> & { ctx: Context, inbox: Inbox }
type Props = Common & Pick<PropsRuntime<'sidebar.footer.action'>, 'wide' | 'useSessions' | 'useWorkspaces'>

function reason(ctx: Context, p: Request) {
  return (p.displayReason && ctx.locale.resolveText(p.displayReason)) || p.reason || p.toolName
}

function PendingIcon() {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
    <circle cx="8" cy="8" r="6"/><path d="M8 4.2V8l2.9 1.7" strokeLinecap="round"/>
  </svg>
}

/** A blank conversation has no header utilities. Its shortcut occupies the overlay instead. */
export function Shortcut({ ctx, inbox, t, overlay, usePanelInfo }:
  Common & Pick<PropsRuntime<'shell.overlay'>, 'usePanelInfo'> & { overlay: boolean }) {
  const entries = useSyncExternalStore(inbox.subscribe, inbox.getSnapshot)
  const count = entries.filter(row => !row.receipt).length
  const conversation = usePanelInfo((s: PanelInfo) => s.activePanelId === null)
  if (!count || !conversation) return null
  return <button type="button" className="dai-shortcut" data-overlay={overlay} aria-label={`${t('inbox')} ${count}`}
    title={t('inbox')} onClick={() => ctx.layout.toggleSidebar()}>
    <PendingIcon/><span>{t('inbox')}</span>{count}
  </button>
}

/** Public slot anchors scope the style to the elected tool request. The built-in card
 * remains available in the conversation, including when the sidebar is off-screen. */
export function CurrentApproval({ ctx, t, matched: p, renderFactorySlot, inbox }:
  Common & PropsRenderFactories & { matched: Request }) {
  const open = useSyncExternalStore(inbox.subscribe, () => inbox.nativeOpen(p))
  return <div className="dai-native">
    <style>{`
      [data-slot="conversation.composer"]:has(> .dai-native) > :has([data-slot="conversation.composer.bar"]) { display:contents!important }
      .dai-native { text-align:center; font:inherit; }
      .dai-native > button { cursor:pointer; font:inherit; font-size:12px; background:none; border:0; padding:2px 8px; color:var(--dsw-alias-state-business-primary); }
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

function Row({ entry, props, select, active, now }: {
  entry: Entry, props: Props, select: (s: Selection) => void, active: boolean, now: number,
}) {
  const { useSessions, useWorkspaces, ctx, t } = props
  const { request: p, receipt } = entry
  const name = useSessions((s: SessionListState) => s.byId[p.sessionId]?.displayTitle) || p.sessionId
  const workspace = useWorkspaces((s: WorkspaceSnapshot) => s.items.find(w => w.sessionIds.includes(p.sessionId))?.title)
  const title = reason(ctx, p)
  const minutes = Math.floor((now - entry.since) / 60000)
  const age = minutes < 1 ? t('justNow') : minutes < 60 ? t('minutes', { count: minutes }) : t('hours', { count: Math.floor(minutes / 60) })
  const outcome = receipt === 'allowed-once' ? t('allowed') : t('rejected')
  return <li><button type="button" className="dai-row" aria-haspopup="dialog" aria-expanded={active}
    data-result={receipt} disabled={!!receipt} title={`${title}\n${name}`} onClick={e => {
      if (active || receipt || e.detail > 1 || !props.inbox.current(p)) return
      const { clientX, clientY, detail, currentTarget: row } = e
      select({ row, clientX, clientY, detail, p, title, name, workspace })
    }}>
    <i aria-hidden="true"/><span><bdi>{title}</bdi><small>
      <bdi>{name}</bdi> · <span role={receipt ? 'status' : undefined}>{receipt ? outcome : age}</span>
    </small></span>
  </button></li>
}

export function Footer(props: Props) {
  const { ctx, t, wide, inbox } = props
  const rows = useSyncExternalStore(inbox.subscribe, inbox.getSnapshot)
  const [active, select] = useState<Selection>()
  const [expanded, expand] = useState(true)
  const [now, setNow] = useState(Date.now)
  const label = useId()
  const list = useId()
  const pop = useId()
  const heading = useRef<HTMLButtonElement>(null)
  const count = rows.filter(row => !row.receipt).length
  useEffect(() => {
    if (!count) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [count])
  useLayoutEffect(() => {
    if (active) return inbox.hold(active.p)
  }, [active, inbox])
  if (!rows.length && !active) return null
  return <section className="dai" data-wide={wide} aria-label={t('inbox')}>
    <style>{styles}</style>
    {!wide && <button type="button" className="dai-badge" aria-label={`${t('inbox')} ${count}`} title={t('inbox')} popoverTarget={pop}><PendingIcon/>{count}</button>}
    <div id={pop} className="dai-queue" popover={wide ? undefined : 'auto'}>
      <h2 id={label}><button type="button" ref={heading} aria-expanded={expanded} aria-controls={list} onClick={() => expand(!expanded)}>
        {t('inbox')}<span>{count}</span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"><path fill="currentColor" d="M6 4.8q0-.9.8-.4l4.1 3q.8.6 0 1.2l-4.1 3q-.8.5-.8-.4z"/></svg>
      </button></h2>
      <ul id={list} aria-labelledby={label} hidden={!expanded}>{rows.map(entry => <Row key={entry.id} entry={entry} props={props} now={now}
        select={select} active={active?.p === entry.request}/>)}</ul>
      {active && <Review {...{ ctx, inbox, t, active }} onExit={(decision, navigate) => {
        if (decision) inbox.receipt(active.p, decision)
        select(undefined)
        if (navigate) {
          if (!wide) active.row.closest<HTMLElement>(':popover-open')?.hidePopover()
          inbox.showNative(active.p, true)
          ctx.uiWorkspace.openSession(active.p.sessionId)
        } else if (decision || !inbox.current(active.p)) heading.current?.focus({ preventScroll: true })
        else active.row.focus({ preventScroll: true })
      }}/>}
    </div>
  </section>
}
