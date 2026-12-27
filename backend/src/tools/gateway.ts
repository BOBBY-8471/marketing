import { join } from 'node:path'
import { ZodError } from 'zod'
import { creative, type CreativeLogic, type Run } from '../../../shared/schema'
import { Store, json, mask, safe, uid, now, read, save } from '../database/db'
import { sameLogic } from '../database/logic'
import {
  duplicate,
  indexCreative,
  key,
  searchHistory,
  similarHistory,
  type Sample,
} from '../database/history'
import type { Workspace } from '../workspace/prepare'
import { tools } from './catalog'
import { usedCreative } from './reuse'
import { cleanError } from '../harness/codex'
export type Emit = (type: string, message: string) => void
export { similarity } from '../database/history'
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
  const samples: Sample[] =
    r.input.sample && w.allowed.includes('search_creatives')
      ? JSON.parse(read(join(db.root, 'fixtures/history.json')))
      : []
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
      if (duplicate(db, c, samples)) throw Error('title/body 与已收录内容重复，请更换切入点')
      if (sameLogic(db, c.logic))
        throw Error('logic 动机、取舍、转折和结论均与已收录内容重复，请重新构思，不能只换道具或措辞')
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
        indexCreative(db, id, c)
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
        const keys: string[] = a.sections ?? (a.section ? [a.section] : [])
        if (keys.some((key) => !Object.hasOwn(p.docs, key)))
          throw Error('可用章节 ' + Object.keys(p.docs).join('、'))
        emit('source.read', '企业资料 v' + p.version + ' · ' + (keys.join('、') || '全部章节'))
        return {
          version: p.version,
          docs: keys.length ? Object.fromEntries(keys.map((key) => [key, p.docs[key]])) : p.docs,
        }
      }
      case 'get_used_creatives':
        return used && (used.creativeId + used.title + used.body + used.evidence).includes(a.keyword)
          ? [used]
          : []
      case 'search_creatives':
        return searchHistory(db, r.agent_id, a.keyword, a.limit, samples)
      case 'get_creative': {
        const item = db.entry(a.id) ?? samples.find((s) => s.id === a.id)
        if (!item) throw Error('未找到创意')
        return item
      }
      case 'find_similar_creatives': {
        if (a.text) return similarHistory(db, a.text, samples)
        const candidates: { text: string; logic?: CreativeLogic }[] =
          a.candidates ?? a.texts.map((text: string) => ({ text }))
        return candidates.flatMap(({ text, logic }, i) =>
          similarHistory(db, text, samples, logic).map((hit) => ({ candidate: i + 1, ...hit })),
        )
      }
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
    const bytes = Buffer.byteLength(json(data))
    const historyRows = error
      ? null
      : ['search_creatives', 'find_similar_creatives', 'get_used_creatives'].includes(k) &&
          Array.isArray(data)
        ? data.length
        : k === 'get_creative'
          ? 1
          : null
    db.exec(
      'INSERT INTO tool_calls(id,run_id,tool,created,success,duration,error,response_bytes,history_rows) VALUES(?,?,?,?,?,?,?,?,?)',
      uid('call'),
      r.id,
      k.slice(0, 90),
      now(),
      Number(!error),
      ms,
      error,
      bytes,
      historyRows,
    )
    emit(
      'tool.finished',
      name +
        (error ? ' · ' + error : ' · 成功' + (historyRows == null ? '' : '，返回 ' + historyRows + ' 条')) +
        ' · ' +
        bytes +
        ' 字节',
    )
    return { success: !error, data }
  }
}
