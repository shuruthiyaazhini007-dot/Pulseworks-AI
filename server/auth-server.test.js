import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from './auth-server.js'

const ORIGIN = 'http://localhost:5173'
const runningServers = []

async function startTestServer(options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'pulseworks-auth-test-'))
  const app = await createApp({
    databasePath: join(directory, 'users.sqlite'),
    authSecret: 'test-secret-with-more-than-thirty-two-characters',
    appOrigin: ORIGIN,
    seedDemoTasks: false,
    ...options,
  })
  const server = createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  const instance = {
    app,
    directory,
    server,
    url: `http://127.0.0.1:${address.port}`,
  }
  runningServers.push(instance)
  return instance
}

function request(instance, path, options = {}) {
  const headers = { Origin: ORIGIN, ...options.headers }
  if (typeof options.body === 'string') headers['Content-Type'] = 'application/json'
  return fetch(`${instance.url}${path}`, {
    ...options,
    headers,
  })
}

function sessionCookie(response) {
  const cookie = response.headers.get('set-cookie')
  assert.ok(cookie?.includes('HttpOnly'))
  assert.ok(cookie?.includes('SameSite=Strict'))
  return cookie.match(/pulseworks_session=([^;]+)/)?.[1]
}

afterEach(async () => {
  while (runningServers.length) {
    const instance = runningServers.pop()
    await new Promise((resolve, reject) => {
      instance.server.close((error) => (error ? reject(error) : resolve()))
    })
    await instance.app.locals.database.close()
    rmSync(instance.directory, { recursive: true, force: true })
  }
})

test('registration creates a member and members cannot access admin data', async () => {
  const instance = await startTestServer()
  const registration = await request(instance, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Taylor Member',
      email: 'taylor@example.com',
      password: 'a-secure-password',
    }),
  })
  assert.equal(registration.status, 201)
  const { user } = await registration.json()
  assert.equal(user.role, 'member')
  const cookie = sessionCookie(registration)

  const currentUser = await request(instance, '/api/auth/me', {
    headers: { Cookie: `pulseworks_session=${cookie}` },
  })
  assert.equal(currentUser.status, 200)
  assert.equal((await currentUser.json()).user.role, 'member')

  const anonymousAdminResponse = await request(instance, '/api/admin/users')
  assert.equal(anonymousAdminResponse.status, 401)

  const adminResponse = await request(instance, '/api/admin/users', {
    headers: { Cookie: `pulseworks_session=${cookie}` },
  })
  assert.equal(adminResponse.status, 403)

  const rejectedOrigin = await fetch(`${instance.url}/api/auth/me`, {
    headers: { Origin: 'https://untrusted.example' },
  })
  assert.equal(rejectedOrigin.status, 403)

  const alternateVitePort = await request(instance, '/api/health', {
    headers: { Origin: 'http://localhost:5174' },
  })
  assert.equal(alternateVitePort.status, 200)
  assert.equal(alternateVitePort.headers.get('access-control-allow-origin'), 'http://localhost:5174')

  const taskCorsPreflight = await request(instance, '/api/tasks', {
    method: 'OPTIONS',
    headers: {
      Origin: ORIGIN,
      'Access-Control-Request-Method': 'DELETE',
    },
  })
  assert.equal(taskCorsPreflight.status, 204)
  assert.match(taskCorsPreflight.headers.get('access-control-allow-methods'), /PUT/)
  assert.match(taskCorsPreflight.headers.get('access-control-allow-methods'), /DELETE/)

  const duplicate = await request(instance, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Taylor Member',
      email: 'TAYLOR@example.com',
      password: 'a-secure-password',
    }),
  })
  assert.equal(duplicate.status, 409)

  const logout = await request(instance, '/api/auth/logout', { method: 'POST' })
  assert.equal(logout.status, 204)
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/)
})

