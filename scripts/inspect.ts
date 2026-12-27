import { Store } from '../backend/src/database/db'
import { Codex } from '../backend/src/harness/codex'
import { join } from 'node:path'
const db = new Store()
try {
  console.log(await new Codex(join(db.home, 'probe')).inspect())
} finally {
  db.close()
}
