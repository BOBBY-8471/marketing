// Explicit one-way import for an untouched V4.1 installation. Edited profiles stay manual.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { files, hash, read, safe } from '../backend/src/database/db'
import type { Snapshot } from '../shared/schema'

const previous: Record<string, string> = {
  'brand-boundaries.md': 'a438c5215811',
  'business-model.md': '723233ef5d81',
  'company-profile.md': '882986b9beca',
  'customer-profile.md': 'fe0d3e5246a7',
  'marketing-principles.md': 'd96b9afeb1e9',
  'product-knowledge.md': '7b58eecb070b',
}
const dir = 'workspace/common/company'
const docs = Object.fromEntries(files(dir, /\.md$/).map((name) => [name, read(join(dir, name))]))
const normalize = (value: string) => value.replaceAll('\r\n', '\n').trim()
const keys = Object.keys(previous)
assert.deepEqual(Object.keys(docs).sort(), keys.sort(), '请先核对企业资料目录')
for (const body of Object.values(docs)) safe(body)
const base = 'http://127.0.0.1:4317/api/'
async function request(path: string, data?: object) {
  const res = await fetch(base + path, {
    method: data ? 'PUT' : 'GET',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'x-meihao': 'workspace' },
    body: data ? JSON.stringify(data) : undefined,
  })
  if (!res.ok) throw Error('工作台没有接受操作，请检查服务和资料版本。HTTP ' + res.status)
  return res.json()
}
const { company }: Snapshot = await request('state')
const before = company.docs
assert.deepEqual(Object.keys(before).sort(), keys, '企业章节已变化，请从工作空间手动合并')
if (keys.every((k) => normalize(docs[k]) === normalize(before[k]))) {
  console.log('工作台已采用这六份资料，版本 v' + company.version + '，未重复导入。')
} else {
  if (company.version !== 1 || !keys.every((k) => hash(normalize(before[k])) === previous[k]))
    throw Error('本机资料有过修订，已保留现有版本。请在工作空间逐章合并。')
  const result = await request('company', { base: company.version, docs })
  assert.equal(result.version, 2)
  assert.deepEqual((await request('company/1')).docs, before)
  assert.deepEqual((await request('company/2')).docs, docs)
  console.log('已从未经修改的原始版本导入企业资料 v2，并回读核对 v1 和 v2。')
}
