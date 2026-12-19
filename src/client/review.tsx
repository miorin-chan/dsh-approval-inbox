import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './locale.js'
import { callArguments, operation, type Decision, type Request, type Inbox } from './inbox.js'
import { createMotion } from './motion.js'

export interface Selection {
  p: Request
  row: HTMLButtonElement
  clientX: number
  clientY: number
  detail: number
  title: string
  name: string
  workspace?: string
}

type Props = PropsLocale<typeof NS> & {
  ctx: Context, inbox: Inbox, active: Selection,
  onExit: (decision?: Decision, navigate?: boolean) => void,
}

type Phase = 'opening' | 'ready' | 'sending' | 'closing'

export function Review({ ctx, inbox, active, t, onExit }: Props) {
  const { p, row, title, name, workspace } = active
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const rawBlock = useRef<HTMLPreElement>(null)
  const savedScroll = useRef(0)
  const bar = useRef<HTMLDivElement>(null)
  const motion = useRef<ReturnType<typeof createMotion> | null>(null)
  const lock = useRef<Phase>('opening')
  const [phase, setPhase] = useState<Phase>('opening')
  const [failed, fail] = useState(false)
  const [raw, toggle] = useState(false)
  const composing = useRef(false)
  const compositionEnd = useRef(-Infinity)
  const pressed = useRef<EventTarget | null>(null)
  const label = useId()
  const rawId = useId()
  const history = p.callId ? ctx.sessions.binding(p.sessionId)?.eventSource : undefined
  const args = useSyncExternalStore(cb => history?.subscribe(cb) ?? (() => {}), () => callArguments(p, history?.getSnapshot()))
  const command = operation(p, args)
  const current = useSyncExternalStore(inbox.subscribe, () => inbox.current(p))
  const expired = !current && phase !== 'sending' && phase !== 'closing'
  const [closed, setClosed] = useState(false)
  const stale = expired || closed
  const busy = phase === 'sending' || phase === 'closing'
  function move(next: Phase) { lock.current = next; setPhase(next) }
  useLayoutEffect(() => {
    const modal = dialog.current!
    const win = modal.ownerDocument.defaultView!
    modal.showModal()
    heading.current!.focus({ preventScroll: true })
    const fx = createMotion(row, active, panel.current!, bar.current!)
    motion.current = fx
    fx.position()
    const observer = new win.ResizeObserver(fx.position)
    observer.observe(panel.current!)
    win.addEventListener('resize', fx.position)
    void fx.play(false).then(() => {
      if (motion.current === fx && lock.current === 'opening') move('ready')
    })
    return () => {
      motion.current = null
      observer.disconnect()
      win.removeEventListener('resize', fx.position)
      fx.dispose()
      modal.close()
    }
  }, [active, row])
  useLayoutEffect(() => {
    if (expired) {
      setClosed(true)
      heading.current?.focus({ preventScroll: true })
    }
    motion.current?.position()
  }, [expired, stale, raw, failed, args])
  useLayoutEffect(() => {
    const scroll = body.current!
    if (raw && rawBlock.current) {
      scroll.scrollTop += rawBlock.current.getBoundingClientRect().top - scroll.getBoundingClientRect().top
    } else scroll.scrollTop = savedScroll.current
  }, [raw])

  async function exit(choice?: Decision, navigate = false) {
    const fx = motion.current
    if (!fx || lock.current === 'closing' || lock.current === 'sending') return
    if (choice) {
      if (lock.current !== 'ready' || stale || composing.current) return
      move('sending')
      const sent = await inbox.answer(p, choice)
      if (fx !== motion.current) return
      if (!sent) {
        move('ready')
        fail(true)
        if (!inbox.current(p)) setClosed(true)
        return
      }
    }
    move('closing')
    await fx.play(true)
    if (fx !== motion.current) return
    dialog.current?.close()
    onExit(choice, navigate)
  }

  return <dialog ref={dialog} aria-labelledby={label} className="dai-modal" data-phase={phase}
    onCancel={e => { e.preventDefault(); if (!composing.current) void exit() }}
    onCompositionStart={() => { composing.current = true }}
    onCompositionEnd={() => { composing.current = false; compositionEnd.current = performance.now() }}
    onKeyUp={e => { if (!e.nativeEvent.isComposing) composing.current = false; e.stopPropagation() }}
    onKeyDown={e => {
      e.stopPropagation()
      if (e.nativeEvent.isComposing || composing.current || performance.now() - compositionEnd.current < 80 ||
        e.keyCode === 229 || e.repeat || e.metaKey || e.altKey || e.ctrlKey) {
        if (['Escape', 'Enter', ' '].includes(e.key)) e.preventDefault()
        return
      }
      if (e.key === 'Escape') { e.preventDefault(); void exit() }
      if (e.key === 'Tab') {
        const targets = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]'))
        const index = targets.indexOf(e.target as HTMLElement)
        if ((e.shiftKey && index <= 0) || (!e.shiftKey && index === targets.length - 1)) {
          e.preventDefault()
          targets[e.shiftKey ? targets.length - 1 : 0]?.focus()
        }
      }
    }}
    onPointerDownCapture={e => { pressed.current = lock.current === 'ready' ? e.target : null }}
    onClickCapture={e => {
      if (e.detail && (motion.current?.insideOrigin(e.clientX, e.clientY) || (e.target !== e.currentTarget && pressed.current !== e.target))) {
        e.preventDefault(); e.stopPropagation()
      }
    }}
    onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget && (pressed.current === e.target || lock.current === 'opening')) void exit() }}>
    <div ref={panel} className="dai-panel">
      <header><h2 id={label} ref={heading} tabIndex={-1}>{stale ? t('closed') : phase === 'sending' ? t('sending') : t('review')}</h2>
        <button type="button" aria-label={t('close')} disabled={busy} onClick={() => void exit()}>
          <svg width="16" height="16" aria-hidden="true" viewBox="0 0 16 16"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
        </button></header>
      <div className="dai-source"><button type="button" title={t('openSession')} disabled={busy} onClick={() => void exit(undefined, true)}><bdi>{name}</bdi> ↗</button>
        {workspace && <><span>·</span><bdi>{workspace}</bdi></>}</div>
      <div className="dai-body" ref={body} tabIndex={0} role="group" aria-label={t('details')}>
        <pre dir="ltr">{p.toolName}{command ? `\n${command}` : ''}</pre>
        {title !== p.toolName && <p dir="auto">{title}</p>}
        {!command && !stale && <button type="button" className="dai-hint" disabled={busy} onClick={() => void exit(undefined, true)}>{t('unavailable')} ↗</button>}
        {raw && <pre dir="ltr" ref={rawBlock} id={rawId}>{JSON.stringify({ sessionId: p.sessionId, toolName: p.toolName,
          callId: p.callId, reason: p.reason, displayReason: p.displayReason }, null, 2)}{args && `\n\n${args}`}</pre>}
      </div>
      {failed && !stale && <p role="alert">{t('failed')}</p>}
      <footer>{!stale && <button type="button" aria-expanded={raw} aria-controls={rawId} disabled={busy}
        onClick={() => { if (!raw) savedScroll.current = body.current!.scrollTop; toggle(!raw) }}>{raw ? '▾' : '▸'} {t('raw')}</button>}</footer>
    </div>
    <div ref={bar} className="dai-actions" aria-busy={phase === 'sending'}>
      {stale ? <button type="button" key="close" onClick={() => void exit()}>{t('close')}</button> : <>
        <button type="button" data-choice="rejected" disabled={phase !== 'ready'} onClick={e => { if (e.isTrusted) void exit('rejected') }}>{t('reject')}</button>
        <button type="button" data-choice="allowed-once" disabled={phase !== 'ready'} onClick={e => { if (e.isTrusted) void exit('allowed-once') }}>{t('allow')}</button>
      </>}
    </div>
  </dialog>
}
