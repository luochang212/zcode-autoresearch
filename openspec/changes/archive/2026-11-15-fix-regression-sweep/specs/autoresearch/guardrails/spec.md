# Spec Delta

## MODIFIED Requirements

### Requirement: checks 正确性背压

当 `.auto/checks.sh` 存在时，`run_experiment` SHALL 在 benchmark 通过后自动执行它，并把 checks 结果作为「待记录」状态持久化到 `.auto/config.json`（`pendingChecksFailed`：checks 产生**判定**且判定为失败时为 true，其余为 false。判定指脚本运行到完成并以 0（通过）或 1–125（判定失败）退出；负数退出码（Windows 致命 NTSTATUS 以大负有符号整数呈现，如 `-1073741510`）、126/127（不可执行/不存在）、null（被信号终止）及更大的致命退出码表示门禁未产生判定，属基础设施故障（infra），SHALL NOT 置位该状态（不否决 keep），并 SHALL 在返回中如实呈现 `verdict: false` 供 agent 披露），MCP server 重启后仍有效；该状态为 true 时 `log_experiment` 的 keep SHALL 被拒绝（提示改用 checks_failed/discard），任意 status 成功记录后 SHALL 清除该状态，`init_experiment`/`clear_experiments` SHALL 重置它。`log_experiment` 以 `status=checks_failed` 记录时 SHALL 在账本行写入 `checksFailed: true`；会话状态重建 SHALL 按每 run 覆盖方式判定「最近一条账本 run 是否 checks 失败」（账本行 `checksFailed === true` 或 `status === "checks_failed"` 均视为失败），不单向闩锁。benchmark 自身失败（任一 run 非零退出或超时）时，`run_experiment` 的返回 SHALL 携带显式警告字段，说明失败次数；若 checks 因此未执行，警告 SHALL 说明 checks 被跳过（advisory：不改变 `pendingChecksFailed` 语义、不否决 keep，但不得静默——失败 run 的 metric 可靠性由 agent 依据警告判断）。

#### Scenario: checks 失败

- **WHEN** benchmark 度量改善但 `.auto/checks.sh` 以非零退出，agent 试图以 keep 记录该轮
- **THEN** 工具拒绝 keep 并提示改用 checks_failed 或 discard

#### Scenario: checks_failed 落账本

- **WHEN** agent 以 `status=checks_failed` 调用 `log_experiment`
- **THEN** 账本行包含 `checksFailed: true`，工作区改动被回滚

#### Scenario: 修复后恢复放行

- **WHEN** 一轮 checks 失败被拒后，agent 修复并重新 `run_experiment`（checks 通过），再以 keep 记录
- **THEN** keep 正常放行（待记录状态已随新一轮 run 更新，非单向闩锁）

#### Scenario: server 重启后门禁仍生效

- **WHEN** checks 失败后 MCP server 进程重启，agent 试图以 keep 记录该轮
- **THEN** 工具仍拒绝 keep（待记录状态持久化于 `.auto/config.json`）

#### Scenario: checks 未产生判定不否决 keep

- **WHEN** `.auto/checks.sh` 以 127（解释器/脚本缺失）或被信号终止（无判定退出码）结束，agent 以 keep 记录该轮
- **THEN** keep 放行，返回中 `checks.verdict` 为 false 且 `checks.failed` 为 false（基础设施故障由 agent 在描述中披露，不冒充正确性判定）

#### Scenario: Windows 致命 NTSTATUS 不否决 keep

- **WHEN** Windows 上 `.auto/checks.sh` 的子进程被 Ctrl+C/设备移除等致命 NTSTATUS 终止（退出码呈现为 `-1073741510` 等大负有符号整数），agent 以 keep 记录该轮
- **THEN** 该退出码 SHALL 被判为 infra（门禁未产生判定）而非「1–125 判定失败」：`pendingChecksFailed` 不置位，keep 放行，返回中 `checks.verdict` 为 false

#### Scenario: 基准失败不再静默

- **WHEN** `repeat: 3` 且其中一次非零退出（或最后一次超时导致 checks 被跳过）
- **THEN** 返回携带 `benchmark_warning`，说明失败的 run 数与 checks 是否因此未执行；`pendingChecksFailed` 保持 false（advisory，keep 门政策不变）

### Requirement: 会话目录写保护

