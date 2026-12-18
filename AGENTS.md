# Shelfie Git 提交与发布规则

- 每次创建真实 Git 提交时，必须将应用版本号末位加一。.githooks/pre-commit 会调用 scripts/bump-version.mjs，自动同步并暂存 package.json 与 package-lock.json。
- 每个发布提交完成后，创建与应用版本一致的 vX.Y.Z 标签，并将分支和标签推送到 GitHub。
- 如果版本文件不一致或版本号格式无效，钩子会中止提交。修复版本文件后再提交。