export const approvalAccent = 'var(--dsw-alias-state-warn-primary)'

export const styles = `
/* The footer is a flex row. Limit wrapping to the outlet containing this section. */
:has(> [data-slot="sidebar.footer.action"] > [data-slot-item] > .dai[data-wide=true]) { flex-wrap:wrap }
.dai { flex:0 0 100%; min-width:0; font-size:14px; --muted:var(--dsw-alias-label-tertiary); --sub:var(--dsw-alias-label-secondary); --hover:var(--dsw-alias-interactive-bg-hover); --panel:var(--dsw-specific-input-major); --ink:var(--dsw-alias-label-primary) }
.dai button { border:0; cursor:pointer; font:inherit; color:inherit; padding:0; background:transparent; border-radius:6px }
.dai button:disabled { cursor:default }
.dai :focus-visible { outline:1px solid var(--dsw-focus-ring-color,${approvalAccent}); outline-offset:-2px }
.dai :is(h2,ul,li,p,pre) { margin:0; padding:0; list-style:none }
.dai-queue > h2 { display:flex; align-items:center; height:36px; padding-left:calc(var(--dsh-sidebar-row-padding,12px) - 1px); font:inherit; color:var(--muted) }
.dai-queue > h2 button { display:flex; gap:6px; align-items:center; height:24px }
.dai-queue > h2 span,.dai .dai-badge { color:${approvalAccent}; font-variant-numeric:tabular-nums }
.dai-queue > h2 svg { transition:transform .11s ease; color:var(--dsw-alias-label-caption) }
.dai-queue > h2 [aria-expanded=true] svg { transform:rotate(90deg) }
.dai-queue h2 button:hover,.dai-source button:hover { color:var(--sub) }
.dai-queue ul { max-height:clamp(44px,22dvh,176px); overflow:auto; overscroll-behavior:contain; padding:0 2px }
.dai button.dai-row { display:flex; align-items:flex-start; width:100%; gap:8px; padding:5px 6px; text-align:start; font-size:13px; line-height:18px; color:var(--ink); mask-image:var(--fade,none) }
.dai .dai-row:is(:hover:not(:disabled),[aria-expanded=true]),.dai-panel button:hover,.dai .dai-badge:hover,.dai-actions button:first-child:hover { background:var(--hover) }
.dai-row i { width:6px; height:6px; margin:6px 3px 0; background:var(--result,${approvalAccent}); border-radius:50%; flex:none }
.dai-row > span { min-width:0 }
.dai-row bdi,.dai-source bdi { display:block; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.dai-row small { display:flex; align-items:baseline; gap:4px; font-size:11px; line-height:16px; color:var(--muted) }
.dai-row small span { flex:none }
.dai-row[data-result] small span { color:color-mix(in srgb,var(--result) 60%,var(--ink)) }
.dai-row[data-result=allowed-once] { --result:var(--dsw-alias-state-success-primary) }
.dai-row[data-result=rejected] { --result:var(--dsw-alias-state-error-primary) }
.dai[data-wide=false] { flex:none }
.dai .dai-badge { display:flex; align-items:center; justify-content:center; gap:3px; width:36px; height:36px; font-size:12px }
.dai-shortcut span { display:none }
@media (min-width:360px) { .dai-shortcut[data-overlay=true] span { display:block; max-width:8em; white-space:nowrap; text-overflow:ellipsis; overflow:hidden } }
.dai-shortcut { display:none; align-items:center; justify-content:center; gap:4px; padding:0 6px; min-height:32px; pointer-events:auto; cursor:pointer; color:${approvalAccent}; background:transparent; border:0; border-radius:8px; font-size:13px; font-variant-numeric:tabular-nums; -webkit-app-region:no-drag }
.dai-shortcut[data-overlay=true] { position:absolute; right:52px; top:9px }
body:has([data-slot="shell.leading"]):not(:has([inert] [data-slot="shell.leading"])) .dai-shortcut { display:inline-flex }
body:has(.dai-shortcut[data-overlay=false]) .dai-shortcut[data-overlay=true] { display:none }
.dai-shortcut:hover { background:var(--dsw-alias-interactive-bg-hover) }
.dai-queue[popover] { inset:auto auto 54px 56px; box-sizing:border-box; width:min(280px,80vw); background:var(--panel); color:var(--ink); border:0; box-shadow:var(--dsw-shadow-lv2); border-radius:14px; padding:6px }
.dai-modal { position:fixed; inset:0; width:100%; height:100%; max-width:none; max-height:none; padding:0; margin:0; border:0; background:transparent; overflow:hidden; color:var(--ink); font:inherit; user-select:text }
.dai-modal::backdrop { background:transparent }
.dai-modal[open]:not([data-phase=closing]) { background:var(--dsw-alias-bg-mask-1) }
.dai-modal > div { display:flex; position:absolute; box-sizing:border-box; overflow:hidden; background:var(--panel); box-shadow:0 0 0 1px var(--dsw-alias-border-l1),var(--dsw-shadow-lv2) }
.dai-panel { --pad:18px; flex-direction:column; border-radius:20px }
.dai-panel header,.dai-source,.dai-panel footer { flex:none; display:flex; gap:8px; align-items:center; padding:0 var(--pad) }
.dai-panel header { padding-top:14px }
.dai-panel h2 { flex:1; font-family:inherit; font-size:16px; line-height:24px; font-weight:500; outline:none }
.dai-panel header button { width:28px; height:28px; display:grid; place-items:center; color:var(--sub) }
.dai-source { margin:2px 0 12px; color:var(--muted); font-size:13px; line-height:22px }
.dai-source button { display:flex; min-width:0; gap:4px; color:var(--sub); max-width:75% }
.dai-body { padding:0 var(--pad); min-height:0; overflow:auto; overscroll-behavior:contain; overflow-anchor:none; overflow-wrap:anywhere }
.dai-body pre { padding:12px 14px; white-space:pre-wrap; overflow-wrap:anywhere; font:13px/20px ui-monospace,monospace; background:var(--hover); border-radius:12px }
.dai-body p { margin-top:10px; line-height:22px; white-space:pre-wrap }
.dai-body pre[id] { margin-top:12px; font-size:12px }
.dai-body .dai-hint { margin-top:10px; color:${approvalAccent}; font-size:13px; line-height:22px; text-align:start }
.dai-panel [role=alert] { flex:none; max-height:30%; overflow:auto; margin:6px var(--pad) 0; color:var(--dsw-alias-state-error-primary,var(--sub)); font-size:13px }
.dai-panel footer { padding-block:6px 10px; font-size:13px; color:var(--sub) }
.dai-panel footer button { min-height:30px }
.dai-panel.short header { padding-top:5px }
.dai-panel.short .dai-source { margin-block:0 4px }
.dai-panel.short footer { padding-block:0 4px }
.dai-panel.short pre { padding:6px 8px }
.dai-actions { padding:5px; gap:6px; border-radius:16px; width:max-content }
.dai-actions.reverse { flex-direction:row-reverse }
.dai-actions button { height:36px; padding:0 16px; line-height:22px; border-radius:11px; white-space:nowrap; box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l3) }
.dai-actions button:last-child { background:var(--dsw-alias-button-primary-fill); color:var(--dsw-alias-label-primary-foreground); box-shadow:none }
.dai-actions button:last-child:hover { background:var(--dsw-alias-button-primary-hover) }
@media (prefers-reduced-motion:no-preference) {
  .dai-modal { transition:background-color 100ms ease-out }
  @starting-style { .dai-modal[open]:not([data-phase=closing]) { background:transparent } }
  .dai-row[data-result] { animation:dai-confirm .7s ease-out }
  @keyframes dai-confirm { from { background:color-mix(in srgb,var(--result) 12%,transparent) } }
}
@media (prefers-reduced-motion:reduce) { .dai-queue svg { transition:none } }
`
