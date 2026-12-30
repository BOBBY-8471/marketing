# V4.5 R04 开发交接

## A02 话题营销 · 第三版试用

- `workspace/agents/A02/config.json` 定义 H01 至 H07 和试用版摘要。运行时只使用 `AGENTS.md` 和 `skills/topic-marketing/SKILL.md` 两份业务正文。`review/`、试跑记录和原稿不进入会话。通过 `python -X utf8 -B tools/a01_workspace.py --check-topic` 校验版本。
- A02 与 A01 共用第三版抽样、批次、模型连接、查重、调度与审核。前端以 `a02Versions` 保存快照。后端按 `/a02/` 路由选择岗位，记录写入 `.local/a02/`。七类 ABCD 每轮 28 条。检查 `node tests/topic.cjs`、`tests/a02_workspace_test.py` 和 `tests/a01_ui.py`。首轮 H01 用本机服务模块独立执行，工作台内手动回填了四条原文，详见[试跑记录](workspace/agents/A02/试跑/H01-同价取舍.md)。

## A06 节日窗口

- `dist/fourth.js` 的 `holidayCalendar` 负责 B01 的公历、农历、节气和浮动星期日期。日历数据按 `movable` 顺序保存月日，超出年份时略过未核实日期。`checkPlans` 按北京时间检查，共用调度锁并在写入会话时再次去重。以节日所在公历年和 B01 编号生成唯一键，元旦使用次年编号。任务只创建会话，不走 A01 的自动执行队列。
- `dist/third.js` 和 `dist/third.css` 绘制 21 天时间轴，`dist/app.js` 在列表分页前排序。`dist/agents.js` 从内置节日资料获取策划、受众、时段与审核提醒。验证命令为 `node tests/holiday.cjs` 和 `python -X utf8 -B tests/holiday_ui.py`。

## 本机认证和今日素材

- 管理端左下角、批次、单次会话和调度均以新标签页打开 `#/admin/cli`。`dist/agents.js` 将确认过的 mode 和 engine 保存在 `meihao.workspace.4.5.cli.v1`，通过 storage 事件同步，服务重启后按已保存信息核对。只保存连接元数据。直接打开认证页不会启动调度。
- `local_studio.py` 的 `/cli/status`、`/cli/login` 和 `/cli/cancel` 只接受带工作台请求令牌的同源 POST 和空对象。`tools/cli_auth.py` 调用本机 Codex app-server 读取账号和启动浏览器授权，登录与生成共用运行锁。服务只返回脱敏身份，切换登录时清空已检测模型。自定义供应商配置不变。
- 今日新增素材用会话编号和候选序号定位每条记录，`reviewCandidate` 复用去重和状态写入。「不入库」按原有已退回状态记录，不强制输入原因。来源会话里的详细退回流程保留。用 `tests/cli_auth_test.py`、`tests/fourth.cjs` 和 `tests/a01_ui.py` 验证。

## A01 第三版 · 独立句式会话

- 运行配置与已确认的业务正文分开。生成工具将四种标点规则同步到 `dist/a01-data.js`。使用 `python -X utf8 -B tools/a01_workspace.py --prepare X01 --format B` 创建单个工作空间供检查。
- `dist/demand.js` 以分类 × 句式 × 轮次生成会话。批次参数在第一条记录的 batch 中，其他会话持有 batchId。快照文本按批准版本共享，案例按子会话冻结并在启动前校验。时间轴和执行历史以批次为单位，审核、入库以单条会话为单位。旧多标题会话按原结构展示。
- `dist/fourth.js` 的调度器在打开的工作台内运行。计划按北京时间和 planId 防重，同源标签页支持 Web Locks 时串行检查。旧计划默认一轮，手动触发与自动创建不会自行调用 CLI。自动生成沿用默认模型并单独授权，保存后锁定当时的连接。刷新时已触发的计划只恢复报告查询。
- `tools/a01_service.py` 的 /a01/start 接收 jobs、groups 和共享的 blocked 索引。每批持有一次服务锁，内部使用限制并发的线程池。每条会话启动独立的临时 Codex Thread。相同批次不能再次启动。批次目录内 batch.json 记录子会话 ID。批次状态只返回摘要，单个 ID 可加载完整事件记录。批内重复检查在提交时加锁。
- 使用 `tests/a01_batch_test.py` 验证离线 36 条、并发冲突、取消和重启。`tests/a01_loopback.py` 使用真实 CLI 与隔离的本地模拟模型检查四个不同 Thread ID。`tests/a01_ui.py` 在隔离浏览器验证预览、刷新恢复、送审、评级和排期，不写入正式浏览器存储。


