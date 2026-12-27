# 运行引擎

本机验证使用 npm 安装的 Windows 原生 codex-cli 0.153.4。实际路径和当前模型可在「系统设置」或 npm run inspect 查看。优先查找 npm 的 vendor 目录，再检查 PATH。CODEX_BIN 可指定受信任的 codex.exe 绝对路径。

检查了 --help、exec --help、features list、app-server --help 及本机生成的协议类型。exec 提供非交互、JSON 事件和输出结构参数。本工程采用 codex app-server --stdio，让同一轮内的多次工具调用都能立即返回结构化校验结果。

- 登录检查只保留类别，不输出 CLI 返回的认证细节。不访问认证文件或改写全局配置。
- initialize 开启本机协议需要的实验能力。model/list 提供目录，thread/start 确认本机默认供应商和模型。自定义连接的默认模型可能未列入目录。未列出的任意手填名称不能启动。
- 每次运行使用只读、临时会话，禁止审批、关闭宿主环境与通用命令、电脑控制、插件和多 Agent。检查工作目录、外部指令来源和 MCP 状态。若存在已启用的额外 MCP 连接则停止。
- 通过开发者指令传入本轮业务 AGENTS.md。turn/start 发送任务和原生 dynamicTools。item/tool/call 交给运行专属的工具白名单。没有将内部推理写入事件流。
- A01 至 A09 的新任务默认允许实时搜索。任务快照中的 `live` 和 `auto` 都会启用 CLI 原生 web_search，并在业务指令和任务正文里明确授权。仅可用公开信息检索，不向外部发送内部资料和客户隐私。选择 `disabled` 时关闭搜索，拒收外部网页来源。实际搜索可在事件流里查看 research.started、research.finished 和网页读取记录。授权本身不代表已检索。
- thread/tokenUsage/updated 取最新累计统计，不重复求和。上下文容量、输入、缓存、输出、推理分列。最近和峰值增量以相邻累计输入之差计算，第一次从零起算。区间不能解释成单次请求或实际上下文占用。每条平均输入按本次入库数计算，未入库时不计算。模型费用、工具费用和订阅额度无法核实时留空。maxOutputTokens 保持 null。无法实现金额硬限制的连接在设置预算后拒绝启动。
- 取消使用 turn/interrupt、关闭输入流和独立子进程回收。运行超时、进程退出、传输错误和模型错误均保留已有成果。应用不自动补发，发现引擎重试通知时停止。供应商内部重试和结算无法从本机完全观测。

DSH 仅有适配器边界。没有模型回退。该 CLI 协议为实验接口，升级后先运行 inspect 与 test:isolation 再进行真实回归。
