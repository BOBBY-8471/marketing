import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
if (existsSync('.env')) process.loadEnvFile('.env')
const port = Number(process.env.PORT || 4317)
const url = 'http://127.0.0.1:' + port + '/'
async function ready() {
  try {
    const response = await fetch(url + 'api/state', { signal: AbortSignal.timeout(1800) })
    const state = await response.json()
    return !!state.company && Array.isArray(state.roles)
  } catch {
    return false
  }
}
const open = () => {
  console.log(url)
  spawn('explorer.exe', [url], { windowsHide: true, detached: true, stdio: 'ignore' }).unref()
}
if (await ready()) {
  open()
} else {
  const server = spawn(process.execPath, ['--import', 'tsx', 'backend/src/server.ts'], { stdio: 'inherit' })
  server.on('exit', (code) => {
    process.exitCode = code ?? 1
  })
  for (let i = 0; i < 60 && server.exitCode === null; i++) {
    await wait(300)
    if (await ready()) {
      open()
      break
    }
  }
}