test('bootstrap administrator can sign in and access admin data', async () => {
  const instance = await startTestServer({
    bootstrapAdmin: { email: 'admin@example.com', password: 'an-admin-password-123' },
  })
  const login = await request(instance, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@example.com', password: 'an-admin-password-123' }),
  })
  assert.equal(login.status, 200)
  const cookie = sessionCookie(login)

  const adminResponse = await request(instance, '/api/admin/users', {
    headers: { Cookie: `pulseworks_session=${cookie}` },
  })
  assert.equal(adminResponse.status, 200)
  const { users } = await adminResponse.json()
  assert.equal(users.length, 1)
  assert.equal(users[0].role, 'admin')

  const badLogin = await request(instance, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@example.com', password: 'wrong-password' }),
  })
  assert.equal(badLogin.status, 401)
})

test('secure cross-origin deployments can issue secure SameSite=None session cookies', async () => {
  const appOrigin = 'https://app.example.com'
  const instance = await startTestServer({ secureCookies: true, appOrigin })
  const registration = await request(instance, '/api/auth/register', {
    method: 'POST',
    headers: { Origin: appOrigin },
    body: JSON.stringify({
      name: 'Secure Cookie',
      email: 'secure-cookie@example.com',
      password: 'a-secure-password',
    }),
  })

  assert.equal(registration.status, 201)
  assert.match(registration.headers.get('set-cookie'), /SameSite=None/)
  assert.match(registration.headers.get('set-cookie'), /;\s*Secure(?:;|$)/)
})