- 已确认的工作文件为 `workspace/agents/A01/AGENTS.md`、`skills/demand-marketing/SKILL.md` 和 `config.json`。两个文件的 SHA-256 按 UTF-8、LF 计算。变更业务正文需先确定新版本，再更新对应摘要并执行 `python -X utf8 tools/a01_workspace.py`。用 `--check` 比对静态文件。原 categories、review 和旧版提示词仅供历史核对。旧「待确认.html」链接现在展示已确认的第三版。
- `dist/demand.js` 隔离 A01.3 分支，按会话冻结 SS/S 随机标题。前端保留本轮抽中 ID，模型只看到标题。旧版依旧可复查。不要使用旧版输出校验器或把浏览器反馈、全量历史写进新提示词。
- `local_studio.py` 提供本机接口。/a01/check 只核对 CLI、禁用外部技能并建立只读 Thread。/a01/start 以会话 ID 防重。/a01/status 读取报告，/a01/cancel 中断。目录在 `.local/a01/<会话 ID>/`，子目录 workspace 为本轮工作目录，report.json 不在模型的业务读取清单中。已触发任务刷新后只恢复查询。不要把 .local 提交到版本库。
- `tools/a01_codex.py` 使用 app-server --stdio、ephemeral thread、动态工具和本机已有凭据。供应商与模型由界面选定后核验。使用 CLI 支持的开关及临时技能禁用清单，不修改全局配置。内建计划等协议能力与注册的三个业务工具分开。非白名单工具请求停止本轮。每次累计用量直接覆盖，未知量保留为空。
- `tools/a01_titles.py` 按角色激活 read_workspace、find_similar、submit_titles。相似匹配为本地文本启发式。模型侧只有本次样本和本次候选可显示相似文本。跨分类、跨句式、待审核和差评标题只在本机拦截重复。无完整提交时保留失败记录。交付本机调试，真实生成和连续压力测试由用户手动开启。

## 第四版导航调整

- 任务排期下的今日排期、调度管理、执行历史分别使用 #/admin/timeline、#/admin/schedule、#/admin/executions。按 planId 区分调度触发和普通会话。#/admin/runs 是工作台下独立的 Agent 会话记录。
- 原作品管理入口兼容跳转到图文作品库。图文和视频作品的操作按类型分别进入 imageShelf 和 videoShelf。只有管理端作品库包含草稿和已撤回作品。
- 已移除帮助和整库 JSON 导出操作，保留素材 CSV、作品文件和任务提示词导出，未迁移或清除已有存储。

## 第四版修订

- revision.js 管理素材详情、五档评级、创作页和跨标签页同步。#/admin/editor 使用 source 和 media 指定素材和类型。工作台新增 #/admin/timeline 和 #/admin/videoPosts。企业管理下的 #/admin/archive 按评级实时筛选。
- 评级和手工补充的正文均保存在 marks 中。已有「优质」按 S 兼容，SS 和 S 可进入 Agent 的优质参考样本。正文显示优先使用手工正文，其次为完整故事。作品平台保留在 works 和 log.snapshot 的 platform 字段。
- 同源标签页通过 storage 事件同步，避免整页重载。并发编辑草稿时，保存前校验上次更新时间。运行 node tests/revision.cjs 验证评级、正文、归档和平台选项。

