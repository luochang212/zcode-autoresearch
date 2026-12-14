## Why

真实 MCP 调用中，超限改善无法放弃，已回滚的 crash 阻断新改动，旧测量穿越 init，绕过审计后拼错状态触发回滚。

## What Changes

串行执行同一服务的工具请求，成对持久化观测和判定。用回滚验证结果区分残留与新编辑，用已测成本重放 discard 理由，状态校验独立于审计。

## Impact

涉及插件及其测试。保留已有账本格式，验证记录见 docs/research/lifecycle-review.md。
