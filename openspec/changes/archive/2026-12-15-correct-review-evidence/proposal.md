## Why

实测检查失败后用 discard 记账仍会进入前沿，不同评测任务共用入口导致误判可比，且在支持反斜杠文件名的平台上补丁会选择另一个文件。

## What Changes

按实际检查失败状态记录 checksFailed，不依赖决策名称。配对复验同时核对可选的 .auto/evaluate.mjs 内容与存在性。补丁路径只转换本平台的目录分隔符。

## Capabilities

### Modified Capabilities

- `autoresearch/experiment-loop`：复盘证据及文件身份一致性

## Impact

插件脚本、规程与测试，保持旧账本兼容。
