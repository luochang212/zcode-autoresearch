## ADDED Requirements

### Requirement: 复盘证据及文件身份一致性

插件 SHALL 提供以下能力。按实际检查失败状态记录 checksFailed，不依赖决策名称。配对复验同时核对可选的 .auto/evaluate.mjs 内容与存在性。补丁路径只转换本平台的目录分隔符。

#### Scenario: 复盘证据及文件身份一致性

- **WHEN** 检查失败后丢弃、评测模块不同或指定含反斜杠的普通文件
- **THEN** 分别排除失败候选、拒绝比较、准确恢复指定文件