## 第四版变更

- 管理端路由为 #/admin/control、#/admin/leads、#/admin/publishing 与 #/admin/schedule。第四版逻辑在 dist/fourth.js 和 dist/fourth.css。沿用旧版存储键，production.plans 按需创建，旧会话继续显示。
- checkPlans 在页面初始化、回到前台和每 15 秒检查一次。按上海日期和分钟触发。工作日仅指周一至周五。按 planId 和 planDay 查重，保留原定时间 plannedAt，时间轴展示会话实际建立时间。自动调度只调用 makeSession。手动回填和本机返回均保存 timeCompleted，旧数据缺少该字段时使用会话创建时间。
- dailyData 按 agentKey 关联入库素材，待发布按 taken、已发布按 published 统计。尚无单独的计划发布日期或外部发布接口。
- 本地存储无法保证多端并发或浏览器关闭后的定时执行。生产化时将调度迁移到服务端，数据库为计划和触发日期建联合唯一键，加入权限校验、消费上限和执行日志。
- 回归检查可运行 node tests/fourth.cjs，覆盖自动触发、重复触发保护、审核入库去重、视频排除和跨日发布。

## 第三版变更

- third.js 管理分组侧栏、营销素材筛选、两类创作入口及版本记录。入口 #/admin/library、#/admin/imageRecent、#/admin/videoRecent、#/admin/textStyles 和 #/admin/genStyles 可直接访问。
- styles.js 负责模板、提示词与浏览器 Canvas 渲染。third.css 覆盖新版样式。保持原存储键不变，新增 production.designs 保存自定义风格，works 中的 layout 和 brief 保留作品当时的风格值，log 中的 snapshot 保留编辑版本。模板内仅保存参数，不存储位图。旧 SVG 封面继续兼容。
- 当前会话历史按已保存作品记录，不包含未保存的输入。企业角色仍由浏览器切换，后续落库需要独立校验权限。生图模型与员工账号系统均未接入。

## 当前代码

- dist/index.html 加载普通浏览器脚本，不需要打包构建。style.css、studio.css 分别包含原素材界面和工作台布局。icons.js、covers.js 包含自绘图标、插图与可下载 SVG。
- catalog.js 内置 738 条样本。原 654 条保持不变，追加 A02 话题营销 H01 至 H07 共 84 条，均未预设评级。分类理解和原编号见 `A02业务原稿.md`。store.js 和 app.js 保留第一版的标题、评价、历史、导出逻辑。旧领取数据仅用于追溯和归还。
- production.js、studio.js 负责双端路由、独立作品、草稿、领取、登记、企业知识。agents.js、demand.js 管理 7 组配置、会话快照、模型回填、校验、审核、商品录入。
- local_studio.py 的批次与单次会话共用已检测的 Codex app-server 连接。/generate 在校验 mode、engine 后新建无业务工具的只读临时会话，以最后一条正文为结果。普通网页不访问本机服务。
- 浏览器键 meihao.workspace.4.5.v1 保存原版 added、marks、events，meihao.workspace.4.5.production.r2 保存 works、docs、sessions、configs、log、stock。迁移按稳定 ID 去重，排除演示作品时需同步处理相关事件。

## 下阶段建议

保留本次双端与素材层级，先接真实账号和持久化。服务端区分运营员与管理员，权限校验覆盖每个写入动作。分开 materials、works 与 claims。一条选题可以衍生多份成品，按作品 ID 原子领取，重复请求返回冲突。用两名员工同时领取、越权归还、刷新、备份恢复做验收。

随后把模型执行移到受控的服务端任务队列，持久化会话和失败信息，增加取消、重试、额度限制。用 A01 X01 做第一条真实质量评估链路。优先保留知识及配置的历史版本、输入、输出、校验结果、人工退回和入库明细。后续再做自动补库、基于库存的营销、图片生成和分镜生产。当前仅有人工编辑、模板封面和文稿下载，没有视频渲染或外部发布任务。
