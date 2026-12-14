## Why

重访失败假设时只有文字说明，复杂改动需要重新实现。按需保留用户选定的差异可以复用代码，又不改变原有的失败回滚和提交历史。

## What Changes

使用临时索引将研究目录内显式指定文件相对 HEAD 的二进制兼容差异保存为本地补丁。禁止覆盖已有补丁或收集会话目录。恢复先检查可应用性，不自动提交。

## Capabilities

### Modified Capabilities

- `autoresearch/experiment-loop`：按需保留实验补丁

## Impact

插件脚本、规程与测试，保持旧账本兼容。
