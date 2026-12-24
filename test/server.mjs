import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'

async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  socket.close()
  await once(socket, 'close')
  return port
}

export async function startWebshow(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'webshow-test-'))
  const appPort = await freePort()
  const authorPort = await freePort()
  const origin = 'http://127.0.0.1:' + appPort
  let server, closed
  async function stop() {
    if (server?.exitCode === null) server.kill()
    await closed
  }
  async function restart() {
    await stop()
    server = spawn(process.execPath, ['server.mjs'], {
      env: { ...process.env, WEBSHOW_PORT: appPort, WEBSHOW_AUTHOR_PORT: authorPort,
        WEBSHOW_DATA_DIR: dataDir, WEBSHOW_SCAN_MS: '0' },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    closed = once(server, 'close')
    await Promise.race([once(server.stdout, 'data'), closed.then(() => {
      throw new Error('本地服务已退出')
    })])
  }
  t.after(async () => {
    await stop()
    await rm(dataDir, { recursive: true, force: true })
  })
  await restart()
  return { origin, authorPort, restart }
}
