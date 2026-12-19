# dsh-approval-inbox

[English](README.md)

在 **侧栏中控台**（`@miorin/dsh-activity-hub`）集中处理各会话的工具审批。

适用于 DeepSeek Harness Web `0.3.0-rc.4`。
需配合 `@miorin/dsh-activity-hub`（随 **列表模块化改良计划** 一并启用），并保留内置的审批与侧栏插件。

从源码构建时，先在 `../../packages/dsh-interaction-ui` 运行 `pnpm install --frozen-lockfile`，
再在本插件目录运行同一命令。
共享组件随客户端打包，无需单独安装到 DSH。
从 **插件** > **添加插件** 选择本目录，也可用 `install_bundle` 安装。
插件显示为 **侧栏待审批**，在插件列表中可以停用。

点「审批」可原地展开审阅浮层并选择拒绝或仅允许一次，按 Esc 或点空白处可保留请求。
当前会话等待审批时仍可继续编辑草稿，输入框下方的小入口可按需展开原生审批卡。
未启用侧栏中控台时，本插件不会拦截原生审批卡，并在详情页提示先启用侧栏中控台。
停用插件会恢复原生展示，待处理请求不会因此得到答复。

提问和计划审阅的侧栏入口已迁到独立插件 `@miorin/dsh-question-inbox`。
旧版中控台仍支持工具审批。要在侧栏查看提问和计划审阅，请升级中控台并启用该插件。
来源会话中的原生卡片始终可用。

[项目文档](docs/README.md)
