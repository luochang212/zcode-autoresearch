## Context

跨方案的 confidence 无法说明同一候选的波动。

## Goals / Non-Goals

提供描述统计，不做显著性推断，不改 keep 规则。

## Decisions

复用 pendingObservation 传递 runs。主指标样本与原中位数同口径，另列失败和缺测次数，避免静默删值。仅保存结构化测量，不保存命令或输出。

## Risks / Trade-offs

重复测量最多十次，指标较多时账本会增大。单次不增加字段。
