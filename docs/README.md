# 项目文档

- [产品设计](../DESIGN.md)记录目标体验与成功标准。
- [项目约定](../AGENTS.local.md)记录开发与验证规则。
- [使用说明](../README.zh.md)介绍安装、操作和可见范围。
- [验证记录](verification.md)列出本地检查、隔离测试和需要在升级后复验的行为。
- [版本记录](../CHANGELOG.md)列出每个版本的变化。

## 宿主与中控台接口

客户端从 `uiSession.pendingInteractions` 获取当前可处理的 `approval`，每个请求对象仅分配一次行号和首次可处理时间。
`question` 和 `plan-review` 由独立插件 `@miorin/dsh-question-inbox` 采集，本插件不读取或订阅这些卡片。

用户点击决定时核对会话、对象身份和 `answerable`，对同一对象调用 `answer`。
不持久化决定或参数，不注册新的审批监听器。
详情从已加载的会话事件中按工具名和 `callId` 关联参数。

审批插件在构建时引入 `@miorin/dsh-interaction-ui`。
共享组件提供常驻编辑器下方的提示、来源、浮层布局、焦点和收起动画，审批插件负责选择安全按钮顺序、
校验真实点击和请求身份、提交、导航与回执。
本地开发先构建共享包，再安装插件的 `file:` 开发依赖。
调整共享包后重新构建两者并核对插件产物。

插件在运行时通过 `ctx.inject(['sidebarActivityHub'], ...)` 连接中控台 v1 服务。

- 支持 `registerConditionalSource` 的中控台以 `dsh-approval-inbox.approval` 注册审批源，
  指定 `['dsh-approval-inbox']` 作为互斥来源。
  旧版混合源存在时由中控台隐藏新来源。
- 旧版中控台通过 `registerSource` 注册，沿用 `dsh-approval-inbox`，由同名替换避免重复审批。
  该路径只采集审批，提问和计划审阅需升级中控台并启用独立插件。
- 两种路径都使用 `subscribeWhen: 'always'`。
  中控台首次订阅 `items` 时才连接会话并接管工具审批的 `conversation.composer`，
  保持原编辑器可见，按需展开内置 `conversation.approval.card`。
  最后一位订阅者退出时，释放会话监听、计时器、浮层选择和输入接管。
  恢复订阅后继续递增行号，避免旧入口激活其他审批。
- 中控台离线或未安装时，自动释放 `conversation.composer` 接管以回退 DSH 原生审批卡，
  并在 `plugins.bundle.config` 详情页展示启用侧栏中控台的引导提示。
