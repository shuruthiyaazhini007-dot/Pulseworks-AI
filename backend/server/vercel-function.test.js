import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const APP_ORIGIN = 'http://localhost:5173'
const originalEnvironment = {
  APP_ORIGIN: process.env.APP_ORIGIN,
  AUTH_SECRET: process.env.AUTH_SECRET,
  DATABASE_PATH: process.env.DATABASE_PATH,
  NODE_ENV: process.env.NODE_ENV,
}
let app
let server
let directory

before(async () => {
  directory = mkdtempSync(join(tmpdir(), 'pulseworks-vercel-test-'))
  process.env.APP_ORIGIN = APP_ORIGIN
  process.env.AUTH_SECRET = 'vercel-function-test-secret-with-at-least-32-characters'
  process.env.DATABASE_PATH = join(directory, 'vercel.sqlite')
  process.env.NODE_ENV = 'test'

  const module = await import('../../api/[...path].js')
  app = module.app
  server = module.default
  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', (error) => (error ? reject(error) : resolve()))
  })
})

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  }
  await app?.locals.database.close()
  if (directory) rmSync(directory, { recursive: true, force: true })

  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

test('Vercel function server routes API requests to Express', async () => {
  const address = server.address()
  const response = await fetch(`http://127.0.0.1:${address.port}/api/health`, {
    headers: { Origin: APP_ORIGIN },
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    success: true,
    message: 'Pulseworks API is running.',
  })
})
