// Offline scale check. Use a fresh database, no CLI session or production records.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'
import { Store, uid, json, now } from '../backend/src/database/db'
import { indexCreative, key, searchHistory, similarHistory, duplicate } from '../backend/src/database/history'
import type { Creative } from '../shared/schema'

mkdirSync('.local/checks', { recursive: true })
const db = new Store(resolve('.'), mkdtempSync(resolve('.local/checks/history-')))
function sample(i: number): Creative {
  const agentId = 'A0' + ((i % 9) + 1)
  return {
    agentId,
    title: '手机尾号的报号节奏 · 测试' + i,
    body:
      '排版示意第' +
      i +
      '组。给即将开业的门店挑一个方便老客回拨的号码，可以先看看分组的节奏，再把它读给负责接听的人。把两个尾号分别放在样稿上，隔几步再看看。哪一段最先被记住，跟自己喜欢的数字一样吗？',
    creativeType: '视觉发现',
    sourceType: '合成测试',
    audience: ['测试'],
    marketingPurpose: ['选号参考'],
    mechanism: '对照示意尾号的停顿和分组，观察听觉与视觉偏好的差异。编号' + i,
    logic: {
      motive: '挑选长期使用的号码',
      conflict: '读起来和写出来哪种更合心意',
      turningPoint: '对照分组的视觉节奏',
      outcome: '说出喜欢的组合' + i,
    },
    brief: {
      concept: '测试',
      plan: '标位次',
      action: '试读',
      assumption: '示意',
      match: '确认喜欢的排列',
      difference: '测试',
    },
    productDependency: '无需商品',
    productRefs: [],
    sourceRefs: [],
    parentCreativeIds: [],
    selfReview: { strengths: ['测试'], weaknesses: [], risks: [] },
  }
}
try {
  let n = 0
  for (const size of [100, 1000, 10000]) {
    db.tx(() => {
      for (; n < size; n++) {
        const c = sample(n),
          id = uid('creative')
        db.exec(
          'INSERT INTO creatives(id,created,payload,title_key,body_key) VALUES(?,?,?,?,?)',
          id,
          now(),
          json(c),
          key(c.title),
          key(c.body),
        )
        indexCreative(db, id, c)
      }
    })
    const start = performance.now()
    const recent = searchHistory(db, 'A01')
    const bytes = Buffer.byteLength(json(recent))
    assert.equal(recent.length, 5)
    assert(recent.every((x) => x.agentId === 'A01' && !('body' in x) && !('title' in x)))
    assert(bytes <= 2048)
    assert.equal(searchHistory(db, 'A01', '门店').length, 5)
    assert.equal(searchHistory(db, 'A01', '不存在的目标').length, 0)
    const page = db.library({}, 2)
    assert.equal(page.total, size)
    assert.equal(page.items.length, 20)
    assert.equal(page.items[0].title, sample(size - 21).title)
    assert(page.items.every((x) => !('brief' in x)))
    assert.equal(db.library({ agentId: 'A01' }).total, Math.ceil(size / 9))
    assert.equal(db.library({}, 1, 3).items.length, 3)
    const lookup = performance.now()
    const candidate = sample(1)
    const matches = similarHistory(db, candidate.mechanism)
    assert.equal(matches.length, 3)
    assert.equal(matches[0].agentId, 'A02')
    assert.equal(matches[0].matchedOn, 'mechanism')
    assert.equal(similarHistory(db, '山涧落叶').length, 0)
    const structural = similarHistory(db, '换一份文本', [], candidate.logic)
    assert.equal(structural[0].matchedOn, 'logic')
    assert.equal(structural.length, 3)
    const matched = performance.now()
    assert(duplicate(db, { ...candidate, title: '另一条手机尾号标题' }, []))
    assert(duplicate(db, { ...candidate, title: '另一个手机尾号', body: candidate.body + '重读' }, []))
    assert(
      !duplicate(
        db,
        { ...candidate, title: '陌生来电和手机靓号', body: '拨回陌生来电之前，先确认对方身份。' },
        [],
      ),
    )
    console.log({
      size,
      bytes,
      lookupMs: Math.round(lookup - start),
      similarMs: Math.round(matched - lookup),
      duplicateMs: Math.round(performance.now() - matched),
    })
  }
} finally {
  db.close()
}
