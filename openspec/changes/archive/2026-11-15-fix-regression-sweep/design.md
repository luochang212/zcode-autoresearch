# Design

## Context

实现已先于本 change 存在（2026-11-15 回归修复批次，逐处带现场证据注释与回归测试），本 change 补齐规划记录并对齐主规范。设计文档因此记录的是**已验证的取舍**与两处审查中补齐的缺口，供归档后追溯。护栏威胁模型遵循 ADR-11（合作但会犯错的 Agent），修复目标是数据完整性与错误引导，非对抗防作弊。

## Goals / Non-Goals

**Goals:**

- 每处修复对齐既有同层语义（如 rebuildState 对齐 rebuildHistory/validateLedger 的「有限数字才算测量」；钩子结算对齐基准命令的 settle 纪律；exclude 追加对齐账本追加的换行愈合）。
- 修复方向一律取 fail-safe（更严不更松）：引号剥离只会使路径更像冻结键；Host 校验只收紧不过放。
- 静默失效类缺陷（plateau 0 阈值、cleanupError 吞审计、非对象帧丢弃）优先「响亮呈现」而非「悄悄纠偏」。

**Non-Goals:**

- 不引入第三方依赖（铁律 2），不改账本 schema 的既有字段语义。
- 不处理 JSON-RPC 批量响应的数组聚合形态（MCP 明确不用批量，此处仅为鲁棒性兜底，逐成员应答即可）。
- 示例钩子（learnings-journal / anti-thrash）为教学资产，不进规范。

## Decisions

- **D1 Move File 双端点与引号剥离**：Codex 方言把 `old → new` 写在同一行，旧解析把它当单一路径，`resolve()` 产出伪键使冻结源漏网。修复在解析层拆箭号两端各自比对，并在比对前剥离成对引号。备选：在冻结键侧做模糊匹配——拒绝，误伤面不可控；解析层拆分是确定性修复。
- **D2 记忆注入 120 字符截断**：与弃用理由清单的既有预算同值，不新增参数。备选：按字段定制预算——拒绝，多一套口径多一份维护，advisory 注入不需要精度。
- **D3 Host 校验白名单**：仅放行 `127.0.0.1:<port>` 与 `localhost:<port>`（live 页自身的两种打开方式）。备选：校验 Origin/Referer——拒绝，curl 等无 Origin 的合法客户端会被误伤，Host 校验已封死 DNS rebinding 的主通道。
- **D4 cleanupError 而非异常**：`git reset`/`git clean` 失败先改为捕获，residual 审计无条件执行；失败以 `cleanupError` 命名字段随返回呈现，server 侧写 stderr。备选：把 cleanupError 写入账本 run 行——拒绝，账本 schema 变更影响面大且该信息是诊断而非事实记录（审查中补齐：初版实现只做了捕获，server 未消费返回值，属死代码，本 change 补上 stderr 接线与单元测试）。
- **D5 plateau 0 值回退默认**：幅度语义的比较量值恒非负，0 阈值使判定永不触发（静默关闭）。`Number()` 强转还会把 null/空串/布尔吞成 0，故改用严格类型判断 + `>0`。既有配置若显式为 0，行为从「永不触发」变为「默认 1%」——两者中只有后者符合用户写配置时的意图，属纠偏。
- **D6 负退出码为 infra**：Windows 致命 NTSTATUS 以大负有符号整数呈现，数值上小于 126 却不是判定。`exitCode >= 0` 一并挡住，与 POSIX 侧 signal 终止（null）语义对齐。
- **D7 钩子 settle 与基准 settle 同构**：`exit` 事件统一武装 1s fallback（不再仅超时路径），`close` 或 fallback 先到者结算；resolve 幂等 + clearTimeout 保证双路径不重入。
- **D8 协议卫生**：非对象帧 `-32600`、批量逐成员 dispatch、`ping` 空结果。备选：严格按 JSON-RPC 2.0 把批量响应聚合为数组——拒绝，MCP 禁用批量，逐成员应答足够且实现简单。
- **D9 config.json 顶层防御**：`JSON.parse` 合法返回 null/标量，读 `.workingDir` 前加对象性检查，与不可解析 JSON 同径（回退 + stderr），不新增失败模式。
- **D10 launcher `/usr/bin` 候选**：apt/dnf/官方 deb 的安装位，GUI 启动不继承登录 PATH 时是最后兜底；置于 Homebrew/`/usr/local/bin` 之后不影响既有解析顺序。诊断文案同步列出。

## Risks / Trade-offs

- [D3 Host 白名单可能挡住经非标准主机名访问 live 页的方式（如自定义 hosts 别名）] → 403 文案自释「loopback host expected」，用户可改用 127.0.0.1/localhost 打开；live URL 本就返回 127.0.0.1 形态。
- [D5 使显式配置 0 的既有会话语义改变] → 该取值下检测本就永不触发，无任何会话依赖「永不触发」作为功能；delta spec 已载明回退口径。
- [D7 fallback 以 1s 宽限结算，滞留后代进程不在此路径被杀] → 与基准 settle 同一既有边界（进程组 kill 仅在超时路径），钩子为 30s 短命进程，可接受。
- [批量逐成员应答与 JSON-RPC 2.0 的批量响应聚合形态不完全一致] → MCP 传输不使用批量；此路径仅为鲁棒性兜底，delta spec 按逐成员应答表述。
- [cleanupError 测试依赖 POSIX 权限注入（chmod 0500）] → win32 与 root 环境显式 skip；Windows 侧真实诱因（文件锁）无法在 Linux/macOS CI 复现，机制（捕获 + 命名事实）已由该测试覆盖。

## Migration Plan

纯插件内修复，无数据迁移。已实现并全量测试通过（272 单测 + 契约检查 + lint + typecheck），按 tasks.md 核对后归档。回滚策略：revert 对应提交即可，账本与配置向后兼容。

## Open Questions

（无）
