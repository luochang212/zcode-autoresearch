# Tasks

> 说明：实现先于本 change 存在（2026-11-15 回归批次），任务清单作为核对单使用；全部项已完成并经下述验证，故勾选为 done。

## 1. 冻结写保护与记忆注入（hooks）

- [x] 1.1 `guard-frozen.ts`：ApplyPatch 目标解析剥离成对引号、`Move File: old → new` 双端点拆分各自比对（验证：`plugin/tests/hooks.test.ts` 新增 Move File 搬迁 deny + 引号目标 deny + 非冻结搬迁放行三断言，通过）
- [x] 1.2 `memory-inject.ts`：recent-runs 的 description 与 asi 三字段按 120 字符截断（验证：`plugin/tests/hooks.test.ts` 新增长字段截断用例——无 150 连续原文、含 120+省略号形态，通过）

## 2. dashboard 渲染与 live server

- [x] 2.1 `dashboard.ts`：趋势图 SVG 与汇总 meta 的 segment 标签过 escapeHtml（验证：`plugin/tests/dashboard.test.ts` 新增 segment 注入用例断言转义输出，通过）
- [x] 2.2 `dashboard-server.ts`：请求 Host 头校验，非 loopback 主机名返回 403（验证：`plugin/tests/dashboard-server.test.ts` 新增外来 Host 403 + loopback 正常访问用例，通过）

## 3. git 与账本语义

- [x] 3.1 `git.ts`：`ensureSessionStateIgnored` 追加前愈合缺失行尾换行（验证：`plugin/tests/git.test.ts` 新增 `node_modules` 无换行 → `node_modules\n.zcode\n` 用例，通过）
- [x] 3.2 `git.ts`：`rollbackWorkingTree` 的 reset/clean 失败捕获为 `cleanupError`，residual 审计无条件执行（验证：`plugin/tests/git.test.ts` 新增 chmod 0500 注入 `git clean` 失败用例（POSIX 非 root，win32/root skip），通过）
- [x] 3.3 `server.ts`：消费 `rb.cleanupError` 写 stderr 诊断（审查补齐：初版未接线属死代码）（验证：接线 + 3.2 用例共同覆盖机制，stderr 输出与 git.ts 诊断纪律同构）
- [x] 3.4 `ledger.ts`：rebuildState 仅接受有限数字 metric 参与 baseline/best（验证：`plugin/tests/ledger.test.ts` 新增手改字符串 metric → baseline/best/confidence 全 null 用例，通过）
- [x] 3.5 `ledger.ts`：`plateauCalibration` 仅接受有限正数，0/null/空串/布尔回退默认（验证：`plugin/tests/ledger.test.ts` 新增四坏值 + 0.02 合法值用例，通过）

## 4. server 协议与运行时

- [x] 4.1 `server.ts`：checks 判定纳入 `exitCode >= 0`（负数 NTSTATUS 为 infra）（验证：代码审查 + 现有 checks 用例全绿；Windows 真实 NTSTATUS 无法在 POSIX CI 复现，机制与 null/≥126 同径）
- [x] 4.2 `server.ts`：钩子结算 fallback 改为 exit 事件统一武装（滞留后代不再误报超时）（验证：现有钩子用例全绿；误杀路径与基准 settle 同构，见 design D7）
- [x] 4.3 `server.ts`：`clear_experiments` 删除账本后广播 dashboard 更新（验证：代码接线，与 init/log 广播同函数 `broadcastDashboardUpdate`）
- [x] 4.4 `server.ts`：非对象帧响应 -32600、批量数组逐成员 dispatch、`ping` 空结果应答（验证：`plugin/tests/mcp-integration.test.ts` 新增协议卫生用例（标量/字符串/批量/pong）+ 既有 ping 用例改用真未知方法，通过）
- [x] 4.5 `paths.ts`：config.json 顶层 null/标量回退项目目录 + stderr 诊断（验证：`plugin/tests/paths.test.ts` 新增 `null` config 用例断言回退与诊断文案，通过）
- [x] 4.6 `launcher.mjs`：POSIX 固定候选新增 `/usr/bin/node`、`/usr/bin/nodejs`，stderr 搜索清单同步（验证：代码审查 + `--resolve` 逻辑核对；候选探测由既有版本门机制覆盖）

## 5. 文档与示例资产

- [x] 5.1 示例钩子：`learnings-journal.sh` 折叠 description 换行、`anti-thrash.sh` 阈值经 argv 传入（验证：脚本逻辑审查，教学资产不进规范）
- [x] 5.2 文档同步：AGENTS.md（研究目录清单 + ADR-8 翻案注记）、README 中英（compact matcher 预留位说明）、plugin README 中英（launcher 候选、Console 风格、clear 清除条件）、`docs/research/{pi-gap-analysis,zcode-source-verification}.md`（路径迁移与 matcher 现状）

## 6. 质量门禁（归档前复核）

- [x] 6.1 全量测试：`npm test`（272 插件单测 + 契约检查 7/7）全部通过，fail 0
- [x] 6.2 静态检查：`npm run lint` 与 `npm run typecheck` 通过（修复 mcp-integration.test.ts 的 `second.id` 可选类型缺陷后复验）
- [x] 6.3 `openspec validate --strict fix-regression-sweep` 通过；delta specs 与主规范 requirement 全文对齐
