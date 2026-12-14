# 版本与发布

发布前先读 AGENTS.md 铁律（测试必须通过、提交纪律）。本文件承载发布相关的低频细节；版本号与发布动作以此处为准。

## 版本号

- 双写 `plugin/.zcode-plugin/plugin.json` 与根 `marketplace.json`，两处不一致会被 `tests/marketplace-contract.test.ts` 硬拒。
- 正式分发以上游 `zai-org/zcode-plugins` 市场为准；本仓库可作为开发源被添加为市场（跟随 `main`，非稳定版）。

## 发布步骤

1. 确认待发布改动全部落地且 `npm test` 全量通过（pre-push 钩子也会再跑一遍）。
2. 双写版本号（见上）。
3. 在已发布快照上打 **annotated tag** + **GitHub Release**。
4. **不挂构建产物**：市场 zip 是唯一权威包，Release 页不放附件。

## 当前基线

`v0.2.0`（annotated tag）。未发布改动用 `git diff v0.2.0..HEAD -- plugin/` 对比；每次发布后更新本节（基线只在此处维护，AGENTS.md 铁律 8 指向本文件）。

> 2026-12-15 曾打 `v0.3.0` tag 并发 Release，同日撤销：上游市场尚未接受 0.2.0，同步 PR 维持 0.2.0（官方市场从未出现 0.3.0，号段可复用）。
