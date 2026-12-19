# 项目文档

- [产品设计](../DESIGN.md)记录目标体验与成功标准。
- [项目约定](../AGENTS.local.md)记录开发与验证规则。

- [使用说明](../README.zh.md)介绍安装、操作和可见范围。
- [验证记录](verification.md)列出本地检查、隔离测试和需要在升级后复验的行为。
- [版本记录](../CHANGELOG.md)列出每个版本的变化。

## 宿主接口

客户端从 `uiSession.pendingInteractions` 取每个会话当前优先显示的请求，过滤出可答复的工具审批。
点击决定时再核对会话、对象身份和 `answerable`，对同一对象调用 `answer`。
不持久化决定或参数，不注册新的审批监听器。
详情从已加载的会话事件中按工具名和 `callId` 关联参数。

`sidebar.footer.action` 承载列表，`conversation.session.header.utilities` 和 `shell.overlay` 补充窄屏入口。
`conversation.composer` 链只匹配工具审批。
插件通过插槽样式保持原编辑器可见，按需展开内置 `conversation.approval.card`。
此样式依赖 0.3.0-rc.4 中原编辑器所在的插槽层级，宿主升级后应复测输入与选区。
