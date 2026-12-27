# 任务工作空间与隔离

- 项目根目录供开发使用。workspace/common 与 workspace/agents 是模板。企业资料种子在 common/company 下。
- 每次执行在 .local/runs/运行编号 下创建独立目录。AGENTS.md 合并公共与岗位说明，.agents/skills 放许可技能，knowledge 存当次企业快照。common 和 role 子目录承载按来源分开的知识和参考资料。
- memory/notes.json 最多收录该岗位最近八条可追溯记忆。没有记忆时保持空列表。tools/manifest.json 只列本次可用工具。task 保存任务和资料索引，outputs/result.json 是成功成果副本。
- 任务目录使用本地项目边界，禁用自动拼接项目说明。CLI 会话不获得宿主执行环境。read_workspace 只查内存清单，不把模型给出的路径交给文件系统。文档仅装载文本、Markdown、CSV 和 JSON，跳过链接。未经允许的历史、商品、需求和反馈不提供工具。
- 操作系统层仍是同一 Windows 用户。当前是本机可信模板场景，不能当作抵御恶意插件或第三方二进制的虚拟机。业务配置和工具注册必须由受信任人员维护。

企业资料版本在创建运行时固定。运行前复查岗位授权。模板说明、技能和参考资料以准备时快照为准，事后可在运行目录复查。
