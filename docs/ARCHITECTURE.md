# 技术架构

浏览器运行 React 与 TypeScript。开发阶段使用 Vite 中间件，构建后由 Express 提供静态文件。同源 JSON API 负责读写，SSE 负责事件。服务绑定 IPv4 回环地址，面向可信单用户电脑。

1. backend/src/api/app.ts 校验请求来源，处理资料、岗位与运行操作。
2. agents/registry.ts 扫描目录并关联技能和工具。shared/schema.ts 定义客户端类型和 Zod 契约。
3. runtime/manager.ts 将任务与运行分开记录。等待队列按入库序推进，默认并发 1，上限 8。每次运行有独立 AbortController。
4. workspace/prepare.ts 生成任务快照。harness/codex.ts 启动独立原生 CLI 子进程。动态工具由 tools/gateway.ts 响应。
5. database/db.ts 管理迁移和持久化。候选通过事务保存后触发事件，页面取最新详情。历史回放不调用模型。

当前不支持跨机器部署或多实例调度。接入主工作台前需补齐身份鉴别、租户鉴权、分页查询和生产审计。
