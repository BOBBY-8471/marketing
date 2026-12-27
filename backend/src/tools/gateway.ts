import { join } from 'node:path'
import { ZodError } from 'zod'
import { creative, type Run } from '../../../shared/schema'
import { Store, json, mask, safe, uid, now, read, save } from '../database/db'
import type { Workspace } from '../workspace/prepare'
import { tools } from './catalog'
import { usedCreative } from './reuse'
import { cleanError } from '../harness/codex'
export type Emit = (type: string, message: string) => void
const key = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')
function pairs(s: string) {
  const v = key(s)
  return new Set([...v].slice(1).map((c, i) => v[i] + c))
}
export function similarity(a: string, b: string) {
  const x = pairs(a),
    y = pairs(b)
  return (2 * [...x].filter((v) => y.has(v)).length) / Math.max(1, x.size + y.size)
}
function issue(e: unknown) {
  return e instanceof ZodError
    ? e.issues
        .map((i) => i.path.join('.') + ' · ' + i.message)
        .join('；')
        .slice(0, 1200)
    : cleanError(e)
}
export function syncOutputs(db: Store, r: Run) {
  const data = db.entries(r.id).reverse()
  save(join(r.workdir, 'outputs/result.json'), JSON.stringify(data, null, 2))
}
export function gateway(db: Store, r: Run, w: Workspace, emit: Emit) {
  const used = usedCreative(db, r.config, r.input)
  const history = () => [
    ...db.entries(),
    ...(r.input.sample ? JSON.parse(read(join(db.root, 'fixtures/history.json'))) : []),
  ]
  function submit(raw: unknown) {
    const draft = uid('draft'),
      payload = json(JSON.parse(json(raw) ?? 'null', (_k, v) => (typeof v === 'string' ? mask(v) : v)))
    db.exec('INSERT INTO creative_drafts VALUES(?,?,?,?,?)', draft, r.id, now(), payload, '等待校验')
    emit('draft.saved', '已保存脱敏草稿')
    let id = ''
    try {
      const c = creative.parse(raw)
      safe(json(c))
      if (c.agentId !== r.agent_id) throw Error('agentId 应为 ' + r.agent_id)
      if (!/手机(?:靓?号|号码)|手机号|靓号/.test(c.title)) throw Error('title 请明确写出手机号或靓号')
      if (!/[\u4e00-\u9fff]/.test(c.body)) throw Error('body 请使用简体中文')
      if (
        c.parentCreativeIds.length &&
        !c.parentCreativeIds.every(
          (x) => w.allowed.includes('get_creative') && db.get('SELECT id FROM creatives WHERE id=?', x),
        )
      )
        throw Error('parentCreativeIds 引用了未授权或不存在的创意')
      if (
        r.agent_id === 'A09' &&
        (!used || c.parentCreativeIds.length !== 1 || c.parentCreativeIds[0] !== used.creativeId)
      )
        throw Error('parentCreativeIds 必须且只能引用本次登记使用凭据的原作')
      if (c.sourceRefs.length && r.input.web === 'disabled') throw Error('sourceRefs 本次未授权外部研究')
      if (c.sourceRefs.some((x) => !/^https?:\/\//.test(x))) throw Error('sourceRefs 仅接受网页来源')
      const text = c.title + ' ' + c.body
      if (
        /(?:现货|在售|有售|库存仅剩|成交价|真实成交|刚刚售出|售价|限时抢购|已经卖出|保证升值|稳赚|保赚|必定发财|包赚)/.test(
          text,
        )
      )
        throw Error('body 无法核实商品、交易或收益表述，请删除')
      if (
        /(?:\d|[一二三四五六七八九十百千万])(?:万|千|百)?元|[¥￥]\s*\d/.test(text) &&
        (!/假如|假设|如果|预算|比如|示意/.test(text) || !c.brief.assumption.trim())
      )
        throw Error('brief.assumption 和正文应说明金额是假设预算')
      const prev = history().find(
        (p) =>
          key(p.title) === key(c.title) || key(p.body) === key(c.body) || similarity(p.body, c.body) >= 0.86,
      )
      if (prev) throw Error('title/body 与「' + prev.title + '」重复，请更换切入点')
      if (db.run(r.id).amount >= r.input.count) throw Error('已达本轮条数，结束即可')
      id = uid('creative')
      db.tx(() => {
        db.exec(
          'INSERT INTO creatives VALUES(?,?,?,?,?,?,?)',
          id,
          r.id,
          draft,
          now(),
          json(c),
          key(c.title),
          key(c.body),
        )
        db.exec('INSERT INTO creative_versions VALUES(?,?,?,?)', id, 1, json(c), now())
        db.exec("UPDATE creative_drafts SET error='' WHERE id=?", draft)
      })
    } catch (e) {
      const reason = issue(e)
      db.exec('UPDATE creative_drafts SET error=? WHERE id=?', reason, draft)
      emit('validation.failed', reason)
      throw Error(reason)
    }
    emit('creative.saved', '创意已入库 · ' + JSON.parse(payload).title)
    try {
      syncOutputs(db, r)
    } catch {
      emit('export.failed', '结果副本写入失败，数据库记录已保留')
    }
    return { id, accepted: true }
  }
  function execute(k: string, args: unknown) {
    if (!w.allowed.includes(k) || !tools[k]?.available) throw Error('工具未授权或未接入')
    if (k === 'submit_creative') return submit(args)
    const a = tools[k].input.parse(args) as any
    switch (k) {
      case 'read_workspace': {
        if (!Object.hasOwn(w.library, a.path)) throw Error('请使用本轮资料清单中的精确路径')
        emit(a.path.startsWith('.agents/skills/') ? 'skill.loaded' : 'source.read', '读取 ' + a.path)
        return { content: w.library[a.path] }
      }
      case 'get_company_profile': {
        const p = db.profile(r.profile)
        if (a.section && !Object.hasOwn(p.docs, a.section))
          throw Error('可用章节 ' + Object.keys(p.docs).join('、'))
        emit('source.read', '企业资料 v' + p.version + ' · ' + (a.section || '全部章节'))
        return { version: p.version, docs: a.section ? { [a.section]: p.docs[a.section] } : p.docs }
      }
      case 'get_used_creatives':
        return used && (used.creativeId + used.title + used.body + used.evidence).includes(a.keyword)
          ? [used]
          : []
      case 'search_creatives':
        return history()
          .filter((c) => (c.title + c.body + c.mechanism).includes(a.keyword))
          .slice(0, a.limit || 8)
          .map(({ id, title, body, mechanism, sourceType }) => ({
            id,
            title,
            body: body.slice(0, 400),
            mechanism,
            sourceType,
          }))
      case 'get_creative': {
        const item = history().find((x) => x.id === a.id)
        if (!item) throw Error('未找到创意')
        return item
      }
      case 'find_similar_creatives':
        return history()
          .map((x) => ({ id: x.id, title: x.title, score: similarity(a.text, x.title + x.body) }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 5)
      default:
        throw Error('工具未接入')
    }
  }
  return (k: string, args: unknown) => {
    const started = Date.now(),
      name = Object.hasOwn(tools, k) ? tools[k].name : '未授权工具'
    let error = '',
      data: unknown
    emit('tool.started', '调用' + name)
    try {
      if (db.run(r.id).status !== 'Running') throw Error('运行已停止')
      if (!Object.hasOwn(tools, k) || !w.allowed.includes(k)) throw Error('无权执行')
      data = tools[k].output.parse(execute(k, args))
      if (Date.now() - started > tools[k].timeout && k !== 'submit_creative') throw Error('工具执行超时')
    } catch (e) {
      error = issue(e)
      data = { error }
    }
    const ms = Date.now() - started
    db.exec(
      'INSERT INTO tool_calls VALUES(?,?,?,?,?,?,?)',
      uid('call'),
      r.id,
      k.slice(0, 90),
      now(),
      Number(!error),
      ms,
      error,
    )
    emit(
      'tool.finished',
      name +
        (error ? ' · ' + error : ' · 成功' + (Array.isArray(data) ? '，返回 ' + data.length + ' 条' : '')),
    )
    return { success: !error, data }
  }
}