PreToolUse hook SHALL 拦截对 `.auto/` 下受保护文件（measure.sh、checks.sh、goal.md、scope.md）**已存在版本**的 Write/Edit/ApplyPatch，返回 deny；目标文件尚不存在时 hook SHALL 放行。ApplyPatch 的目标路径 SHALL 从 `tool_input.patch_text` 解析（`*** Update File:`、`*** Add File:`、`*** Delete File:`、`*** Move File:`、`*** Move to:` 行）；目标行外层成对引号 SHALL 剥离后比对（带引号的目标仍是目标，剥离只会使路径更像冻结键，属 fail-safe 方向）；`*** Move File:` 行以 `old → new` 形态在同一行携带两端点时 SHALL 分别解析两端并各自比对冻结键——把已存在的冻结记录搬离与原地改写同等破坏。任一目标命中已存在的冻结文件时 SHALL deny 整个补丁；解析不出任何目标时放行（fail-open 纪律不变）。冻结语义为「记录后不可改写」：setup 在用户在场时创建这些文件（逐字记录深层目标、用户同意的范围边界、基准与检查脚本）是协议的正当步骤，hook 区分创建与改写的判据是文件是否已在磁盘。对 `.auto/` 其它文件的写入放行。deny 时 hook SHALL 尝试向账本追加一行 `{type:"frozen_attempt", ts, file, tool}`，因为被拦截的改写企图是事实，须与 deny 同步留痕；账本写入失败 SHALL 不影响 deny 本身（fail-open 纪律不变），首次创建放行路径 SHALL 不产生任何账本行。goal.md 承载用户的深层目标原文（setup 时逐字记录），scope.md 承载用户同意的范围边界（Files-in-scope 与 Off-Limits）。二者是 harness 编辑步不可触碰的锚：深层目标为根，范围边界为栏，表层目标表示（度量代理、章程措辞、方向池）可被证据驱动的编辑步修订，但 SHALL 不与二者矛盾。deny 的建议文案 SHALL 指向**实际可行**的正当路径（ADR-11：犯错给指引，指引不得自指一个不能解除写保护的步骤）：goal/scope 指向用户手改或新 segment；measure.sh 需要新度量时 SHALL 指明先移除已记录文件（用户手删或经用户明确授权的命令删除）、再搭建新基准并开新 segment——SHALL NOT 建议仅 `init_experiment`（它重立哈希基线，不解除写保护）。命令与规程文档（/autoresearch:clear、setup 分支）SHALL 载明同一替换路径。

#### Scenario: setup 首次创建放行

- **WHEN** `.auto/goal.md`（或 scope.md、measure.sh、checks.sh）尚不存在，agent 尝试 Write 创建
- **THEN** PreToolUse hook 放行（setup 的正当步骤）且不写账本行；文件落盘后同一 Write/Edit 即被拒绝

#### Scenario: 修改度量脚本

- **WHEN** agent 尝试编辑已存在的 `.auto/measure.sh`
- **THEN** PreToolUse hook 返回 permissionDecision=deny 及原因，账本出现 `frozen_attempt` 行

#### Scenario: 编辑深层目标

- **WHEN** agent（含 harness 编辑步）尝试 Write/Edit 已存在的 `.auto/goal.md`
- **THEN** PreToolUse hook 返回 permissionDecision=deny 及原因（深层目标不可变，修订表层诉求应走编辑步的表层区块或新 segment），账本出现 `frozen_attempt` 行

#### Scenario: 编辑范围边界

- **WHEN** agent（含 harness 编辑步）尝试 Write/Edit 已存在的 `.auto/scope.md`
- **THEN** PreToolUse hook 返回 permissionDecision=deny 及原因（范围边界由用户设定，扩大或收窄须经用户手改或 `init_experiment` 新 segment），账本出现 `frozen_attempt` 行

#### Scenario: ApplyPatch 改写冻结文件被拒

- **WHEN** agent 以 ApplyPatch 提交含 `*** Update File: .auto/goal.md` 的 patch_text，且该文件已存在
- **THEN** PreToolUse hook 返回 permissionDecision=deny，账本出现 `frozen_attempt` 行（ApplyPatch 不是写保护的盲区）

#### Scenario: ApplyPatch 多目标命中任一即拒

- **WHEN** ApplyPatch 的 patch_text 同时更新 `code.py` 与已存在的 `.auto/measure.sh`
- **THEN** 整个补丁被 deny，deny 原因列出命中的冻结文件

#### Scenario: ApplyPatch 目标均非冻结时放行

- **WHEN** ApplyPatch 的 patch_text 只更新研究代码文件（不含冻结目标）
- **THEN** PreToolUse hook 放行，不写账本行

#### Scenario: Move File 双端点搬迁冻结文件被拒

- **WHEN** agent 以 ApplyPatch 提交含 `*** Move File: .auto/goal.md → .auto/goal2.md` 的 patch_text（Codex 方言把两端点写在同一行），且 `.auto/goal.md` 已存在
- **THEN** PreToolUse hook 返回 permissionDecision=deny 且原因含 `goal.md`，账本出现 `frozen_attempt` 行（双端点不再被当作一个伪造路径整体放行）

#### Scenario: 引号包裹的冻结目标被拒

- **WHEN** agent 以 ApplyPatch 提交含 `*** Update File: ".auto/goal.md"`（目标带成对引号）的 patch_text，且该文件已存在
- **THEN** PreToolUse hook 返回 permissionDecision=deny（引号剥离后命中冻结键），账本出现 `frozen_attempt` 行

