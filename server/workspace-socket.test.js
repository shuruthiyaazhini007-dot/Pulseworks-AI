import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { io as createSocketClient } from 'socket.io-client'
import { createApp } from './auth-server.js'
import { initializeWorkspaceSocket } from './workspace-socket.js'

const ORIGIN = 'http://localhost:5173'
const AUTH_SECRET = 'test-secret-with-more-than-thirty-two-characters'

function onceEvent(socket, eventName) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${eventName}`)), 5000)
    socket.once(eventName, (value) => {
      clearTimeout(timeout)
      resolve(value)
    })
  })
}

async function registerUser(url, name, email) {
  const response = await fetch(`${url}/api/auth/register`, {
    method: 'POST',
    headers: {
      Origin: ORIGIN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name, email, password: 'a-secure-password' }),
  })
  assert.equal(response.status, 201)
  const cookie = response.headers.get('set-cookie')?.match(/pulseworks_session=([^;]+)/)?.[1]
  assert.ok(cookie)
  return cookie
}

function createClient(url, cookie) {
  return createSocketClient(url, {
    path: '/api/socket.io',
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: {
      Origin: ORIGIN,
      ...(cookie ? { Cookie: `pulseworks_session=${cookie}` } : {}),
    },
  })
}

test('workspace sockets authenticate users and broadcast chat between two email accounts', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'pulseworks-live-test-'))
  const app = await createApp({
    databasePath: join(directory, 'users.sqlite'),
    authSecret: AUTH_SECRET,
    appOrigin: ORIGIN,
    seedDemoTasks: false,
  })
  const server = createServer(app)
  const io = initializeWorkspaceSocket(server, app, ORIGIN)
  const clients = []

  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const url = `http://127.0.0.1:${address.port}`

    const anonymous = createClient(url)
    clients.push(anonymous)
    const anonymousError = onceEvent(anonymous, 'connect_error')
    anonymous.connect()
    assert.match((await anonymousError).message, /Authentication required/)
    anonymous.disconnect()

    const firstCookie = await registerUser(url, 'Taylor Member', 'taylor@example.com')
    const secondCookie = await registerUser(url, 'Jordan Member', 'jordan@example.com')
    const firstClient = createClient(url, firstCookie)
    const secondClient = createClient(url, secondCookie)
    clients.push(firstClient, secondClient)

    const firstConnected = onceEvent(firstClient, 'connect')
    const secondConnected = onceEvent(secondClient, 'connect')
    firstClient.connect()
    secondClient.connect()
    await Promise.all([firstConnected, secondConnected])

    const receivedMessage = onceEvent(secondClient, 'chat:message')
    firstClient.emit('chat:send', { message: '  Hello workspace  ' }, (result) => {
      assert.deepEqual(result, { ok: true })
    })
    const chatMessage = await receivedMessage
    assert.equal(chatMessage.userName, 'Taylor Member')
    assert.equal(chatMessage.message, 'Hello workspace')

    const receivedReply = onceEvent(firstClient, 'chat:message')
    secondClient.emit('chat:send', { message: 'Hello back' }, (result) => {
      assert.deepEqual(result, { ok: true })
    })
    const reply = await receivedReply
    assert.equal(reply.userName, 'Jordan Member')
    assert.equal(reply.message, 'Hello back')
  } finally {
    clients.forEach((client) => client.disconnect())
    await new Promise((resolve) => io.close(resolve))
    await app.locals.database.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
