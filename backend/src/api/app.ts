import express from 'express'
import { z, ZodError } from 'zod'
import { join } from 'node:path'
import { Manager } from '../runtime/manager'
import { cleanError } from '../harness/codex'
import { mask } from '../database/db'
import { active, type EventLine } from '../../../shared/schema'
import { backup } from 'node:sqlite'
export function api(m: Manager) {
  const { db } = m
  const app = express()
  app.disable('x-powered-by')
  app.use('/api', (req, res, next) => {
    const host = req.headers.host || ''
    if (
      !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
      (req.headers.origin && req.headers.origin !== 'http://' + host) ||
      req.headers['sec-fetch-site'] === 'cross-site' ||
      (req.method !== 'GET' && req.headers['x-meihao'] !== 'workspace')
    ) {
      res.status(403).json({ error: '仅允许本机工作台访问' })
      return
    }
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    })
    next()
  })
  app.use(express.json({ limit: '512kb' }))
  app.get('/api/state', (_, res) => res.json(m.snapshot()))
  const filter = z.strictObject({
    agentId: z
      .string()
      .regex(/^A\d{2,4}$/)
      .optional(),
    q: z.string().max(3000).optional(),
  })
  const pageQuery = filter.extend({ page: z.coerce.number().int().min(1).max(1_000_000).default(1) })
  app.get('/api/creatives', (req, res) => {
    const { page, ...params } = pageQuery.parse(req.query)
    res.json(db.library(params, page))
  })
  app.get('/api/creatives/export', (req, res) => {
    res.attachment('meihao-creatives.json').json(db.exportLibrary(filter.parse(req.query)))
  })
  app.get('/api/creatives/originals', (_, res) => res.json(db.originals()))
  app.get('/api/creatives/:id', (req, res) => {
    const item = db.entry(req.params.id)
    if (!item) throw Error('未找到创意')
    res.json(item)
  })
  app.post('/api/inspect', async (_, res) => {
    res.json(await m.inspect())
  })
  app.post('/api/reload', (_, res) => {
    m.registry.scan()
    res.json(m.snapshot())
  })
  app.put('/api/agents/:id', (req, res) => {
    m.registry.edit(req.params.id, req.body)
    res.json(m.snapshot())
  })
  app.put('/api/skills/:id', (req, res) => {
    m.registry.toggle(req.params.id, z.boolean().parse(req.body.enabled))
    res.json(m.snapshot())
  })
  app.put('/api/company', (req, res) => {
    const { docs, base } = z
      .strictObject({ docs: z.record(z.string(), z.string()), base: z.number().int() })
      .parse(req.body)
    res.json(db.profileSave(docs, base))
  })
  app.get('/api/company/:version', (req, res) =>
    res.json(db.profile(z.coerce.number().int().positive().parse(req.params.version))),
  )
  app.put('/api/settings', (req, res) => {
    const n = z.number().int().min(1).max(8).parse(req.body.concurrency)
    db.exec("UPDATE settings SET value=? WHERE key='concurrency'", String(n))
    m.pump()
    res.json({ concurrency: n })
  })
  app.post('/api/runs', (req, res) => res.status(201).json(m.create(req.body)))
  app.get('/api/runs/:id', (req, res) => res.json(m.detail(req.params.id)))
  app.post('/api/runs/:id/cancel', (req, res) => {
    m.cancel(req.params.id)
    res.json(db.run(req.params.id))
  })
  app.post('/api/runs/:id/retry', (req, res) => res.status(201).json(m.repeat(req.params.id, false)))
  app.post('/api/runs/:id/resume', (req, res) => res.status(201).json(m.repeat(req.params.id, true)))
  app.get('/api/runs/:id/export', (req, res) => {
    const d = m.detail(req.params.id)
    res.attachment(d.run.id + '.json').json(d)
  })
  app.get('/api/runs/:id/events', (req, res) => {
    const { id } = req.params
    db.run(id)
    const seq = Number(req.headers['last-event-id'] || req.query.after || 0)
    res.set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    res.flushHeaders()
    const send = (event: EventLine) => {
      res.write('id: ' + event.seq + '\ndata: ' + JSON.stringify(event) + '\n\n')
    }
    const timer = setInterval(() => res.write(': keepalive\n\n'), 15000)
    const done = () => {
      clearInterval(timer)
      m.bus.off(id, onEvent)
    }
    const end = () => {
      done()
      res.end('event: end\ndata: {}\n\n')
    }
    const onEvent = (line: EventLine) => {
      send(line)
      if (!active.includes(db.run(id).status)) end()
    }
    res.on('close', done)
    for (const row of db.all(
      'SELECT * FROM task_events WHERE run_id=? AND seq>? ORDER BY seq',
      id,
      Number.isFinite(seq) ? seq : 0,
    ))
      send(row)
    if (active.includes(db.run(id).status)) m.bus.on(id, onEvent)
    else end()
  })
  app.post('/api/backup', async (_, res) => {
    const target = join(db.home, 'exports', 'creative-' + Date.now() + '.sqlite')
    await backup(db.db, target)
    res.json({ target })
  })
  app.use('/api', (_, res) => {
    res.status(404).json({ error: '接口不存在' })
  })
  const error: express.ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) {
      next(err)
      return
    }
    res.status(400).json({
      error:
        err instanceof ZodError
          ? mask(err.issues.map((i) => i.path.join('.') + ' ' + i.message).join('，'))
          : cleanError(err),
    })
  }
  app.use(error)
  return app
}
