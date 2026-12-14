## ADDED Requirements

### Requirement: 重复测量证据留存

当 repeat 大于一时，run_experiment SHALL 返回 repeat_summary，包含有限主指标个数、缺测次数、执行失败次数和主指标中位绝对偏差（无值为 null）。log_experiment SHALL 将对应观测的有序 runs 写入账本 repetitions，保持聚合、审计与决策语义不变。

#### Scenario: 复核样本

- **WHEN** 三次主指标为 41、42、43 并成功记账
- **THEN** 偏差为 1，账本可按原序还原三次测量

#### Scenario: 单次测量

- **WHEN** 下一轮只测一次
- **THEN** 响应和账本不带上一轮的重复证据
