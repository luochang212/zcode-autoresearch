## MODIFIED Requirements

### Requirement: run_experiment 运行基准并解析度量

`run_experiment` 工具 SHALL 接受任意 shell 命令，记录 wall-clock 时长，解析输出中形如 `METRIC name=value` 的行，并把给 LLM 的回传截断为紧凑摘要（约 10 行/4KB）；输出溢出到日志文件时同时提供完整输出的日志文件路径（未溢出时 `log_file` 为 null）。工具 SHALL 支持 `repeat` 参数（正整数，默认 1）；repeat>1 时返回的 `metrics` 字典 SHALL 为各次运行按度量名的**中位数聚合**，与 `median_metric` 同源一致（主度量不特殊化）。输出超过阈值（约 2MB）溢出到日志文件时，工具 SHALL 仍解析 METRIC 行，解析方式为增量扫描全部输出，与 METRIC 行在输出中的位置（开头/结尾）无关，`metric`/`metrics` 正常返回；`output_tail` SHALL 取真实输出的尾部；溢出后的内存占用 SHALL 有界（不得随输出总量线性增长）。工具 SHALL 在基准执行前执行 `.auto/hooks/before.sh`（若存在且可执行），stdin 为单行 JSON：`{event:"before", cwd, next_run, last_run, session}`，其中 `last_run` SHALL 透传上一条 run 的 `{run, status, metric, description, asi}`（无上轮或无 asi 时为 null）；`session` SHALL 含 `{metric_name, direction, baseline_metric, best_metric, run_count, started_at_epoch, goal}`，其中 `started_at_epoch` 为 segment 起始时刻的 epoch 秒（账本无 config 行时为 null），使墙钟预算类钩子无需解析 `.auto/log.jsonl` 即可判定预算；`goal` 为 `init_experiment` 设定的会话名（账本无 config 行或未设名时为 null），与 pi-autoresearch 的 session 契约对齐；钩子失败（非零退出/超时/启动失败）SHALL 不阻断基准执行，但 SHALL 以 `before_steer` 返回错误提示（形如 `[before hook exited N] <stderr 摘要>` 或 `[before hook timed out after 30s]`）；每次触发 SHALL 向 `.auto/log.jsonl` 追加一条 `{type:"hook", stage:"before", exit_code, duration_ms, stdout_bytes, timed_out}` 观测条目。钩子进程已退出而 `close` 未触发（stdio 管道被其后代进程占住，如钩子派生的后台通知器）时，工具 SHALL 在退出后的一个有界宽限内按 exit 事件的结果结算返回，SHALL NOT 把正常退出的钩子误报为超时（并随之误杀）。工具 SHALL 在开始时检查上一轮状态（crash 未回滚禁续跑），并**比对冻结文件哈希**：当前 `measure.sh`/`checks.sh` 的 sha256 与会话记录值不一致时，返回 `benchmark_drift: true` 警告（不阻断执行）："基准自会话开始后已变更（modified/deleted），前后 metric 不可比，建议 init_experiment 开新 segment 或确认变更"。文案 SHALL 区分文件被修改与被删除；首见（记录为 null 但文件已存在）时 SHALL 把当前哈希合并写回会话配置作为基准，不产生警告；冻结文件被删除（记录非 null、当前文件不存在）时 SHALL 同样返回 `benchmark_drift: true` 警告。超时终止 SHALL 先向基准进程组发送 SIGTERM，宽限期（约 5s）内未退出时 SHALL 升级为 SIGKILL（进程组），保证工具调用必然返回、不泄漏进程。进程提前退出而 `close` 未触发（stdio 管道被脱离进程组的后代进程占住，典型为 daemon 化后代）时，工具 SHALL 在退出后的一个有界宽限内以 exit 事件的结果结算返回，SHALL NOT 无限等待 `close`。

#### Scenario: 漂移警告

- **WHEN** 会话开始后 `measure.sh` 被修改（hash 变化）
- **THEN** run_experiment 返回 `benchmark_drift: true` 与警告信息，基准仍执行

#### Scenario: 无漂移静默

- **WHEN** 冻结文件未被修改
- **THEN** 返回不含 `benchmark_drift`（或为 false）

#### Scenario: 首见记录

