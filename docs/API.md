# 本机 HTTP API

浏览器使用同源 /api。默认 http://127.0.0.1:4317。写请求附 X-Meihao 值 workspace 和 application/json 请求体。仅服务于本机可信用户。写请求的来源校验不能代替多用户鉴权。失败返回带 error 的 JSON。

| 方法与路径 | 请求和结果 |
|---|---|
| GET /state | 岗位、资料、引擎、历史、成果与近期工具调用 |
| POST /inspect | 更新引擎可用性和模型目录 |
| POST /reload | 重新发现模板、技能和工具 |
| PUT /agents/:id | 传完整 agent.json，校验并原子替换配置，不允许修改编号与开发阶段 |
| PUT /skills/:id | enabled 布尔值，修改全局启用状态 |
| GET /company/:version | 读取不可变的资料快照 |
| PUT /company | base 为当前版本号，docs 为完整六份 Markdown，提交生成新版本 |
| PUT /settings | concurrency 为 1 至 8 的整数 |
| POST /runs | 新建任务并排队，返回新运行。必填 agentId 与 goal，其他字段见 shared/schema.ts |
| GET /runs/:id | 运行参数、事件、脱敏草稿、成果、文件清单 |
| GET /runs/:id/events | SSE，支持 after 或 Last-Event-ID，终态发送 end |
| POST /runs/:id/cancel | 取消等待或正在执行的运行 |
| POST /runs/:id/retry | 人工按当前岗位配置重新执行完整需求 |
| POST /runs/:id/resume | 按原任务目标减去所有已有成果，启动剩余工作 |
| GET /runs/:id/export | 下载完整 JSON 报告 |
| POST /backup | 生成 SQLite 备份，返回本地路径 |

新建任务省略 `web` 时继承岗位 `capabilities.webSearch`，当前九岗均为 `live`。引擎不支持搜索时默认禁网。显式传入 `disabled` 可单次禁网，`auto` 授权按需判断，`live` 允许实时搜索。岗位禁网或引擎不支持搜索时，显式请求 `auto` 或 `live` 会被拒绝。重跑和恢复沿用原任务的联网策略，仍须通过当前岗位及引擎检查。

历史查询可关闭，sample 默认关闭。新建、重跑和恢复可能导致真实计费。恢复沿用 task_id，保留 previous，生成新 run_id。调用方不能指定工作目录、原生命令和业务工具执行上下文。
