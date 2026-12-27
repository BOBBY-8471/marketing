# 技能约定

公共技能放在 workspace/common/skills，岗位技能放在各自的 skills 目录。每个技能有一个同名目录和 SKILL.md，按需添加 references、examples、scripts 和 assets。当前运行时只允许读取文本资料。

```markdown
---
name: creative-review
description: 提交前检查读者价值、事实和差异。
version: 1.1.0
---
在正文中写明触发条件、检查方法、修正方式与案例入口。
```

使用单行 YAML 头字段。小写名称要与目录一致。版本可用显式版本号，内容变更另记摘要与时间。出现重复名、无正文、缺描述或引用缺失会提示。岗位只加载 agent.json 中显式选择且全局启用的公共或本岗技能。

## 当前岗位与技能

公共自检 creative-review 1.1.0 合并了参考包 meihao-self-check 的试读、数字与金额复核、同题变体判断和局部修订。沿用原标识及启停状态。公共工作与交付约定合并在 workspace/common/AGENTS.md，按本项目 submit_creative 的结构填写，企业信息以本次资料版本为准。

| 岗位 | 专属技能 1.0.0 | 检查重点 |
|---|---|---|
| A01 话题 | meihao-topic | 双方各自的代价，什么条件会改变决定 |
| A02 互动 | meihao-interaction | 题面可操作，答案另存，前导零与位次正确 |
| A03 故事 | meihao-story | 假设与授权事实分开，行动推动情节 |
| A04 视觉 | meihao-visual | 分组能还原原串，不跨掩码计连续段 |
| A05 热点 | meihao-trend | 原文、最新已知进展、失效条件 |
| A06 节日 | meihao-festival | 北京时间提前 1 至 7 天，节点当天复核 |
| A07 数字文化 | meihao-culture | 区分语境、数学性质与个人记忆 |
| A08 商业 | meihao-business | 选号、接听、回拨与变更代价 |
| A09 再开发 | meihao-reuse | 使用凭据、原作版本、实质变化与冷却提醒 |

源文档来自 meihao-creative 4.0-docs-1，按岗位含义映射并适配当前工作台，无需依赖外部目录。技能模板在 workspace/agents/<岗位>/skills/<名称>/SKILL.md。任务准备时只复制本岗获准且启用的技能及公共技能到 .agents/skills。模型按需读取正文，运行事件 skill.loaded 记录实际读取的文件。登记和授权本身不表示模型使用过该技能。

每岗的 tests/acceptance.md 在运行目录之外，仅供人工验收。示例、反例和模拟公告都不能充当业务事实或实际使用记录。新增或编辑文件后，在工作台重新扫描。已准备的运行保持原有副本。
