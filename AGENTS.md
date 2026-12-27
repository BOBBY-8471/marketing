# 美号网 V4.0 营销创意部开发约定

这是独立工程。在这里开发时先读 README.md、docs/HANDOFF.md 和 docs/PROGRESS.md，再按问题看对应专题。不要把本文件放入业务任务。workspace/common 与 workspace/agents 下的 AGENTS.md 是业务资料，仅在业务会话内作为岗位说明。

- 当前只实现手机靓号营销创意部。A01 是首个试运行岗位，其他八个岗位保留各自独立工作空间。不要新增总监、审稿、选品或跨行业岗位。
- 遵循 shared/schema.ts 的类型和验证规则。业务访问通过授权工具。禁止将本机密钥、成本、利润、客户隐私或未授权库存送入模型。
- 任何运行都必须保留任务、运行、创意的独立标识。失败不能回退到演示结果，禁止未经确认自动重试、切换供应商或开启付费计划。
- 保持 .local、.env、node_modules 和 dist 不入库。数据库版本只增不改。不要重置已存在的数据库。
- 修改完成后运行 npm test 和 npm run build。前端另测 npm run test:ui。smoke 和 test:live 使用真实连接，只有明确要求验证真实执行时才运行。
- 更新 docs/PROGRESS.md 与 docs/HANDOFF.md，写清哪些是实测，哪些仍为预留。