- **WHEN** init 时 `measure.sh` 不存在（hash 为 null），首次 run 时已存在
- **THEN** 记录当前哈希作为会话基准，不产生漂移警告

#### Scenario: 首见之后修改报漂移

- **WHEN** init 时 `measure.sh` 不存在，会话中途创建（首见已记录），之后又被修改
- **THEN** run_experiment 返回 `benchmark_drift: true` 与警告信息

#### Scenario: 冻结文件删除报漂移

- **WHEN** init 时已记录 `measure.sh` 哈希，会话中途该文件被删除
- **THEN** run_experiment 返回 `benchmark_drift: true` 与警告信息，警告明示文件被删除（deleted）

#### Scenario: 度量解析

- **WHEN** benchmark 输出包含 `METRIC time_ms=42` 且主度量名为 time_ms
- **THEN** 工具返回中包含该度量值及 `Use these values directly in log_experiment` 的机器可读提示

#### Scenario: 重复运行取中位数

- **WHEN** agent 以 `repeat: 3` 调用且三次输出 `METRIC time_ms` 为 42/44/41、`METRIC rss_mb` 为 100/104/102
- **THEN** 工具返回 `runs` 数组含三次原始值、`median_metric: 42`（中位数）、`metrics` 字典为按名中位数聚合（time_ms=42、rss_mb=102），checks 只执行一次

#### Scenario: 溢出后度量仍可解析

- **WHEN** benchmark 输出超过溢出阈值（约 2MB）且 `METRIC` 行位于输出末尾
- **THEN** 工具返回 `log_file`（溢出文件路径）、`metric` 为 METRIC 行的值（不因溢出丢失）、`output_tail` 为真实输出的尾部摘要

#### Scenario: METRIC 在输出开头同样解析

- **WHEN** benchmark 先输出 `METRIC` 行、随后输出超过溢出阈值的噪声
- **THEN** `metric` 仍为 METRIC 行的值，`log_file` 正常提供

#### Scenario: before 钩子执行

- **WHEN** `.auto/hooks/before.sh` 存在且可执行，且其 stdout 为一段建议文本
- **THEN** 钩子在基准前被执行，返回中 `before_steer` 为该文本；钩子不存在时返回为空且基准仍执行

#### Scenario: before 钩子透传 asi

- **WHEN** 账本上一条 run 含 `asi: {hypothesis: "…"}`，before.sh 打印 `last_run.asi.hypothesis`
- **THEN** 钩子 stdout 包含该 hypothesis 文本（payload 未丢弃 asi）

#### Scenario: session 携带 segment 起始时间

- **WHEN** `.auto/hooks/before.sh` 从 stdin 读取 `session.started_at_epoch`，且账本含 config 行
- **THEN** 值为该 segment 起始时刻的 epoch 秒；账本无 config 行时该字段为 null

#### Scenario: session 携带会话名（pi 契约）

- **WHEN** `.auto/hooks/before.sh` 从 stdin 读取 `session.goal`，且 `init_experiment` 以 name 设定会话名
- **THEN** 值为该会话名；未设定时为 null，pi-autoresearch 官方示例钩子（读 `.session.goal`）无需修改即可运行

#### Scenario: 钩子失败可见且不阻断

- **WHEN** before.sh 以退出码 3 失败并输出 stderr
- **THEN** 返回中 `before_steer` 以 `[before hook exited 3]` 开头并附 stderr 摘要，基准仍执行且 metric 正常解析

#### Scenario: 钩子观测条目

- **WHEN** before.sh 被触发（无论成败）
- **THEN** `.auto/log.jsonl` 追加一条 `{type:"hook", stage:"before", …}` 条目，且后续 rebuildState/校验不受影响

#### Scenario: 钩子退出但 stdio 被后代滞留

- **WHEN** before.sh 已正常退出（未超时），但其 stdio 管道被其派生的后台后代进程占住（`close` 事件不触发）
- **THEN** 钩子在一个有界宽限内按 exit 事件的结果结算返回（`before_steer` 为钩子真实 stdout，不误报 `[before hook timed out after 30s]`），基准照常执行，SHALL NOT 误杀正常完成的钩子

#### Scenario: 命令超时

- **WHEN** benchmark 超过配置的超时秒数（默认 600）
- **THEN** 进程组先收到 SIGTERM；宽限期内未退出的 SHALL 被升级 SIGKILL，返回结果标记为超时失败，工具调用必然返回且不残留基准进程

