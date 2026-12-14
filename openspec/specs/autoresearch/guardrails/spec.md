## Purpose

定义 zcode autoresearch 插件的护栏与记忆行为契约：benchmark 脚本锁定、checks 正确性背压、`.auto/` 写保护、Stop 续跑窗口、以及实验记忆的注入。

## Requirements

### Requirement: benchmark 脚本锁定

当 `.auto/measure.sh` 存在时，`run_experiment` SHALL 拒绝执行任何非该脚本的命令（允许 env/time/nice 等包装，但核心命令必须是脚本本身）。脚本之后的参数 SHALL 走白名单校验：只允许由字母数字与 `_ . / : = + -` 组成、以空格或制表符分隔的参数；含换行、回车、重定向、反引号、引号或其余 shell 元字符的命令 SHALL 被拒绝。前导环境变量赋值的**值**同样 SHALL 走该白名单：赋值前缀不是免检通道，含 `$(`、反引号或其它 shell 元字符的赋值（命令替换会随赋值前缀一起执行）SHALL 使整条命令被拒绝。

#### Scenario: 尝试运行任意命令

- **WHEN** `.auto/measure.sh` 已存在且 agent 让 `run_experiment` 运行其它命令
- **THEN** 工具拒绝并提示只能运行 `.auto/measure.sh`

#### Scenario: 包装命令放行

- **WHEN** agent 通过 `time .auto/measure.sh` 运行
- **THEN** 工具接受并执行

#### Scenario: 换行注入拒绝

- **WHEN** agent 提交的命令为 `bash .auto/measure.sh` 后拼接换行与第二条命令（如 `"bash .auto/measure.sh \necho PWNED"`）
- **THEN** 工具拒绝执行，第二条命令不会运行

#### Scenario: 重定向注入拒绝

- **WHEN** agent 提交的命令在脚本后含 `>` 重定向（如 `bash .auto/measure.sh > /tmp/x`）
- **THEN** 工具拒绝执行

#### Scenario: 合法参数放行

- **WHEN** agent 在脚本后附带常规参数（如 `--verbose`、`--foo=bar`、`-n 3`）
- **THEN** 工具接受并执行

#### Scenario: 赋值前缀注入拒绝

- **WHEN** agent 提交的命令为 `X=$(id) bash .auto/measure.sh` 或含反引号命令替换的赋值前缀
- **THEN** 工具拒绝执行（赋值前缀的值走与参数相同的白名单，命令替换不被夹带）

#### Scenario: 良性赋值前缀放行

- **WHEN** agent 提交的命令为 `FOO=1 bash .auto/measure.sh`
- **THEN** 工具接受并执行（白名单字符内的赋值不受影响）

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

### Requirement: Stop hook 驱动循环续跑

当实验循环进行中且账本显示未达停止条件（迭代上限未到、最近结果非全失败）时，Stop hook SHALL 返回 `decision:block` 与进度摘要 reason，让主模型继续；连续续跑由 zcode 平台限制（3 次窗口）。block 的 reason SHALL 附加一句无人值守提示（用户已要求无人值守运行时，agent 可按 unattended 规程创建定时唤醒）。该提示为 advisory 且无条件追加（hook 不维护窗口计数状态），实际创建时机由 unattended 规程约束。连续失败判定 SHALL 使用 `.auto/config.json` 的 `consecutiveFailures`（默认 3）作为阈值；"连续失败"指**尾部连续的 discard/crash/checks_failed**，noop 既不计入失败也中断连续链（keep 同样中断），且 noop 之后尾部的连续失败数从零重新起算。`log_experiment` 返回的 `consecutive_failures` 计数（`next_action_hint` 文案中的连败计数与之同源）SHALL 采用同一语义。

#### Scenario: 循环未结束

- **WHEN** 模型准备结束但当前 segment 未达迭代上限且未进入平台期
- **THEN** Stop hook 返回 block + reason（进度与下一步），模型继续一轮

#### Scenario: block reason 附无人值守提示

- **WHEN** Stop hook 返回 block（任意窗口位置）
- **THEN** reason 末尾含无人值守提示文案（提及「用户已要求无人值守时」可按规程创建定时唤醒）

#### Scenario: 平台期收敛

- **WHEN** 当前 segment 最近 `window` 轮无净改善（plateau 检测为 true）
- **THEN** Stop hook 放行（exit 0），平台期说明以 stderr 诊断输出（放行路径无 reason 通道——宿主 Stop schema 限制），建议收尾或开启新 segment

#### Scenario: 连续失败达到阈值

- **WHEN** 连续 discard/crash/checks_failed 数量达到 `consecutiveFailures`（默认 3，可配）
- **THEN** Stop hook 放行，模型正常收尾

#### Scenario: noop 不计入连败

- **WHEN** 最近记录为 [discard, crash, noop] 或 [discard, crash, noop, discard]
- **THEN** 连续失败计数分别为 0 与 1（noop 中断连败链且自身不计数），Stop hook 均不放行

#### Scenario: 循环已结束

- **WHEN** 迭代上限已达成
- **THEN** Stop hook 放行，模型正常收尾

#### Scenario: 确定性度量进入平台期

- **WHEN** 确定性度量进入平台期
- **THEN** SHALL 提示窗口内未刷新最佳值，不报告百分比阈值。

### Requirement: 无人值守定时唤醒（有界）

