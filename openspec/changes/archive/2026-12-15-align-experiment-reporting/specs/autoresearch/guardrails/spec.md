## MODIFIED Requirements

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