#### Scenario: 提前退出但 stdio 被滞留进程占用

- **WHEN** benchmark 进程已正常退出（未超时），但其 stdio 管道被脱离进程组的后代进程占住（`close` 事件不触发）
- **THEN** 工具调用在一个有界宽限（与 kill 宽限同级）内以 exit 事件的结果结算返回（exit 前已输出的 METRIC 照常解析），SHALL NOT 挂起至滞留进程自然退出

#### Scenario: crash 未回滚禁续跑

- **WHEN** 上一条 run 为 crash 且回滚留下 residual、`git status` 仍显示工作区有改动（会话状态除外）
- **THEN** 工具拒绝开始，提示先回滚或清空会话

#### Scenario: crash 已回滚干净后修改代码

- **WHEN** crash 已回滚干净后修改代码
- **THEN** SHALL 允许测量新方案，Git 状态不可读仍拒绝。

### Requirement: log_experiment 记录结果并执行 git 语义

`log_experiment` 工具 SHALL 接受主度量值、status（keep/discard/crash/checks_failed/noop）、描述与可选次级度量；keep 时自动 stage 当前全部改动（**排除会话状态**：`.auto/` 与 `.zcode/` 会话目录、生成的 dashboard）并 commit（message 带 `experiment:` 前缀与结构化结果），非 keep（discard/crash/checks_failed）时丢弃工作区改动但豁免会话状态，noop 不回滚；记录追加到 `.auto/log.jsonl` 并回填真实短 hash。status=crash 时 metric SHALL 记为 null（不得写入占位 0）：crash 行不参与 baseline/best/置信度/平台期计算，避免污染后续 delta 显示。`status=checks_failed` SHALL 为**有据记录**：仅当最近一次 `run_experiment` 留下失败的 checks 判定（`pendingChecksFailed` 为 true）时 SHALL 接受，否则 SHALL 拒绝并提示正确状态（metric 未超保留值用 discard、benchmark 自身失败用 crash）；该门与 keep 门同层（位于审计之前、不受 `auditBypass` 影响）。`status=noop` 时若工作树脏（会话状态豁免口径），SHALL 在返回中携带显式 `warning`（advisory，不拒绝——脏可能是合法的用户文件）：noop 不回滚，脏树将进入下一轮测量。工具 SHALL 在记录后执行 `.auto/hooks/after.sh`（若存在且可执行），stdin 为单行 JSON：`{event:"after", cwd, run_entry, session}`，其中 `run_entry` SHALL 透传本条 run 的 `{run, status, metric, description, commit, asi}`（无 asi 时为 null）；`session` SHALL 含与 before 钩子一致的同一组字段（`{metric_name, direction, baseline_metric, best_metric, run_count, started_at_epoch, goal}`），`started_at_epoch` 为同一 segment 起始时刻的 epoch 秒（账本无 config 行时为 null）；`goal` 同前，为同一会话名；钩子失败 SHALL 不阻断记录，但 SHALL 以 `after_steer` 返回错误提示；每次触发 SHALL 向 `.auto/log.jsonl` 追加 `{type:"hook", stage:"after", …}` 观测条目。工具 SHALL 在写入前校验账本不变量与**次级度量约束**，违规 SHALL 拒绝写入并返回错误：

- **次级度量约束**：当调用含 `constraints: [{ name, maxPct }]` 且 status=keep 时，工具 SHALL 校验该次级度量（来自本次 run 的 metrics 字典）不超过"当前 segment 首条有效非 crash 主测量对应的次级值"的 maxPct%；超界 SHALL 拒收 keep（返回错误提示放宽约束或改判）；discard 携带同样约束时 SHALL 以观测值重算，超限时记录约束作为丢弃改善的证据；缺测仍 skipped。非法状态 SHALL 在 Git 操作前拒绝，auditBypass 也不例外。

#### Scenario: keep 自动提交

- **WHEN** agent 以 status=keep 调用且 metric 相对当前保留值改进
- **THEN** 产生 `experiment:` 前缀 commit，账本回填真实短 hash

#### Scenario: keep 提交不含会话文件

