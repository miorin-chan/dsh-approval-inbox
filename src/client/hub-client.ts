import type { ReactNode } from 'react'

export const ACTIVITY_HUB_SERVICE = 'sidebarActivityHub' as const

export interface ReadableSource<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export interface ActivityItem {
  readonly id: string
  readonly title: string
  readonly kindLabel: string
  readonly subtitle?: string
  readonly meta?: string
  readonly urgency: 'attention' | 'warning' | 'active' | 'info'
  readonly tone?: 'warn' | 'business' | 'success' | 'error' | 'neutral'
  readonly timestamp: number
  readonly interactive?: boolean
  readonly active?: boolean
  readonly receipt?: 'success' | 'error'
  readonly tooltip?: string
  readonly ariaHasPopup?: 'dialog' | 'menu'
  readonly sessionId?: string
}

export interface ActivityActivateContext {
  readonly rowElement: HTMLButtonElement
  readonly event: MouseEvent
  readonly surface: 'sidebar' | 'popover' | 'overlay'
  readonly closePopover: () => void
  readonly focusHeading: () => void
}

export interface ActivityOverlayContext {
  readonly wide: boolean
  readonly closePopover: () => void
  readonly focusHeading: () => void
}

export interface ActivitySource {
  readonly id: string
  readonly order?: number
  readonly subscribeWhen?: 'always' | 'surface-visible'
  readonly items: ReadableSource<readonly ActivityItem[]>
  readonly keepMounted?: ReadableSource<boolean>
  readonly onActivate?: (itemId: string, context: ActivityActivateContext) => void
  readonly renderOverlay?: (context: ActivityOverlayContext) => ReactNode
}

export interface SidebarActivityHubV1 {
  readonly version: 1
  readonly surface: ReadableSource<{ readonly wide: boolean, readonly popoverOpen: boolean, readonly listVisible: boolean }>
  registerSource(source: ActivitySource): () => void
  registerConditionalSource?(source: ActivitySource, suppressedBy: readonly string[]): () => void
}

export function isActivityHubV1(value: unknown): value is SidebarActivityHubV1 {
  return typeof value === 'object' && value !== null
    && 'version' in value && value.version === 1
    && 'registerSource' in value && typeof value.registerSource === 'function'
    && 'surface' in value && typeof value.surface === 'object' && value.surface !== null
}
