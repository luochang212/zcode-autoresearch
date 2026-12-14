## Why

不完整分组可能在验证前覆盖本地文件，跨组重命名的路径集口径也不同。

## What Changes

使用独立临时索引从 Git 对象构造分支，避免切换用户工作树，统一禁用重命名推断。

## Impact

涉及插件及其测试。保留已有账本格式，验证记录见 docs/research/lifecycle-review.md。