- **WHEN** agent 以 status=keep 调用且目标项目未 gitignore `.auto/` 与 `.zcode/`
- **THEN** 产生的 commit 不包含 `.auto/` 与 `.zcode/` 下任何文件，也不包含生成的 dashboard

#### Scenario: 仅会话文件改动时 keep 被拒

- **WHEN** agent 以 status=keep 调用但除会话状态外没有任何工作区改动（例如宿主只写了 `.zcode/plans/` 下的会话文件）
- **THEN** 工具拒绝并返回 "keep with no changes to commit" 审计错误

#### Scenario: keep 未改进被拒

- **WHEN** agent 以 status=keep 调用但 metric 未优于当前保留值
- **THEN** 工具拒绝写入并返回错误（提示改用 discard 或说明）

#### Scenario: discard 真改进无 failed guard 被拒

- **WHEN** agent 以 status=discard 调用且 metric 优于当前保留值、但上次 checks 未失败且未提供可验证的超限约束
- **THEN** 工具拒绝写入并返回错误（提示真改进不应丢弃，或注明 checks 失败）

#### Scenario: checks_failed 无判定被拒

- **WHEN** agent 以 status=checks_failed 调用，但最近一次 run_experiment 未留下失败的 checks 判定（未跑 run、checks 通过、或 checks 属基础设施故障未产生判定）
- **THEN** 工具拒绝写入并返回错误（含 "no failed-checks verdict" 语义，提示改用 discard 或 crash），账本不落行

#### Scenario: checks_failed 有判定放行

- **WHEN** 最近一次 run_experiment 的 checks 判定为失败（pendingChecksFailed 为 true），agent 以 status=checks_failed 调用
- **THEN** 记录正常完成，账本行含 `checksFailed: true`

#### Scenario: 次级度量超界禁 keep

- **WHEN** 调用含 `constraints: [{name: "memory_mb", maxPct: 105}]`，本次 run 的 memory_mb 为首条有效非 crash 主测量对应值的 110%
- **THEN** 工具拒绝 keep 并返回错误（提示保留约束改判 discard）

#### Scenario: 约束内 keep 通过

- **WHEN** 调用含 `constraints: [{name: "memory_mb", maxPct: 105}]`，本次 run 的 memory_mb 为首条有效非 crash 主测量对应值的 100%
- **THEN** keep 正常执行，返回中 constraints 状态为 pass

#### Scenario: 无约束无校验

- **WHEN** 调用不含 constraints
- **THEN** 行为与现状一致，无次级度量校验

#### Scenario: discard 自动回滚且豁免会话目录

- **WHEN** agent 以 status=discard 调用且校验通过，工作区存在宿主写入的未跟踪 `.zcode/` 会话文件
- **THEN** 工作区实验改动被丢弃（checkout+clean），`.auto/` 与 `.zcode/` 内容完整保留，账本追加 discard 行

#### Scenario: noop 不回滚

- **WHEN** agent 以 status=noop 调用（未改动代码）
- **THEN** 工作区保持不变，账本追加 noop 行

#### Scenario: noop 脏树显式警告

- **WHEN** agent 以 status=noop 调用时工作树存在会话状态之外的改动
- **THEN** 记录正常完成（noop 不拒绝），返回携带显式 `warning`（说明 noop 不回滚、脏树将进入下一轮测量）

#### Scenario: noop 干净树静默

- **WHEN** agent 以 status=noop 调用时工作树干净（会话状态豁免口径）
- **THEN** 返回不携带 `warning` 字段

#### Scenario: crash 行不污染 baseline

- **WHEN** segment 首条记录为 crash（metric 记 null），随后一次 keep 的 metric 为 42
- **THEN** rebuildState 的 baseline 为 42（非 0），该 keep 的 delta 显示为改善而非反转；账本中 crash 行 `metric` 为 null

#### Scenario: after 钩子执行

- **WHEN** `.auto/hooks/after.sh` 存在且可执行，本次记录含 `asi: {hypothesis: "…"}`，after.sh 打印 `run_entry.asi.hypothesis`
- **THEN** 钩子在记录后被执行，返回中 `after_steer` 为该文本（payload 未丢弃 asi）；`.auto/log.jsonl` 追加 `{type:"hook", stage:"after", …}` 条目

#### Scenario: after 钩子 session 含同一起始时间与同一会话名

