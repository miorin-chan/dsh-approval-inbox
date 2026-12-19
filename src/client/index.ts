import { createElement } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { ComposerChainProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { LABELS, NS } from './locale.js'
import { createInbox } from './inbox.js'
import { Footer, CurrentApproval, Shortcut } from './view.js'

export const inject = ['locale', 'slots', 'sessions', 'uiSession', 'uiWorkspace', 'layout']

export function apply(ctx: Context) {
  ctx.effect(() => ctx.locale.register(NS, LABELS))
  const inbox = createInbox(ctx.uiSession.pendingInteractions)
  ctx.effect(() => inbox.dispose)
  const slot = 'sidebar.footer.action'
  ctx.effect(() => ctx.slots.inject(slot, () => ctx.slots.register({
    name: slot, id: NS, order: 90, locale: NS,
  }, ({ wide, t, useSessions, useWorkspaces }) => createElement(Footer, {
    ctx, inbox, wide, t, useSessions, useWorkspaces,
  }))))
  for (const name of ['shell.overlay', 'conversation.session.header.utilities'] as const) {
    ctx.effect(() => ctx.slots.inject(name, () => ctx.slots.register({
      name, id: NS, order: 90, locale: NS,
    }, ({ t, usePanelInfo }) => createElement(Shortcut, {
      ctx, inbox, t, overlay: name === 'shell.overlay', usePanelInfo,
    }))))
  }
  // Keep DSH's original editor mounted. All other interactions keep their own composer.
  const composer = 'conversation.composer'
  ctx.effect(() => ctx.slots.inject(composer, () => ctx.slots.register({
    name: composer, priority: 0, locale: NS,
    select: ({ pendingInteraction: p }: ComposerChainProps) => p?.kind === 'approval' ? p : null,
  }, props => createElement(CurrentApproval, { ...props, ctx, inbox }))))
}
