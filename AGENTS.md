# zcode-autoresearch — 项目指令

## 项目是什么

为 zcode 制作 **autoresearch 插件**（自主实验循环：改代码 → 跑基准 → keep/discard → 重复）的仓库，同时承载配套的 openspec 规划与 adr-kit 决策记录。研究依据见 `docs/research/`。

## 仓库结构

| 目录             | 内容                                                                                                                                                                   | 性质               |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `plugin/`        | 插件本体：`.zcode-plugin/`、`mcp/`（server + lib）、`hooks/`、`skills/`、`commands/`、`scripts/`、`tests/`                                                             | 可修改             |
| `openspec/`      | `specs/`（主规范）、`changes/`（活动）、`changes/archive/`（已归档）                                                                                                   | 走 change 流程修改 |
| `adr/`           | adr-kit 四文件夹生命周期：`implemented/`（现役决策，全文读）、`proposed/`（未落地提案）、`rejected/`（反模式记忆）、`archived/`（退役历史，普通 git 历史，勿静默手改） | 走 adrkit 追加     |
| `docs/research/` | 研究报告（survey / field-test / pi-gap / next-steps / pi-parity-audit / zcode-source-verification / agent4sci-notes / change-queue-worth-fix）                         | 可补充             |
| `assets/`        | README 用图（banner 等），SVG 源文件直接入库                                                                                                                           | 可修改             |
| `archived/`      | 外部仓库 clone、临时资料与草稿（仓库的草稿本，往里丢东西不用犹豫）                                                                                                     | 可改、不进 git     |

## 按任务找入口

- 改插件**行为** → openspec change 流程，主规范在 `openspec/specs/`
- 查插件清单/市场字段 → `plugin/.zcode-plugin/plugin.json` 与根 `marketplace.json`；契约从仓库文件推导，不从记忆；与上游硬校验的一致性由 `tests/marketplace-contract.test.ts` 守护
- 查插件使用细节（MCP 工具参数、`.auto/` 会话状态、护栏机制）→ `plugin/README.md`（英文）/ `plugin/README_CN.md`（中文）
- 改 dashboard 页面 → 先读 `docs/design/dashboard.md`（数据口径、文案边界、视觉与交互验收）；行为仍走 openspec change。
- 懂设计取舍与已否决方向 → `adr/implemented/`（现役决策）与 `adr/rejected/`（已否决反模式）
- 背景研究 → `docs/research/`

上下文预算：先定位任务再读文件；`archived/` 与 `openspec/changes/archive/` 默认不整读。

## 铁律

1. **根目录 `archived/` 是草稿本**：这是临时资料夹。外部仓库 clone、调研残留、随手草稿都放这里，**可随意修改**，但**不进 git**。注意 `.gitignore` 写的是 `/archived/`（仅锚定根目录）：`adr/archived/` 是 adrkit 的退役决策目录（0.24 起无封条、无 MANIFEST），普通 git 历史、**必须进 git**，两者无关。正式内容别只存在根目录草稿本。
2. **零第三方依赖**：插件所有代码只允许 Node（≥24）标准库（`plugin/` 无 `package.json` 依赖、无 `node_modules`、无 `npm install` 流程）。hooks 与 MCP server 都是 `.ts`，由 Node 原生剥离类型直接运行（无构建步骤）。仓库根 `package.json` 仅存开发工具 devDependencies，不进 `plugin/`，不违反本条。
3. **隐私与引用卫生**：仓库内不得出现 API key、绝对路径、个人邮箱，文档与代码注释不得内嵌提交哈希；完整规则见 `docs/contributing.md`。
4. **插件改动走 openspec change**：任何行为变更先 `openspec new change`（propose → specs/design/tasks → `openspec validate --strict` → apply → archive），归档时 delta specs 合并进 `openspec/specs/`。
5. **关键决策用 adrkit**：平台可行性判定、插件形态/架构取舍、永久放弃的方向、跨 change 的语义约定，这四类必须进 `adr/implemented/`；单 change 内的实现取舍留在 change 的 design.md，不双写。命令与生命周期见下文「架构决策记录」。
6. **测试必须通过**：根目录 `npm test`（= 插件单测 `npm run test:plugin`，即 `cd plugin && node --test tests/*.test.ts`，加上 marketplace 契约检查 `npm run test:contract`；单文件直接传路径）。新增功能必须带测试；平时跑覆盖改动面的最小检查，提交前全量通过。
7. **提交纪律**：提交分批按逻辑单元（chore/docs/spec/feat），**同一文件只出现在一个提交里**；`.gitignore` 与 pre-commit/pre-push 钩子细节见 `docs/contributing.md`。
8. **版本与发布**：版本号双写 `plugin/.zcode-plugin/plugin.json` 与根 `marketplace.json`，由 `tests/marketplace-contract.test.ts` 守护；发布流程与当前基线见 `docs/release.md`。

## 架构决策记录

本仓库用 `adr-kit` 这个 npm 包管理架构级决策，记录保存在 `adr/` 目录（四文件夹生命周期见上表）。可以用 `adrkit list` 列出全部记录，`adrkit show <编号>` 读取某一条，`adrkit relevant <路径>` 查找与某文件相关的记录。

命令链：已落地决策用 `adrkit record "<title>" --raised-by human|agent --decided-by human|agent` 生成于 `adr/implemented/`（两个声明须如实标注：谁把决策摆上桌面、谁的判断拍板），补全 Problem/Decision/Alternatives/Consequences 后 `adrkit validate`；未落地方向先 `adrkit propose`，落地后 `adrkit implement` 转正拿编号；否决用 `adrkit reject`（进 `adr/rejected/` 留作反模式记忆）；退役/替换用 `adrkit archive`/`adrkit supersede`（进 `adr/archived/`，普通 git 历史，勿静默手改）。

