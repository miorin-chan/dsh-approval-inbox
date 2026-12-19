# dsh-approval-inbox

[简体中文](README.zh.md)

Review and answer pending tool approvals across sessions from the sidebar.

Built for DeepSeek Harness Web 0.3.0-rc.4.
Keep the built-in approval and sidebar plugins enabled.

Run `pnpm install` in the source checkout to build it.
In **Plugins** > **Add plugin**, choose this directory or use `install_bundle` for it.
The bundle appears as **Approval inbox**.
Disable it in **Plugins** to unload it.

Open **Approvals** near the bottom of the sidebar, then select one request.
When the sidebar is collapsed, use the count on the rail or at the top right of a narrow window.
You can keep typing while the current session waits.
A disclosure below the editor opens the native approval card.
Check its source and tool. Choose **Reject** or **Allow once**, or press Escape to leave it pending.
Click the session name for context.
The list reflects the top pending interaction in each session visible to this client.
Time starts at first observation.
If the call arguments are unavailable, inspect the original conversation before deciding.
Disabling this plugin restores the built-in presentation and leaves outstanding requests alone.

[Project documentation](docs/README.md)