- **WHEN** `.auto/hooks/after.sh` 从 stdin 读取 `session.started_at_epoch`
- **THEN** 值与 before 钩子所见一致（同一 segment 起始的 epoch 秒）

#### Scenario: after 钩子失败可见且不阻断

- **WHEN** after.sh 以非零退出码失败
- **THEN** 记录正常完成，返回中 `after_steer` 以 `[after hook exited N]` 开头

#### Scenario: doom-loop 检测

- **WHEN** 最近 4 条 run 的假设为 A→B→A→B（如"试埃氏筛"、"试位运算"、"试埃氏筛变体"、"试位运算变体"）
- **THEN** 返回 `doom_loop: true`，`next_action_hint` 提示停止重复尝试

#### Scenario: 事件顺序违规

- **WHEN** 拟追加的 run 号与账本不连续或 segment 不匹配
- **THEN** 工具拒绝写入并返回错误

#### Scenario: checks 失败禁止 keep

- **WHEN** 上一次 run 的 checks 失败而 agent 试图以 keep 记录
- **THEN** 工具拒绝 keep 并返回错误提示

#### Scenario: 主指标改善但成本超限后携原约束 discard

- **WHEN** 主指标改善但成本超限后携原约束 discard
- **THEN** SHALL 回滚并保留可重放证据，不放行无据丢弃。

### Requirement: 实验工具入口前置条件与段边界

`run_experiment` SHALL 要求存在 active session（账本中存在 config 行）；无 session 时 SHALL 在任何 benchmark 执行或配置写入前返回明确错误。`patchSessionConfig` SHALL 在写 `.auto/config.json` 前创建 `.auto/` 目录。`clear_experiments` 在账本不存在时 SHALL 幂等返回成功且不写文件；存在账本时 SHALL 删除账本并重置 `pendingChecksFailed` 与 `autoresearchOff`。`rebuildState` 遇到 config 行 SHALL 重置 `consecutiveFailures`、`lastRun`，使新 segment 的连败与 before-hook last_run 不继承上一段；checks 判定的跨调用载体是 config 的 `pendingChecksFailed`（其边界行为由「跨调用 pending 态的边界重置」requirement 管辖），rebuildState 不再维护冗余的行级 checks 标记。crash+脏树审计门（「上一 run 为 crash 且账本记录了回滚残留、工作树仍脏 → 拒绝 run」）SHALL 以**账本全局最后一条 run 行**为判据，不因 config 行（segment 边界）豁免：脏树是物理状态，`init_experiment` 开新 segment 不能把它洗掉；为此会话状态 SHALL 额外维护一个不随 config 行重置的「全局最后一条 run」视图（before-hook 的 `last_run` 仍按 segment 作用域重置，语义不变）。

#### Scenario: 未 init 时 run 被拒

- **WHEN** 账本无 config 行，agent 调用 `run_experiment`
- **THEN** 工具返回 `ok: false` 与 "call init_experiment first" 类错误，不执行 benchmark、不写 `.auto/config.json`

#### Scenario: 无 .auto 时 clear 幂等

- **WHEN** 项目目录没有 `.auto/`，agent 调用 `clear_experiments`
- **THEN** 工具返回成功与 "no active session" 信息，不抛 ENOENT、不创建 `.auto/`

#### Scenario: 跨 segment 状态重置

- **WHEN** segment 1 以 discard、crash 结束，随后 init segment 2 并只记录一次 discard
- **THEN** `consecutiveFailures` 为 1（不是 3），before hook 的 `last_run` 为 null；segment 2 的 checks 判定（`pendingChecksFailed`）不继承 segment 1

#### Scenario: re-init 不解除 crash+脏树审计门

- **WHEN** 上一条 run 为 crash 且账本记录了回滚残留、工作树仍脏，agent 调用 `init_experiment` 开新 segment 后再调用 `run_experiment`
- **THEN** `run_experiment` 仍拒绝（audit: unrolled-back working-tree changes），直到脏树被回滚（discard/crash 记账或手工恢复）

#### Scenario: 同一服务收到 run 后紧接 init

- **WHEN** 同一服务收到 run 后紧接 init
- **THEN** 工具 SHALL 按接收顺序执行，观测和 checks 判定一起写入或消费，旧观测不得用于新段。