记录是有代价的：每记一件事，就要在代码之外多维护一份真相源。但记录又是必要的——代码只是根因衍生的现象，知道根因却不记录，未来的 agent 只能从代码反猜。例行修改留给 Git 和测试；没有值得记的就跳过。何时记录的四问与写法见 `adrkit-propose`、`adrkit-record` 技能。任务中临时值得留痕但不值得开记录的想法，用 `adrkit note "<一行>"` 存入 `adr/notes.md`（生命周期之外，validate 不查，待后续塑形或删除）；误建的记录用 `adrkit delete` 移除（有引用时拒绝、不动 archived、编号记入 `adr/.decision-sequence` 永不复用）；adrkit 集成（`.agents/` 技能与命令）升级后用 `adrkit update` 刷新。

## 插件架构速览（改动前先读）

- **`plugin/mcp/server.ts`**：JSON-RPC stdio server，工具 init/run/log/review/export/clear；账本 `.auto/log.jsonl` 为 append-only 事实源。
- **`plugin/mcp/lib/`**：领域逻辑与 IO 辅助，包括 `experiment`（度量/方向/confidence/plateau/doom-loop）、`review`（段内只读复盘：基线/最佳保留/候选前沿/排除原因/补丁标签）、`ledger`（账本/segment/追加自愈）、`git`（commit/rollback）、`validate`（审计不变量）、`dashboard`（渲染）、`dashboard-server`（SSE）、`paths`（workingDir，配置失效时显式失败）、`bash`（跨平台 bash 定位/进程树终止/shell 引用）、`frozen`（写保护文件集合与路径键归一化）、`harness`（可编辑面留痕）、`spill`（基准日志溢出文件卫生）、`html`（HTML 转义，dashboard 渲染用）。
- **护栏四层**：checks（输出正确）→ 审计不变量（账本自洽）→ 漂移检测（基准 hash）→ 次级度量约束（代价维度）。
- **冻结语义**：写保护覆盖 `.auto/measure.sh`、`.auto/checks.sh`、`.auto/goal.md`、`.auto/scope.md`；冻结指「记录后不可改」，setup 首次创建放行、已存在则拒改（`frozen.ts` 是唯一事实源）。
- **规程层**：`skills/autoresearch/SKILL.md` 与 `references/loop-protocol.md` 定义循环规程与 harness 编辑步（二阶循环：有账本证据才改 surface，`goal.md`/`scope.md` 是根与围栏；segment 末至多写一条 `experience.md`，finalize 前人工并入项目 `AGENTS.md`）。
- **hooks/**：zcode hook 脚本（Stop 续跑、PreToolUse 写保护、记忆注入、SessionStart）；`hooks/examples/` 提供 before/after 迭代钩子现成示例（复制到 `.auto/hooks/` 改名 before.sh / after.sh）。
- **启动解析**：`plugin/scripts/launcher.mjs` 是 MCP server 与 hooks 的统一 Node 入口，注册命令为裸 `node`（`AUTORESEARCH_NODE_BIN` 覆盖 → PATH → nvm（POSIX `$NVM_DIR` / Windows `%NVM_HOME%`，最新优先）→ 固定安装位，主版本门 ≥24；stdout 属 JSON-RPC 通道，诊断只走 stderr）。
- **技能与命令**：`skills/autoresearch/`（循环规程 + references）、`skills/autoresearch-hooks/`（钩子教学）、`commands/`（autoresearch/export/clear/off/finalize，finalize 配套 `scripts/finalize.sh`）。

## 设计约束（历史决策，改动需谨慎）

- 平台不可行（勿再投入）：无限 auto-resume（zcode 无会话注入）、确定性 compaction（无 PreCompact 事件）、TUI widget/overlay（无 UI 扩展点）。这些方向的最终形态是 Stop 3 次窗口、memory-inject、有界 Cron 自唤醒与浏览器 dashboard（见 ADR-3/4/7；注意 ADR-8 已部分翻案：Desktop 有官方页面扩展点，MCP Apps 只读 dashboard 判定可行、待宿主 Release 接入，TUI overlay 判定不变）。
- 信号均 advisory（plateau/doom-loop/drift 警告），除非属于明确硬校验（审计不变量、次级度量约束）。决策权留给 agent 与用户。
- 护栏威胁模型 = 合作但会犯错的 Agent（ADR-11）：护栏语义是数据完整性 + 错误引导，非对抗防作弊；护栏类 change 须引现场事故证据，红队构造的纯假设旁路只留 known-boundary 文档不开 change；review 提问轴 help-first（哪里卡住 / 困惑 / 浪费轮次 / 信号读不懂）。

## 常用命令

```bash
npm install                                  # 首次克隆后安装开发工具并启用 pre-commit 钩子
npm run lint / npm run lint:fix              # ESLint 检查 / 自动修复
npm run fmt / npm run fmt:check              # Prettier 格式化 / 检查
npm test                                     # 全量测试（插件单测 + marketplace 契约检查 tests/marketplace-contract.test.ts）
openspec validate --specs                    # 主规范校验
openspec validate --strict <change>          # change 校验
adrkit validate                              # 决策记录校验
```

CI（GitHub Actions，`.github/workflows/ci.yml`）按 scripts/docs-only.sh 分流。仅展示文档和图片变更时检查文档格式和仓库契约。其余变更及手动触发时，Ubuntu 跑 lint + fmt:check + typecheck + adrkit/openspec validate（主规范与活动 change），并在 Ubuntu / macOS / Windows 三平台跑 npm test（Windows 分支代码无法在 Linux runner 上执行，macOS 覆盖 BSD userland 与 bash 3.2），Node 24；`concurrency` 取消同 ref 的旧运行。
