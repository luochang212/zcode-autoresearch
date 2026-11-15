# Spec Delta

## ADDED Requirements

### Requirement: 状态重建的测量口径

状态重建（rebuildState，server 与 Stop hook 消费）SHALL 与 rebuildHistory、validateLedger 共用同一「什么算一次测量」判据：仅有限数字（finite number）的 metric SHALL 参与 baseline、best 与置信度运算。crash 行沿用既有排除；账本为 append-only 且可手改，非数字 metric（如字符串 `"12.5"`）SHALL 视为无度量，SHALL NOT 成为 baseline 或 best，SHALL NOT 使 `best − baseline` 退化为 NaN 并流入钩子载荷或返回值。

#### Scenario: 手改字符串度量不参与基线

- **WHEN** 账本 run 行的 metric 被手改为字符串 `"12.5"`（status 为 keep）
- **THEN** rebuildState 的 baseline 与 best 均为 null，confidence 为 null（值过滤排除非有限数字），SHALL NOT 产生 NaN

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

- **WHEN** 上一条 run 为 crash 且 `git status` 显示工作区有改动（除 `.auto/`）
- **THEN** 工具拒绝开始，提示先回滚或清空会话

### Requirement: 会话状态豁免的统一集合与全覆盖

会话状态 SHALL 定义为固定集合：`.auto/` 会话目录、宿主会话目录 `.zcode/`、生成的 dashboard 文件。该集合 SHALL 是全部 git 消费点的单一事实源：keep 的暂存排除、「工作树脏」判定（crash 门禁与回滚回报同源）、回滚的 restore 与 clean。回滚 SHALL 不删除、不回退会话状态，无论其 tracked 与否；仅存在会话文件改动时，工作树 SHALL 视为干净（crash 门禁不得因宿主写入会话文件而永久拒绝续跑）。`init_experiment` SHALL 向研究仓库的本地排除文件（`.git/info/exclude`）幂等声明 `.zcode`（已忽略则跳过；声明失败 SHALL NOT 阻断初始化——枚举层是正确性兜底，声明层是防复发优化）；追加 SHALL 遵循行尾换行纪律：既有内容不以换行结尾时 SHALL 先补换行再追加声明，SHALL NOT 把 `.zcode` 拼接到最后一条既有规则上（拼接会同时破坏该规则与新声明）。

#### Scenario: 回滚不删除未跟踪会话文件

- **WHEN** discard/crash/checks_failed 触发回滚，研究仓库存在未跟踪且未 gitignore 的 `.zcode/plans/*.md`
- **THEN** 回滚后 `.zcode/` 内容完整保留，实验改动被恢复，`rolled_back.files` 不含 `.zcode/` 路径

#### Scenario: 回滚不回退 tracked 会话文件

- **WHEN** `.zcode/` 下有文件已被 git 跟踪，会话期间宿主修改了它，随后实验改动被 discard
- **THEN** 该 tracked `.zcode/` 文件的修改保留在工作区，不被 checkout 回退

#### Scenario: 会话文件不触发 crash 门禁死锁

- **WHEN** 上一条 run 为 crash，宿主已写入 `.zcode/` 会话文件（未跟踪、未忽略），实验改动已被回滚
- **THEN** `run_experiment` 不因会话文件拒绝执行（脏判定排除会话状态）

#### Scenario: init 幂等声明本地排除

- **WHEN** `init_experiment` 在未忽略 `.zcode/` 的研究仓库上执行两次
- **THEN** 首次后 `.git/info/exclude` 含 `.zcode` 声明，第二次不产生重复行；项目 `.gitignore` 已忽略 `.zcode/`（目录已在场，check-ignore 可匹配）时 init 不写本地排除

#### Scenario: 排除声明失败不阻断 init

- **WHEN** `.git/info/exclude` 不可写（如权限受限）
- **THEN** `init_experiment` 正常完成（枚举层兜底仍在），不因声明失败返回错误

#### Scenario: exclude 缺行尾换行时愈合

