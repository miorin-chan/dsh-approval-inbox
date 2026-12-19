export const approvalAccent = 'var(--dsw-alias-state-warn-primary)'

export const reviewStyles = `
.dai-modal { --muted:var(--dsw-alias-label-tertiary); --sub:var(--dsw-alias-label-secondary); --hover:var(--dsw-alias-interactive-bg-hover); --panel:var(--dsw-specific-input-major); --ink:var(--dsw-alias-label-primary); position:fixed; inset:0; width:100%; height:100%; max-width:none; max-height:none; padding:0; margin:0; border:0; background:transparent; overflow:hidden; color:var(--ink); font:inherit; font-size:14px; user-select:text }
.dai-modal::backdrop { background:transparent }
.dai-modal[open]:not([data-phase=closing]) { background:var(--dsw-alias-bg-mask-1) }
.dai-modal button { border:0; cursor:pointer; font:inherit; color:inherit; padding:0; background:transparent; border-radius:6px }
.dai-modal button:disabled { cursor:default }
.dai-modal :focus-visible { outline:1px solid var(--dsw-focus-ring-color,${approvalAccent}); outline-offset:-2px }
.dai-modal :is(h2,p,pre) { margin:0; padding:0 }
.dai-modal > div { display:flex; position:absolute; box-sizing:border-box; overflow:hidden; background:var(--panel); box-shadow:0 0 0 1px var(--dsw-alias-border-l1),var(--dsw-shadow-lv2) }
.dai-panel { --pad:18px; flex-direction:column; border-radius:20px }
.dai-panel header,.dai-source,.dai-panel footer { flex:none; display:flex; gap:8px; align-items:center; padding:0 var(--pad) }
.dai-panel header { padding-top:14px }
.dai-panel h2 { flex:1; font-family:inherit; font-size:16px; line-height:24px; font-weight:500; outline:none }
.dai-panel header button { width:28px; height:28px; display:grid; place-items:center; color:var(--sub) }
.dai-source { margin:2px 0 12px; color:var(--muted); font-size:13px; line-height:22px }
.dai-source button { display:flex; min-width:0; gap:4px; color:var(--sub); max-width:75% }
.dai-source bdi { display:block; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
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
@media (hover: hover) {
  .dai-panel button:hover,.dai-actions button:first-child:hover { background:var(--hover) }
  .dai-source button:hover { color:var(--sub) }
  .dai-actions button:last-child:hover { background:var(--dsw-alias-button-primary-hover) }
}
@media (prefers-reduced-motion:no-preference) {
  .dai-modal { transition:background-color 100ms ease-out }
  @starting-style { .dai-modal[open]:not([data-phase=closing]) { background:transparent } }
}
`
