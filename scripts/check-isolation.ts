import { Codex } from '../backend/src/harness/codex'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { save } from '../backend/src/database/db'
const folder = resolve('.local/checks')
mkdirSync(folder, { recursive: true })
const checks = await Promise.all(
  [1, 2].map(async () => {
    const cwd = mkdtempSync(join(folder, 'isolation-'))
    mkdirSync(join(cwd, '.git'))
    save(join(cwd, 'AGENTS.md'), '仅用于检测业务目录，禁止使用默认指令。')
    const status = await new Codex(cwd).checkIsolation()
    assert.equal(status.mode, 'readOnly')
    assert.equal(status.externalInstructions, 0)
    assert.equal(status.cwd, cwd)
    assert.deepEqual(status.roots, [])
    return status
  }),
)
assert.notEqual(checks[0].pid, checks[1].pid)
console.log(checks)
