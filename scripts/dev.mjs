import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const server = spawn(process.execPath, ['server/index.js'], { cwd: root, stdio: 'inherit' })
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1'], {
  cwd: root,
  stdio: 'inherit',
})

function shutdown() {
  server.kill()
  vite.kill()
}

process.on('SIGINT', () => {
  shutdown()
  process.exit(0)
})
process.on('SIGTERM', () => {
  shutdown()
  process.exit(0)
})
server.on('exit', (code) => {
  if (code) {
    vite.kill()
    process.exit(code)
  }
})
vite.on('exit', (code) => {
  server.kill()
  process.exit(code ?? 0)
})
