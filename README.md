# dsh-approval-inbox

[简体中文](README.zh.md)

Review tool approvals across sessions in **Activity hub** (`@miorin/dsh-activity-hub`).

Built for DeepSeek Harness Web `0.3.0-rc.4`. Requires `@miorin/dsh-activity-hub` (installed together
in **List Modular Improvement Plan**) alongside the built-in approval and sidebar plugins.

For source builds, run `pnpm install --frozen-lockfile` in `../../packages/dsh-interaction-ui` first,
then in this checkout.
The compiled client includes the shared UI.
In **Plugins** > **Add plugin**, choose this directory or use `install_bundle` for it.
The bundle appears as **Approval inbox**.
Disable it in **Plugins** to unload it.

Select **Approval** to open the anchored review panel and choose **Reject** or **Allow once**,
or press **Esc** to leave it pending.
You can keep typing while the current session waits.
A compact disclosure below the editor opens the native approval card.
Click the session name to inspect context. If **Activity hub** is not enabled,
this plugin leaves DSH's native approval card untouched and shows a setup hint on its detail page.
Disabling this plugin restores the built-in presentation and leaves outstanding requests alone.

Question and plan review entries have moved to `@miorin/dsh-question-inbox`.
Older versions of **Activity hub** still support tool approvals.
To see questions and plan reviews in the sidebar, update **Activity hub** and enable the separate plugin.
The native cards remain available in their original sessions.

[Project documentation](docs/README.md)
