## Why

实验复盘和补丁保存只能从独立脚本调用，容易在回滚前遗忘。最终交付时，实验段最佳值与独立复验结果也缺少清晰区分。

## What Changes

提供只读 review_experiments 工具，按最新段返回基线、最佳保留轮次、异常证据及可选多目标分析。log_experiment 支持指定文件在回滚前保存补丁，失败时保留原工作区和待记账观测，成功后记录标签。配对复验报告按运行顺序分组并提供可选的不可覆盖报告输出，收尾时区分复验与历史成绩。

当完整的非确定性重复测量仅取得不超过本轮 MAD 的微小改善时，提示复验。

## Capabilities

### Modified Capabilities

- `autoresearch/experiment-loop`：实验循环复盘与交付证据

## Impact

MCP 工具、插件脚本、规程与测试，保持旧账本兼容。
