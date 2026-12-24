import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'

export async function startWebshow(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'webshow-test-'))
  // Keep the assigned ports bound until shutdown, then reuse them on restart.
  let appPort = 0, authorPort = 0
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
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    })
    closed = once(server, 'close')
    const [ports] = await Promise.race([once(server, 'message'), closed.then(() => {
      throw new Error('本地服务已退出')
    })])
    appPort = ports.appPort
    authorPort = ports.authorPort
  }
  t.after(async () => {
    await stop()
    await rm(dataDir, { recursive: true, force: true })
  })
  await restart()
  return { origin: 'http://127.0.0.1:' + appPort, authorPort, restart }
}