- **WHEN** `.git/info/exclude` 为手写内容 `node_modules`（无行尾换行），`init_experiment` 执行声明
- **THEN** 文件内容变为 `node_modules\n.zcode\n`——既有规则与 `.zcode` 声明各自独立成行，SHALL NOT 出现 `node_modules.zcode` 拼接

### Requirement: log_experiment 报告平台期与置信度

`log_experiment` 工具 SHALL 在返回中包含 `plateau` 标志，判据按基准性质二分。默认（非确定性基准）沿用幅度语义：当前 segment 最近 `window`（默认 5）轮的有效度量中，相对窗口起点度量的最佳改善比例低于 `min_improvement`（默认 1%，即 0.01）时为 true（窗口不足时不判定）。`init_experiment` 以 `deterministic: true` 开段时，`plateau` SHALL 改用**无进展计数语义**：确定性基准逐位可复现，任何度量变化都是真实信号，幅度阈值失去意义；此时窗口内存在严格优于窗口起点前 segment 全局 best 的度量即为 false，否则为 true（窗口不足不判定；crash 行与幅度语义同口径排除，noop 行同口径计入）。`window` 与 `min_improvement` SHALL 可由 `init_experiment` 的可选参数 `plateau_window`（整数 ≥2）与 `plateau_min_improvement`（有限数 >0）指定，并持久化进 `.auto/config.json`（键 `plateauWindow` / `plateauMinImprovement`）；未传参时不覆盖既有配置值，非法值 SHALL 回退默认而非报错——0 与非数字（null、空串、布尔）SHALL 一律视为未配置并回退默认：幅度语义的比较量值为绝对改善量值（恒非负），0 阈值使 `量值 < 0` 永不触发，等价于关闭平台期检测而非更灵敏，静默失效比报错更危险。状态重建（server 与 Stop hook）SHALL 消费同一配置，保证判定与提示口径一致。`init_experiment` 另 SHALL 接受可选布尔 `deterministic`（持久化为 config 键 `deterministic`）：基准为确定性（逐位可复现）时，plateau 提示 SHALL 不建议 repeat 复测；提示文案 SHALL 反映配置的窗口与阈值（阈值以百分比呈现），未配置时文案与既有默认逐字一致。`confidence`（MAD 校准）SHALL 作为返回的显著字段置于 delta 之后、next_action_hint 之前，返回值 SHALL 含 `unit: "× noise"`（`value` 为 best−baseline 与 MAD 之比的倍数）。本次计算出的 `confidence` SHALL 同时快照写入账本 run 行（`confidence: {level, value}`，不含 unit），使事后分析无需重算即可回溯记录时刻的置信度；快照值与返回值 SHALL 同源一致（同一次计算）。返回 SHALL 含 `runs_left`（`maxIterations − 当前 segment 已跑数`；上限未显式配置时按默认 20 计）；`runs_left` 为 1 或 2 且上限存在时，next_action_hint SHALL 提示接近迭代上限（上限已到时的既有提示不变）。

#### Scenario: 平台期检测

- **WHEN** 最近 5 轮 metric 为 4.1/4.2/4.0/4.3/4.2（相对首轮 4.1 的最佳改善约 2.4%）
- **THEN** `plateau: false`（改善超阈值）；若为 4.1/4.1/4.05/4.2/4.1（最佳改善 < 1%）则 `plateau: true`

#### Scenario: 校准阈值生效

- **WHEN** `init_experiment` 以 `plateau_min_improvement: 0.0002` 开段，其后 5 轮最佳相对改善为 0.05%（默认 1% 阈值下会误报 plateau）
- **THEN** `plateau: false`（改善高于校准阈值），提示文案含 "0.02%" 而非 "1%"

#### Scenario: 零阈值回退默认而非关闭检测

- **WHEN** `.auto/config.json` 的 `plateauMinImprovement` 为 0、null、空串或布尔（`Number()` 强转下均退化）而平台期校准被认为在生效
- **THEN** 校准读数回退默认阈值（1%），平台期检测保持工作，SHALL NOT 以 0 为阈值静默失效

#### Scenario: deterministic 不建议 repeat 复测