test('authenticated members can create, update, filter, and delete persisted tasks', async () => {
  const instance = await startTestServer()
  const healthResponse = await request(instance, '/api/health')
  assert.equal(healthResponse.status, 200)

  const registration = await request(instance, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Task Member',
      email: 'task-member@example.com',
      password: 'a-secure-password',
    }),
  })
  const cookie = sessionCookie(registration)
  const headers = { Cookie: `pulseworks_session=${cookie}` }
  const taskData = {
    title: 'Review database migration',
    description: 'Check the migration and verify the resulting task schema.',
    priority: 'high',
    status: 'todo',
    assignee: 'Taylor Member',
    dueDate: '2027-01-15',
    tags: 'backend, release',
    progress: 10,
  }

  const createdResponse = await request(instance, '/api/tasks', {
    method: 'POST',
    headers,
    body: JSON.stringify(taskData),
  })
  assert.equal(createdResponse.status, 201)
  const { task: created } = await createdResponse.json()
  assert.deepEqual(created.tags, ['backend', 'release'])
  assert.equal(created.progress, 10)

  const getResponse = await request(instance, `/api/tasks/${created.id}`, { headers })
  assert.equal(getResponse.status, 200)
  assert.equal((await getResponse.json()).task.id, created.id)

  const updatedResponse = await request(instance, `/api/tasks/${created.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ status: 'done', progress: 100 }),
  })
  assert.equal(updatedResponse.status, 200)
  assert.equal((await updatedResponse.json()).task.status, 'done')

  const listResponse = await request(instance, '/api/tasks', { headers })
  assert.equal(listResponse.status, 200)
  assert.equal((await listResponse.json()).tasks.length, 1)

  const deletedResponse = await request(instance, `/api/tasks/${created.id}`, {
    method: 'DELETE',
    headers,
  })
  assert.equal(deletedResponse.status, 204)
  assert.deepEqual((await (await request(instance, '/api/tasks', { headers })).json()).tasks, [])
})

test('task attachments are validated and only available to authenticated users', async () => {
  const instance = await startTestServer()
  const registration = await request(instance, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Attachment Member',
      email: 'attachments@example.com',
      password: 'a-secure-password',
    }),
  })
  const cookie = sessionCookie(registration)
  const headers = { Cookie: `pulseworks_session=${cookie}` }
  const createdResponse = await request(instance, '/api/tasks', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Attach deployment image',
      description: 'Store a screenshot with this deployment task.',
      priority: 'medium',
      status: 'todo',
      assignee: 'Attachment Member',
      dueDate: '2027-01-15',
    }),
  })
  const { task } = await createdResponse.json()

  const invalidImage = new FormData()
  invalidImage.append('attachments', new Blob(['not an image'], { type: 'image/png' }), 'fake.png')
  const rejectedUpload = await request(instance, `/api/tasks/${task.id}/attachments`, {
    method: 'POST',
    headers,
    body: invalidImage,
  })
  assert.equal(rejectedUpload.status, 400)

  const validImage = new FormData()
  validImage.append(
    'attachments',
    new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' }),
    'screenshot.png',
  )
  const uploadResponse = await request(instance, `/api/tasks/${task.id}/attachments`, {
    method: 'POST',
    headers,
    body: validImage,
  })
  assert.equal(uploadResponse.status, 201)
  const { attachments } = await uploadResponse.json()
  assert.equal(attachments.length, 1)

  const anonymousDownload = await request(instance, attachments[0].url)
  assert.equal(anonymousDownload.status, 401)
  const download = await request(instance, attachments[0].url, { headers })
  assert.equal(download.status, 200)
  assert.equal(download.headers.get('content-type'), 'image/png')

  const deletedTask = await request(instance, `/api/tasks/${task.id}`, {
    method: 'DELETE',
    headers,
  })
  assert.equal(deletedTask.status, 204)
  const deletedAttachment = await request(instance, attachments[0].url, { headers })
  assert.equal(deletedAttachment.status, 404)
})

test('AI task summaries proxy server-side and enforce an authenticated per-user limit', async () => {
  let upstreamCalls = 0
  const instance = await startTestServer({
    openAiApiKey: 'server-only-test-key',
    aiFetch: async (url, options) => {
      upstreamCalls += 1
      assert.equal(url, 'https://api.openai.com/v1/chat/completions')
      assert.equal(options.headers.Authorization, 'Bearer server-only-test-key')
      assert.equal(JSON.parse(options.body).messages[1].content.includes('Review database migration'), true)
      return new Response(JSON.stringify({
        choices: [{ message: { content: 'Review the migration and verify the resulting schema.' } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    },
  })
  const registration = await request(instance, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Summary Member',
      email: 'summary@example.com',
      password: 'a-secure-password',
    }),
  })
  const cookie = sessionCookie(registration)
  const headers = { Cookie: `pulseworks_session=${cookie}` }
  const createdResponse = await request(instance, '/api/tasks', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Review database migration',
      description: 'Check the migration and verify the resulting task schema.',
      priority: 'high',
      status: 'todo',
      assignee: 'Summary Member',
      dueDate: '2027-01-15',
    }),
  })
  const { task } = await createdResponse.json()

  const anonymous = await request(instance, `/api/tasks/${task.id}/summarize`, { method: 'POST' })
  assert.equal(anonymous.status, 401)

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await request(instance, `/api/tasks/${task.id}/summarize`, {
      method: 'POST',
      headers,
    })
    assert.equal(response.status, 200)
    assert.equal((await response.json()).summary, 'Review the migration and verify the resulting schema.')
  }
  const rateLimited = await request(instance, `/api/tasks/${task.id}/summarize`, {
    method: 'POST',
    headers,
  })
  assert.equal(rateLimited.status, 429)
  assert.ok(Number(rateLimited.headers.get('retry-after')) > 0)
  assert.equal(upstreamCalls, 5)
})

test('AI task summaries report missing server configuration', async () => {
  const instance = await startTestServer({ openAiApiKey: '' })
  const registration = await request(instance, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Summary Member',
      email: 'summary-config@example.com',
      password: 'a-secure-password',
    }),
  })
  const cookie = sessionCookie(registration)
  const headers = { Cookie: `pulseworks_session=${cookie}` }
  const createdResponse = await request(instance, '/api/tasks', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: 'Review database migration',
      description: 'Check the migration and verify the resulting task schema.',
      priority: 'high',
      status: 'todo',
      assignee: 'Summary Member',
      dueDate: '2027-01-15',
    }),
  })
  const { task } = await createdResponse.json()

  const response = await request(instance, `/api/tasks/${task.id}/summarize`, {
    method: 'POST',
    headers,
  })
  assert.equal(response.status, 503)
  assert.equal((await response.json()).error, 'AI summarization is not configured on this server.')
})
