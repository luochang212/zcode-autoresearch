## Why

重复测量只在工具响应中展示样本，事后难以复核中位数和异常退出。

## What Changes

保存逐次测量证据，返回本次测量的离散程度和失败次数。

## Capabilities

### Modified Capabilities

- `autoresearch/experiment-loop`：扩展重复测量结果和账本。

## Impact

涉及 MCP、账本可选字段与规程。旧账本无需迁移。