- **WHEN** `init_experiment` 以 `deterministic: true` 开段且 plateau 触发
- **THEN** next_action_hint 不含 "repeat:3" 建议；未设置时建议保留

#### Scenario: deterministic 窗口内有进展不计平台期

- **WHEN** `init_experiment` 以 `deterministic: true` 开段，窗口 5 轮中存在一轮 keep 严格优于窗口起点前的 segment best（如 0.82922/0.828402/0.824887/0.83017/0.826868，窗口前 best 0.82922）
- **THEN** `plateau: false`（幅度语义下同一序列因最佳改善 0.11% < 1% 而误报 true，此为确定性细步长基准的既有缺陷）

#### Scenario: deterministic 连续无进展计平台期

- **WHEN** `init_experiment` 以 `deterministic: true` 开段，窗口 5 轮全部未超过窗口前 best
- **THEN** `plateau: true`（确定性下连续无进展即停滞的实证）

#### Scenario: 未传参不覆盖既有校准

- **WHEN** segment 1 以 `plateau_min_improvement: 0.0002` 开段，segment 2 以不带该参数的 `init_experiment` 重启
- **THEN** config 中 `plateauMinImprovement` 仍为 0.0002

#### Scenario: 返回字段顺序

- **WHEN** agent 以 keep 记录一次实验
- **THEN** 返回中 `confidence` 出现在 `delta` 之后、`next_action_hint` 之前

#### Scenario: confidence 单位标注

- **WHEN** agent 记录一次实验且置信度可计算
- **THEN** 返回 `confidence.unit === "× noise"`，账本行快照仍为 `{level, value}`

#### Scenario: confidence 快照入账本

- **WHEN** agent 记录一次实验（任意 status）
- **THEN** 账本 run 行含 `confidence: {level, value}`，`value` 与返回中 `confidence.value` 相等（同一次计算）

#### Scenario: 接近迭代上限提示

- **WHEN** 上限 5、已跑 4 轮时落账第 4 轮（`runs_left: 1`）
- **THEN** 返回含 `runs_left: 1`，next_action_hint 含接近上限提示；上限已到时既有 cap 提示优先

#### Scenario: 旧行缺字段可回放

- **WHEN** 账本含历史 run 行（无 `confidence` 字段）时执行 rebuildState 与审计校验
- **THEN** 状态重建与校验正常（字段按可缺省处理，不视为违规）

### Requirement: run 行树状态事实与残留提醒

每条 run 行 SHALL 记录落账时刻的机械树状态事实 `treeDirty`（会话状态豁免口径的 isDirty）；回滚残留非空时 SHALL 将残留清单落于该行 `residual`。回滚的收尾步骤（`git reset` 与 `git clean -fd`，Windows 文件锁为已知失败诱因）失败时 SHALL NOT 以异常吞掉其后的残留审计：审计 SHALL 无条件执行，收尾失败本身 SHALL 以命名的 `cleanupError` 事实随回滚结果呈现，server 侧 SHALL 以 stderr 诊断说明（诊断纪律：不阻断，但不得静默）。`run_experiment` SHALL 在「账本全局最后一条 run 行 residual 非空且当前工作树仍脏」时返回 advisory 警告（不拒绝——残留文件可能已被合法编辑）。度量解析 SHALL 对「形似 `METRIC` 行但解析失败」的行产生 stderr 响亮诊断，不得静默丢弃。

#### Scenario: run 行落树状态事实

- **WHEN** 工作树有会话状态之外的改动时落账（任意 status）
- **THEN** 账本 run 行含 `treeDirty: true`；干净树落账则该字段为 false

#### Scenario: 回滚残留落行并触发 run 侧提醒

- **WHEN** 回滚留下残留脏文件，随后树仍脏时调用 run_experiment
- **THEN** 该 run 行含 `residual` 清单；run_experiment 返回携带残留提醒（advisory）

#### Scenario: 清理失败不吞残留审计且响亮呈现

- **WHEN** 回滚的 `git reset` 或 `git clean -fd` 失败（如 Windows 文件锁、目录失去写权限），且此时尚有可恢复的脏文件
- **THEN** 回滚结果 SHALL 包含命中的脏文件清单与命名 `cleanupError`（指明哪一步失败），residual 审计照常执行返回，server 向 stderr 输出清理失败诊断，SHALL NOT 抛异常使 residual 信息丢失

