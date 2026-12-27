import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import express from 'express'
import { createServer } from 'node:http'
import { Store } from './database/db'
import { Manager } from './runtime/manager'
import { api } from './api/app'
if (existsSync('.env')) process.loadEnvFile('.env')
const dev = process.argv.includes('--dev')
const port = Number(process.env.PORT || 4317)
if (!dev && !existsSync('dist/index.html')) throw Error('请先运行 npm run build')
const server = createServer()
server.once('error', (err) => {
  console.error(err.message)
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', async () => {
  const db = new Store(),
    m = new Manager(db)
  const app = api(m)
  if (dev) {
    const vite = await import('vite')
    const v = await vite.createServer({
      configFile: resolve('frontend/vite.config.ts'),
      server: { middlewareMode: true, hmr: { server } },
      appType: 'spa',
    })
    app.use(v.middlewares)
  } else {
    app.use(express.static('dist'))
    app.get('/{*path}', (_, res) => res.sendFile(resolve('dist/index.html')))
  }
  server.on('request', app)
  console.log('美号网创意部 http://127.0.0.1:' + port)
  await m.inspect()
  console.log(m.engine.available ? 'Codex CLI 已就绪' : m.engine.issue)
  for (const sig of ['SIGINT', 'SIGTERM'] as const)
    process.once(sig, () => {
      m.shutdown()
      server.close()
      setTimeout(() => {
        db.close()
        process.exit(0)
      }, 800)
    })
})
