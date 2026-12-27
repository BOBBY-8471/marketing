import { join } from 'node:path'
import { backup } from 'node:sqlite'
import { Store } from '../backend/src/database/db'
const db = new Store()
const path = join(db.home, 'exports', 'creative-' + Date.now() + '.sqlite')
try {
  await backup(db.db, path)
  console.log(path)
} finally {
  db.close()
}
