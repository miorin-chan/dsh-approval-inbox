# dsh-approval-inbox

[简体中文](README.zh.md)

Collects tool approvals, questions and plan reviews across sessions in **Activity hub** (`@miorin/dsh-activity-hub`).

Built for DeepSeek Harness Web `0.3.0-rc.4`. Requires `@miorin/dsh-activity-hub` (installed together
in **List Modular Improvement Plan**) alongside the built-in approval and sidebar plugins.

For source builds, run `pnpm install --frozen-lockfile` in `../../packages/dsh-interaction-ui` first,
then in this checkout.
The compiled client includes the shared UI.
In **Plugins** > **Add plugin**, choose this directory or use `install_bundle` for it.
The bundle appears as **Approval inbox**.
Disable it in **Plugins** to unload it.

Select **Question** or **Plan review** to open the original session and use its native card.
Each session contributes its current actionable request, with one row per question batch.
Hidden cards and read-only answer history stay out of the pending count.

Select **Approval** to open the anchored review panel and choose **Reject** or **Allow once**,
or press **Esc** to leave it pending.
You can keep typing while the current session waits;
a compact disclosure below the editor opens the native approval card.
Click the session name to inspect context. If **Activity hub** is not enabled,
this plugin leaves DSH's native approval card untouched and shows a setup hint on its detail page.
Disabling this plugin restores the built-in presentation and leaves outstanding requests alone.

[Project documentation](docs/README.md)
