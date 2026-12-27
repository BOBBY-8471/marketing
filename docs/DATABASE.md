# SQLite 与备份

数据库位于 .local/data/creative.sqlite。Node 内置 node:sqlite 在本机 24.14.0 会打印实验特性提示。启用外键、WAL 和忙等待。backend/src/database/db.ts 按 PRAGMA user_version 顺序迁移，每版独立事务。v1 初始化表，v2 保存每次运行的实际输入快照。旧记录可回读原始任务输入。

| 表 | 责任 |
|---|---|
| company_profiles | 只追加企业资料版本及时间，最新一条为权威资料 |
| agents、skills、skill_versions、agent_skills | 岗位配置索引、技能启停、版本及关联 |
| tools、agent_tools、harness_configs | 工具定义、授权和无凭据的 CLI 探测结果 |
| tasks、task_runs | 原始需求、部门、空间、每次独立执行与前一次运行 |
| task_events、tool_calls | 顺序事件、调用结果、用时及错误 |
| creative_drafts、creatives、creative_versions | 脱敏原始草稿、通过校验的候选与版本 |
| creative_search、creative_pairs | 按岗倒序的类型和机制索引，及标题、正文、机制的相邻双字倒排索引 |
| creative_logic、creative_logic_terms | 四项创意逻辑的摘要、规范化签名、各项字对数量和倒排索引，以及兼容旧稿的业务线索 |
| feedback、memory_entries | 人工反馈和带来源的岗位记忆，预留后续写入流程 |
| settings | 并发设置与单服务进程标记 |

岗位配置以 agent.json 为准，扫描时更新索引。删除模板不级联删除历史。任务 ID 对应多次运行，每条成果关联某次运行及一个草稿。模板修改不会改变旧运行的配置快照。

v3 新增工具回包字节、历史返回条数和运行索引。v4 在同一库中按原入库顺序回填摘要和不重复的双字集合。新创意、版本和检索索引一同提交，任何一项失败时回滚。当前只写新创意。将来引入版本修订时，须在同一事务中更新检索索引。

v5 仅追加派生索引。旧记录回填时从标题、正文、创意机制、核心构思和读者反应提取有限线索，保留原始 payload、版本和 ID，缺乏结构化描述时签名为空。新稿单独比较四项，忽略 prop 字段。改变线索词表时应在隔离副本复核命中，再同步更新已索引记录的派生词项和数量。相似检索按倒排词项聚合，不逐次读取全库正文。

工作台状态只携带最近三条创意预览与总数。人工库按岗位与关键词分页，每页 20 条，预览只显示正文前 140 字，搜索仍检查完整正文。详情按 ID 读取，导出包含所有匹配项。A09 在进入表单且具备读取权限时另取原作标题、版本和日期。完整运行列表仍在状态中。

## 备份与恢复

在系统设置点击「创建本地备份」或执行 npm run backup。使用 SQLite 在线备份生成独立文件。另行备份 workspace 和 .local/runs 以保留模板及快照原件。备份和报告只保存在本机，不宜对外公开。

恢复时先停服务，完整保留当前 .local/data 目录作为回退。在新建的空 data 目录内放入已核实的备份，命名 creative.sqlite，避免旧 WAL 文件与新库混用。启动时检查运行状态和企业版本。测试库位于 .local/checks，每次使用独立子目录。
