# Proposal

## Why

2026-11-15 现场复现出一批回归（每处均在账本/日志留有事故证据）：guard-frozen 对 Codex 式 `Move File: old → new` 双端点补丁放行冻结文件搬迁；memory-inject 将模型写入的 description/asi 字段无界注入后续每个 prompt；dashboard-server 应答任意 Host 头（DNS rebinding 可达账本端点）；dashboard 趋势图的 segment 标签是唯一未过 escapeHtml 的账本字段；`ensureSessionStateIgnored` 向缺行尾换行的 exclude 文件拼接声明破坏既有规则；回滚的 reset/clean 失败以异常吞掉 residual 审计（Windows 文件锁为已知诱因）；rebuildState 接受手改的字符串 metric 致 `best−baseline` 为 NaN 流入钩子载荷；`plateauMinImprovement` 经 `Number()` 强转后 0/null 被当作合法阈值（plateau 检测静默失效）；checks 判定漏掉 Windows 致命 NTSTATUS 的大负数退出码（误否决 keep）；钩子进程退出但 stdio 被后代滞留时被误报为超时；`clear_experiments` 是唯一不广播 dashboard 刷新的账本写入方；JSON-RPC 层静默丢弃非对象帧与批量帧（调用方永久挂起）、`ping` 被当未知方法；`resolveWorkCwd` 对顶层标量 config.json 抛裸 TypeError 使 server 启动即崩；launcher 在 Linux deb 安装位（`/usr/bin`）找不到 Node（GUI 启动不继承登录 PATH）。

## What Changes

- **冻结写保护**：ApplyPatch 目标解析剥离成对引号；`*** Move File: old → new` 双端点分别解析并各自比对冻结键（搬迁冻结记录与原地改写同等破坏）。
- **记忆注入有界化**：recent-runs 区的 description 与 asi 三字段（hyp/next/rollback）与弃用理由同预算截断（120 字符）。
- **dashboard server Host 校验**：live server 仅应答 loopback Host（`127.0.0.1` / `localhost`），其它 Host 返回 403。
- **dashboard segment 转义**：趋势图 SVG 与汇总 meta 的 segment 标签（账本可手改字段）过 escapeHtml。
- **exclude 声明换行愈合**：`.git/info/exclude` 缺行尾换行时先补换行再追加 `.zcode`。
- **回滚清理失败显式化**：`rollbackWorkingTree` 的 reset/clean 失败不再抛异常吞审计，而是以 `cleanupError` 命名事实随返回呈现，server 侧写 stderr 诊断；residual 审计无条件执行。
- **状态重建度量口径**：rebuildState 对 baseline/best 仅接受有限数字 metric（对齐 rebuildHistory/validateLedger），手改字符串不再产生 NaN。
- **plateau 阈值口径**：`plateauMinImprovement` 仅接受有限正数；0、null、空串、布尔等一律回退默认（0 阈值等价于关闭检测）。
- **checks 判定口径**：负数退出码（Windows 致命 NTSTATUS 呈现为大负有符号整数）与 null、≥126 同列为 infra，不否决 keep。
- **钩子结算纪律**：钩子进程已退出但 stdio 被后代滞留时，按 exit 事件结果在一个有界宽限内结算返回，不再误报/误杀为超时。
- **clear 广播**：`clear_experiments` 删除账本后广播 dashboard 更新，live 页不再滞留已清空会话。
- **JSON-RPC 协议卫生**：非对象帧响应 `-32600`；批量数组逐成员 dispatch；`ping` 以空结果应答。
- **config.json 顶层防御**：解析结果为 null/标量时与不可解析 JSON 同径（回退项目目录 + stderr 诊断），不再裸崩。
- **launcher 候选扩充**：POSIX 固定安装位新增 `/usr/bin/node`、`/usr/bin/nodejs`。

示例钩子（`learnings-journal.sh` 折叠 description 换行、`anti-thrash.sh` 阈值经 argv 传入）与文档同步（AGENTS.md/README 中英/research 两篇）随附，不构成规范语义变更。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `autoresearch/guardrails`：checks 判定定义纳入负数退出码；冻结写保护的 ApplyPatch 双端点与引号剥离；实验记忆注入的自由文本字段截断预算。
- `autoresearch/experiment-loop`：plateau 校准阈值与状态重建度量口径；exclude 声明的换行愈合；回滚清理失败显式化；诊断纪律扩展（非对象帧 -32600、批量 dispatch、ping、config.json 顶层标量）；钩子结算纪律。
- `autoresearch/dashboard`：live server Host 校验与 clear 广播；segment 字段转义。
- `autoresearch/runtime`：launcher 固定安装位新增 `/usr/bin` 两个候选。

## Impact

- 代码：`plugin/hooks/guard-frozen.ts`、`plugin/hooks/memory-inject.ts`、`plugin/mcp/server.ts`、`plugin/mcp/lib/{git,ledger,paths,dashboard,dashboard-server}.ts`、`plugin/scripts/launcher.mjs`、`plugin/hooks/examples/{after/learnings-journal.sh,before/anti-thrash.sh}`。
- 测试：`plugin/tests/{git,ledger,paths,dashboard,dashboard-server,hooks,mcp-integration}.test.ts` 各增回归用例。
- 文档：AGENTS.md、README（中英）、plugin README（中英）、`docs/research/{pi-gap-analysis,zcode-source-verification}.md`。
- 兼容性：全部为防御性收紧或误报修复，无破坏性接口变更；`plateauMinImprovement: 0` 的既有配置将从「阈值 0」转为「回退默认 0.01」（该取值下检测本就永不触发，属纠偏而非破坏）。
