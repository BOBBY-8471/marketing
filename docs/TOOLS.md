# 业务工具

工具定义集中在 backend/src/tools/catalog.ts，包含用途、读写类型、所属模块、超时与输入输出 Schema。授权由岗位清单与任务许可共同决定。实际调用和用时写入 tool_calls。

| 工具 | 当前行为 |
|---|---|
| get_company_profile | 按本轮企业版本读取全部资料或指定章节 |
| read_workspace | 仅返回本次任务清单中的资料 |
| search_creatives | 关键词检索，空串查最近内容，limit 为 1 到 20 |
| get_creative | 按创意编号查详情 |
| find_similar_creatives | 标题和正文的相邻双字重合度，供初筛 |
| submit_creative | 保存脱敏草稿，再按 shared/schema.ts 校验，成功后逐条事务入库 |
| get_used_creatives | A09 按任务读取操作者登记的原作及实际使用凭据，含版本、距使用天数和剩余建议间隔。空关键词返回当次登记内容 |
| get_feedback | 预留人工反馈 |
| search_products、get_product_features、search_demands | 预留商品和需求 |
| get_calendar_events | 预留未来七天日历 |

A09 表单将 reuse 存入任务与运行输入快照。服务端核对历史读取权限、原作版本、日期和提交的 parentCreativeIds。未提供凭据时本地返回 NoResult，不请求模型。仅支持单条原作，不对外部制作或发布做自动核验。A06 的 preparationWindow 是北京时间的备稿日期范围，具体节日仍需核实。

预留工具不发送给业务会话。工具没有独立外网 HTTP 入口，提交身份绑定正在运行的会话。同步本地工具设 5 秒耗时检查，不能抢占执行中的同步操作。写入提交成功后优先保留成果。

校验覆盖字段、来源形式、部分金额与商品表述、授权、数量和重复。当前 productRefs 必须为空。标题或正文规范化后精确重复、正文双字相似度达到 0.86 会被拒绝。相似度不能判断全部语义重复，来源网址格式也不能替代外部事实核验。
