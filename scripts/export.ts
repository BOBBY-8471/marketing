import { Store, save } from '../backend/src/database/db'
import { join } from 'node:path'
const db = new Store()
try {
  const r = db.runs(process.argv[2])[0]
  if (!r) throw Error('没有可导出的运行')
  const lines = [
    '# 美号网｜' + r.config.name + '创意稿',
    '',
    '以下是已入库的候选内容，发布前请人工复核。',
    '',
  ]
  for (const [i, c] of db.entries(r.id).reverse().entries()) {
    lines.push(
      '## ' + (i + 1) + '　' + c.title,
      '',
      c.body,
      '',
      '### 策划说明',
      '',
      '- 面向' + c.audience.join('、') + '，营销目的为' + c.marketingPurpose.join('、') + '。',
      '- ' + c.brief.concept,
      '- ' + c.brief.plan,
      '- ' + c.brief.action,
      ...(c.brief.match ? ['- ' + (c.logic ? '选号需求与跟进　' : '商品匹配　') + c.brief.match] : []),
      '- ' + c.brief.assumption,
      '- ' + c.brief.difference,
      '',
      '### 自检',
      '',
      ...c.selfReview.strengths.map((x) => '- 亮点　' + x),
      ...c.selfReview.weaknesses.map((x) => '- 局限　' + x),
      ...c.selfReview.risks.map((x) => '- 风险　' + x),
      '',
      '---',
      '',
    )
  }
  lines.push(
    '## 运行摘要',
    '',
    r.created + '（UTC） · ' + r.id,
    '',
    r.version + ' · ' + r.model + ' · 企业资料 v' + r.profile,
    '',
    '已保存 ' +
      r.amount +
      ' 条。模型输入 ' +
      (r.usage.inputTokens ?? '未知') +
      ' tokens，输出 ' +
      (r.usage.outputTokens ?? '未知') +
      ' tokens，费用未知。',
  )
  const path = join(db.home, 'exports', r.id + '.md')
  save(path, lines.join('\n') + '\n')
  console.log(path)
} finally {
  db.close()
}
