# 贡献约定

高频纪律（测试必须通过、行为变更走 openspec change 等）见根目录 `AGENTS.md`；本文件承载隐私卫生与提交相关的低频细节。

## 隐私与引用卫生

仓库内不得出现：

- **API key** 与任何凭据；
- **绝对路径**（`/Users/...`、`/tmp/...` 等）——路径一律相对，或使用宿主模板变量（`${ZCODE_PLUGIN_ROOT}`、`${ZCODE_PROJECT_DIR}`）;
- **个人邮箱**。

文档与代码注释**不得内嵌提交哈希**（ADRKit 同款教训：散文里的哈希不可读、跨仓库悬空）。证据由日期、版本号、回归测试与 git 历史承载；哈希只活在 git 历史与运行时指纹里。

## 提交纪律

- 提交分批按逻辑单元（chore/docs/spec/feat），**同一文件只出现在一个提交里**。
- `.gitignore` 排除：`/archived/`（仅根目录草稿本）、`node_modules/`、`*.tgz`、`.husky/_`。

## Git 钩子（husky + lint-staged）

- **pre-commit**：对暂存文件自动跑 `eslint --fix`、`prettier --write`、`bash -n`。
- **pre-push**：按待推送的所有 ref 判断。仅根 README、docs 下的 Markdown 和 assets 直属展示图片改动时跑仓库契约测试，其余情况跑 typecheck + 全量测试（`git push --no-verify` 可跳过）。
- 首次克隆后 `npm install` 即安装开发工具并启用钩子。