用户明确要求无人值守/过夜运行时，agent SHALL 按 unattended 规程创建有限日程（`recurring: false`）的 `CronCreate` 定时唤醒任务（`interval` + `maxRuns` 均须有界；宿主契约拒绝 `recurring: true` 与 `maxRuns` 的组合——recurring 语义为无限，上限会被清除，有界过夜运行将变成无界），唤醒提示 SHALL 自包含：只依赖 `.auto/` 事实源（log.jsonl/config.json）与 skill 指针，不依赖对话记忆。每个唤醒 turn（automation turn）SHALL 先检查循环状态：实验循环活跃（`.auto/log.jsonl` 存在、config 未设 `autoresearchOff: true`、未达迭代上限、连续失败未达阈值）时按循环规程继续实验；不活跃时 SHALL 空转（不创建实验、不做无关工作），等待任务自然耗尽或用户清理。用户未明确要求无人值守时，agent SHALL NOT 创建唤醒任务。`/autoresearch:off`、`/autoresearch:clear` 与 finalize 命令 SHALL 包含清理步骤：CronList 检查本会话创建的唤醒任务并删除（或在 automation turn 不可删除时提示用户删除）。automation turn 无法写 Cron（宿主强制，实测工具面亦不含 Cron 写工具），清理只发生在用户交互轮。

#### Scenario: 授权后创建有界唤醒

- **WHEN** 用户要求「无人值守跑一晚」，agent 按 unattended 规程调用 CronCreate
- **THEN** 创建的任务为有限日程（`recurring: false`）且 `maxRuns` 有界（非无限循环），唤醒提示包含自包含的状态检查与续跑指引

#### Scenario: 未授权不创建

- **WHEN** 用户未要求无人值守，agent 在常规循环中不创建唤醒任务
- **THEN** 无 CronCreate 调用（循环仍由 Stop 3 次窗口与人工触发驱动）

#### Scenario: 唤醒继续活跃循环

- **WHEN** 唤醒 turn 触发时实验循环活跃（未达上限、未 off）
- **THEN** 该 turn 按 SKILL 循环规程执行实验（run_experiment → log_experiment），账本照常追加

#### Scenario: 唤醒遇到不活跃循环空转

- **WHEN** 唤醒 turn 触发时循环已结束（上限达成 / autoresearchOff / clear 后无账本）
- **THEN** 该 turn 不做任何实验动作，静默结束；不产生账本写入

#### Scenario: off/clear 清理唤醒任务

- **WHEN** 用户执行 /autoresearch:off 或 /autoresearch:clear，会话存在已创建的唤醒任务
- **THEN** agent 执行 CronList 检查并 CronDelete 唤醒任务（用户交互轮可写 Cron），命令说明包含该步骤

#### Scenario: automation turn 内无法繁殖唤醒

- **WHEN** 唤醒 turn（automation turn）运行中 agent 尝试 CronCreate/CronUpdate/CronDelete
- **THEN** 宿主拒绝该工具调用（assertNotAutomationTurn），不产生新任务（结构性防失控，无需插件侧拦截）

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

### Requirement: autoresearchOff 暂停循环

当项目 `.auto/config.json` 的 `autoresearchOff` 为 true 时，Stop hook SHALL 不返回 `decision:block`，UserPromptSubmit/记忆注入 SHALL 不注入账本摘要，SessionStart SHALL 不注入续跑提示；恢复运行时 SHALL 清除该标记（`init_experiment` / `clear_experiments` 重置，或 resume 命令显式清除）。

#### Scenario: off 阻止 Stop 续跑

- **WHEN** 账本显示循环未结束，但 config 设置 `autoresearchOff: true`
- **THEN** Stop hook 静默退出（不 block），不再把模型拉回循环

#### Scenario: off 阻止记忆注入

- **WHEN** config 设置 `autoresearchOff: true`，用户提交新 prompt
- **THEN** UserPromptSubmit hook 不输出 `additionalContext` 账本摘要

#### Scenario: init 清除 off

- **WHEN** config 设置 `autoresearchOff: true`，agent 调用 `init_experiment`
- **THEN** 新 config 中 `autoresearchOff` 为 false，后续 Stop/SessionStart 恢复

#### Scenario: clear 清除 off

- **WHEN** 存在账本且 config 设置 `autoresearchOff: true`，agent 调用 `clear_experiments`
- **THEN** 账本删除且 `autoresearchOff` 重置为 false

### Requirement: auditBypass 解锁范围

`.auto/config.json` 的 `auditBypass: true` SHALL 同时跳过账本不变量审计与次级度量约束校验；未设置或为 false 时两者都执行。该行为 SHALL 与 ADR-5 的“统一解锁出口”一致。

#### Scenario: bypass 下约束不拦截

- **WHEN** `auditBypass: true`，keep 的次级度量超过 maxPct
- **THEN** keep 不被 constraint violation 拒绝（仍执行 git/账本写入）

#### Scenario: 未 bypass 时约束仍拦截

- **WHEN** `auditBypass` 未设置，keep 的次级度量超过 maxPct
- **THEN** keep 被 constraint violation 拒绝

### Requirement: 冻结写保护路径归一化

冻结写保护的路径比较 SHALL 在大小写不敏感的目标文件系统上归一化：Windows 与 macOS 上 SHALL 使用 lowercase 后的 POSIX 相对路径；Linux 等大小写敏感平台 SHALL 保持原样。归一化后命中 `FROZEN_FILES` 且文件已存在时 SHALL deny。

#### Scenario: macOS 大小写变体被拒

- **WHEN** 在 macOS 上写 `.auto/MEASURE.SH`（与已存在的 `.auto/measure.sh` 指向同一文件）
- **THEN** PreToolUse guard 返回 deny，而不是放行

#### Scenario: Linux 大小写敏感

- **WHEN** 在 Linux 上写一个与冻结文件不同大小写的独立文件
- **THEN** guard 按原路径比较，不把该独立文件当作冻结文件
