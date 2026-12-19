# 项目文档

- [产品设计](../DESIGN.md)记录目标体验与成功标准。
- [项目约定](../AGENTS.local.md)记录开发与验证规则。
- [使用说明](../README.zh.md)介绍安装、操作和可见范围。
- [验证记录](verification.md)列出本地检查、隔离测试和需要在升级后复验的行为。
- [版本记录](../CHANGELOG.md)列出每个版本的变化。

## 宿主与中控台接口

客户端从 `uiSession.pendingInteractions` 取每个会话当前优先显示的请求。
每个请求对象共用一个行号和首次可答复时间。
`question` 和 `plan-review` 订阅原生卡片状态，仅在答复通道可用时入列。
点击时复核请求并调用 `uiWorkspace.openSession`。
卡片隐藏、替换、关闭或中控台停用时释放相应订阅。

仅工具审批在点击决定时核对会话、对象身份和 `answerable`，对同一对象调用 `answer`。
不持久化决定或参数，不注册新的审批监听器。
详情从已加载的会话事件中按工具名和 `callId` 关联参数。

审批插件在构建时引入 `@miorin/dsh-interaction-ui`。
共享组件提供常驻编辑器下方的提示、来源、浮层布局、焦点和收起动画，审批插件负责选择安全按钮顺序、
校验真实点击和请求身份、提交、导航与回执。
本地开发先构建共享包，再安装插件的 `file:` 开发依赖。
调整共享包后重新构建两者并核对插件产物。

本插件不在 `package.json` 的 `dsh.client.inject` 中硬依赖 `@miorin/dsh-activity-hub`，
而是在运行时通过 `ctx.inject(['sidebarActivityHub'], ...)` 弱连接中控台 v1 服务：

- 中控台在线时以 `subscribeWhen: 'always'` 注册一个待处理交互数据源。
  仅工具审批挂载原位审阅浮层并接管 `conversation.composer`，保持原编辑器可见，
  按需展开内置 `conversation.approval.card`。
- 中控台离线或未安装时：自动释放 `conversation.composer` 接管以回退 DSH 原生审批卡，
  并在 `plugins.bundle.config` 详情页展示启用侧栏中控台的引导提示。
