## Why

单次实验中位数难以消除运行顺序带来的偏差，整个实验段的进展也不能说明最新一次微小改善能否在独立复测中重现。

## What Changes

对两个已准备目录的相同基准和可选检查脚本交替执行正反顺序，按指标方向输出每对原值、改善中位数及胜平负次数。脚本不一致、缺测、超时或检查失败时不得报告成功。

## Capabilities

### Modified Capabilities

- `autoresearch/experiment-loop`：独立配对复验

## Impact

插件脚本、规程与测试，保持旧账本兼容。
