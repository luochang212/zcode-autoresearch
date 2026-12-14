# 代码优化对照任务

在仓库根目录执行 `node benchmarks/smoke.mjs`，在临时目录比较相同实现和预设的 Set 实现。耗时有噪声，测试只断言确定性结果和正确性约束。此命令不调用模型。

## 跨工具评测

1. 为每个参赛工具各生成独立目录。例如 `node benchmarks/prepare.mjs trial-a time`，另为对照组生成相同的基线目录。在每个目录单独初始化 Git 并提交起点。保存原始评测脚本，最终复验时在新生成的目录仅替换 candidate.mjs。
2. 将 TASK.md 原文交给工具。size 比较字节数，time 比较固定输入的平均耗时，tradeoff 比较初始字节上限内的耗时。三者共用排序去重任务，不能外推到其他工作负载。各工具统一模型、机器、Node 版本、时长和令牌上限，串行运行，交替工具顺序。
3. 使用 `node plugin/scripts/verify-pair.ts baseline trial-a time_ms lower 6` 独立复验，size 改用 bytes。先对两个基线做相同复验估算环境波动。每组至少五次独立会话，逐次报告原始 JSON、总时长、令牌、是否需要人介入。分别报告复验失败数和通过检查但改善中位数不为正的次数，禁止只取最好的一次。
