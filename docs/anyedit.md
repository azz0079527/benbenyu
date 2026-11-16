# 万能改图

入口：单图创作 → 万能改图，路由 `#anyedit/<projectId>`。

支持必填原图、2000 字以内修改要求、选填一张参考图。两张图分别保存为 `anyedit.sourceId` 和 `anyedit.referenceId`；原图始终是模型输入的第一张。参考图不能和原图相同。

支持原图比例、指定比例、自定义宽高、1K / 2K / 4K 和每次 1–2 张。模型读取现有模型设置。最终尺寸支持范围与实际画质取决于连接的图片服务。

`POST /api/projects/:id/anyedit-generate` 使用已保存参数，要求 `updatedAt` 与 `requestId`，防止旧参数提交、重复请求和同项目并发。复用现有队列、失败重试、作品下载、批次 ZIP、快照回填。

`POST /api/projects/:id/anyedit-polish` 调用已配置文本服务，显示润色结果，用户采用后才替换原指令。

真实改图复用 `/images/edits` 适配器，要求接口接受图片表单并返回 `b64_json`。未连接服务时可使用本地演示：演示为带明确标识的原图排版，不执行 AI 修改，不调用付费模型。演示任务自动显示于“功能示例”。

校验：`node --test test/anyedit.test.mjs test/smart.test.mjs`、`npm run check`。自动测试使用临时数据目录与禁用外部服务的独立进程，不改动实际素材、模型设置和作品。

2026-11-11：在 4318 完成原图上传、必填校验、两张演示结果与页面检查。真实付费生成未作为本轮搭建测试执行。