#### Scenario: 近失 METRIC 行响亮诊断

- **WHEN** 基准输出形似 `METRIC` 但解析失败的行（如 `METRIC time_ms=abc`）
- **THEN** server 向 stderr 输出含该行内容的诊断，其余 METRIC 行照常解析

### Requirement: 配置与环境输入的诊断纪律

`AR_*` 环境变量存在但非法（非有限或非正数）时 SHALL 回退内置默认值并以 stderr 诊断说明（不得使非法值直接生效，也不得静默）。JSON-RPC 帧解析失败的行 SHALL 响应 `-32700`（id null）并输出 stderr 诊断，SHALL NOT 静默跳过。解析成功但顶层不是请求对象的帧（标量、null 等）SHALL 响应 `-32600`（Invalid Request，id null），SHALL NOT 静默丢弃（调用方将永久等待一个不会到来的响应）；批量数组（JSON-RPC 2.0 §4.2）SHALL 逐成员 dispatch，各成员按请求/通知各自处理；`ping` SHALL 以空结果应答（liveness probe，SHALL NOT 报 -32601 使部分客户端误判为传输错误）。无换行的输入流 SHALL 有界：缓冲超限时 SHALL 丢弃已缓冲输入并以 stderr 诊断说明，SHALL NOT 无界增长。`.auto/config.json` 不可解析或解析结果不是 JSON 对象（顶层 null/标量）时 SHALL 同径处理：回退项目目录并以 stderr 诊断说明，SHALL NOT 以裸 TypeError 使 server 启动即崩。`clear_experiments` 遇不可解析的 `.auto/config.json` SHALL 继续删除账本（clear 不新增失败模式），并以 stderr 诊断说明 `autoresearchOff` 未被重置。harness trace 记录失败 SHALL 输出 stderr 诊断（bookkeeping 不阻断，但不得静默）。

#### Scenario: 非法超时 env 回退并诊断

- **WHEN** server 以 `AR_BENCHMARK_TIMEOUT_MS=-1` 启动并执行基准
- **THEN** 使用默认 600s 超时（基准正常完成、metric 正常解析），stderr 含非法值诊断

#### Scenario: 非法 JSON 帧响应 -32700

- **WHEN** client 写入一行非 JSON 文本
- **THEN** server 响应 `{id: null, error: {code: -32700}}`，stderr 含该行摘要诊断

#### Scenario: 非对象帧响应 -32600

- **WHEN** client 写入一行合法 JSON 但顶层为标量（如 `42` 或 `"ping"`）
- **THEN** server 响应 `{id: null, error: {code: -32600, message: "Invalid Request"}}`，SHALL NOT 静默丢弃

#### Scenario: 批量帧逐成员应答

- **WHEN** client 写入一行 JSON 数组（含两个带 id 的请求）
- **THEN** 两个成员各自得到响应（服务器后续对普通请求仍正常应答）

#### Scenario: ping 以空结果应答

- **WHEN** client 发送 `{"jsonrpc":"2.0","id":7,"method":"ping"}`
- **THEN** server 响应 `{id: 7, result: {}}`，SHALL NOT 返回 -32601

#### Scenario: config.json 顶层标量回退并诊断

- **WHEN** `.auto/config.json` 内容为合法 JSON 标量（如 `null`）且存在 workingDir 语义
- **THEN** workingDir 解析回退项目目录，stderr 含「not a JSON object」诊断，MCP server 正常启动

#### Scenario: clear 容忍损坏 config

- **WHEN** `.auto/config.json` 为不可解析内容且账本存在，agent 调用 `clear_experiments`
- **THEN** 账本被删除、返回成功，stderr 说明 autoresearchOff 未重置，SHALL NOT 整体失败

#### Scenario: harness trace 失败可见

- **WHEN** harness trace 写入抛错（如 `.auto` 只读）
- **THEN** 宿主工具调用照常成功（不阻断），stderr 含诊断行
