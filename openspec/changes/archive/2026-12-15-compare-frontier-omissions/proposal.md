## Why

单次异常测量可能压过其他有效候选，直接删行或更改历史最佳会影响后续实验解释。用户需要先看到排除前后的差别，再决定复验哪些候选。

## What Changes

允许复盘时按当前段轮次和非空理由临时排除候选，额外报告替代前沿、新进入和退出轮次。原前沿及账本不变，拒绝无效、重复或原本不可比较的轮次。

## Capabilities

### Modified Capabilities

- `autoresearch/experiment-loop`：异常轮次敏感性分析

## Impact

插件脚本、规程与测试，保持旧账本兼容。