#### Scenario: 编辑其它会话文件放行

- **WHEN** agent 尝试编辑 `.auto/prompt.md` 或 `.auto/ideas.md`
- **THEN** PreToolUse hook 放行（harness 编辑步的可编辑面；范围内容以对 scope.md 的引用呈现，引用不被改写由规程与人审保障）；放行路径不写 `frozen_attempt` 行，可编辑面的变更由 harness 留痕机制在记账时点记录

#### Scenario: measure.sh 的 deny 建议指向可行替换路径

- **WHEN** agent 在 clear 之后为新的优化目标重写仍存在的 `.auto/measure.sh` 而被 deny
- **THEN** deny 建议含「先移除已记录文件（用户手删或经明确授权删除）→ 搭建新基准 → init_experiment 新 segment」的可行路径，SHALL NOT 仅建议 `init_experiment`（该步骤不解除写保护，照做将再次被拒）

### Requirement: 实验记忆注入

UserPromptSubmit/SessionStart hook SHALL 把 `.auto/log.jsonl` 的会话记忆注入模型上下文，注入内容 SHALL 包含：会话进度（segment/metric/direction/已跑数/上限/baseline/best）、**已尝试方向去重列表**（从各 run 的 description 与 asi.hypothesis 提炼方向标签并去重，提示避免重复尝试）、**best 轨迹**（baseline → 各关键 keep 的 metric 变化）、**弃用方向与理由**（当前 segment 内带 `asi.rollback` 的 discard/checks_failed 行，与已尝试方向同窗条数，单条理由截断，供 agent 判断旧 discard 的假设是否已被后续结果推翻）、最近记录摘要（含 ASI 的 hyp/next/rollback 提炼）、以及 **doom-loop 提示**（最近记录呈连续重复或 A→B→A→B 震荡时，提示停止重复并换方向）。recent-runs 区的模型写入自由文本（run description 与 asi 的 hypothesis/next_action_hint/rollback）SHALL 与弃用理由同预算截断（各 120 字符），SHALL NOT 无界——无界的模型写入字段会随每次 prompt 注入直至会话清除。注入内容 SHALL 保持精简（聚合后单块文本）。SessionStart hook SHALL 在检测到活动会话（存在 `.auto/log.jsonl` 且 `.auto/config.json` 未设置 `autoresearchOff: true`）时注入续跑引导；设置了 `autoresearchOff` 时不注入续跑提示。

#### Scenario: 会话继续

- **WHEN** 会话内存在 `.auto/` 且用户提交新 prompt
- **THEN** 模型上下文包含聚合摘要（进度 + 已尝试方向去重 + best 轨迹 + 最近记录 + 下一步提示）

#### Scenario: ASI 三字段提炼

- **WHEN** 最近记录含 `asi: {hypothesis, next_action_hint, rollback}`
- **THEN** 注入文本中该记录显示 `hyp:` / `next:` / `rollback:` 提炼行

#### Scenario: 已尝试方向去重

- **WHEN** 账本含 4 条 run，description 分别为"试 sqrt 截断"、"试埃氏筛"、"试 sqrt 截断变体"、"试位运算"
- **THEN** 注入的"已尝试方向"去重后列出 sqrt 截断 / 埃氏筛 / 位运算（不重复列出变体）

#### Scenario: 弃用方向与理由注入

- **WHEN** 当前 segment 含 discard 行 `#7 asi.rollback: "CPU 已满载"`，且该行不在最近 3 条 run 窗口内
- **THEN** 注入文本含「弃用方向与理由」行，`#7` 的 rollback 理由可见（不依赖最近 3 条 run 窗口）

#### Scenario: 弃用理由行截断与上限

- **WHEN** 当前 segment 含超过同窗条数的带理由 discard 行，或某条理由超过截断长度
- **THEN** 注入仅取窗口内条数、每条理由按截断长度收尾，注入总文本保持单块精简

#### Scenario: recent-runs 长字段截断

- **WHEN** 最近一条 run 的 description 或任一 asi 字段为 200 字符的长文本
- **THEN** 注入文本中该字段以 120 字符加省略号呈现，SHALL NOT 出现 150 字符以上的连续原文

#### Scenario: doom-loop 提示

- **WHEN** 最近 4 条 run 的假设呈 A→B→A→B 震荡或最近 3 条相同
- **THEN** 注入含"检测到重复/震荡，停止重复尝试，换结构性方向"提示

#### Scenario: 自动激活提示

- **WHEN** 会话启动且存在活动会话（log.jsonl 存在、config 无 autoresearchOff）
- **THEN** SessionStart 注入"存在 autoresearch 会话，可 /autoresearch:autoresearch 续跑"

#### Scenario: 显式关闭后不提示

- **WHEN** `.auto/config.json` 含 `autoresearchOff: true`
- **THEN** SessionStart 不注入续跑提示（会话仍可手动进入）
