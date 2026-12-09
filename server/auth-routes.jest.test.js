import { afterAll, beforeAll, describe, expect, test } from '@jest/globals'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { createApp } from './auth-server.js'

describe('Auth and task CRUD routes', () => {
  let directory
  let app
  let cookie

  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), 'pulseworks-jest-'))
    app = await createApp({
      databasePath: join(directory, 'jest.sqlite'),
      authSecret: 'jest-secret-with-more-than-thirty-two-characters',
      appOrigin: 'http://localhost:5173',
      seedDemoTasks: false,
    })
  })

  afterAll(async () => {
    await app.locals.database.close()
    rmSync(directory, { recursive: true, force: true })
  })

  test('register, authenticate, and authorize a member', async () => {
    const registration = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Jest Member', email: 'jest@example.com', password: 'secure-password' })

    expect(registration.status).toBe(201)
    expect(registration.body.user.role).toBe('member')
    cookie = registration.headers['set-cookie'][0].match(/pulseworks_session=([^;]+)/)[1]

    const me = await request(app)
      .get('/api/auth/me')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', `pulseworks_session=${cookie}`)

    expect(me.status).toBe(200)
    expect(me.body.user.email).toBe('jest@example.com')

    const admin = await request(app)
      .get('/api/admin/users')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', `pulseworks_session=${cookie}`)

    expect(admin.status).toBe(403)
  })

  test('create, read, update, and delete a task', async () => {
    const taskData = {
      title: 'Run automated route tests',
      description: 'Verify authentication and task CRUD behavior end to end.',
      priority: 'high',
      status: 'todo',
      assignee: 'Jest Member',
      dueDate: '2027-02-01',
      tags: ['testing', 'api'],
      progress: 25,
    }
    const headers = {
      Origin: 'http://localhost:5173',
      Cookie: `pulseworks_session=${cookie}`,
    }

    const created = await request(app).post('/api/tasks').set(headers).send(taskData)
    expect(created.status).toBe(201)
    expect(created.body.task.tags).toEqual(['testing', 'api'])

    const id = created.body.task.id
    const read = await request(app).get(`/api/tasks/${id}`).set(headers)
    expect(read.status).toBe(200)

    const updated = await request(app)
      .put(`/api/tasks/${id}`)
      .set(headers)
      .send({ status: 'done', progress: 100 })
    expect(updated.status).toBe(200)
    expect(updated.body.task.status).toBe('done')
    expect(updated.body.task.progress).toBe(100)

    const removed = await request(app).delete(`/api/tasks/${id}`).set(headers)
    expect(removed.status).toBe(204)

    const missing = await request(app).get(`/api/tasks/${id}`).set(headers)
    expect(missing.status).toBe(404)
  })

  test('rejects unauthenticated task access and invalid task input', async () => {
    const anonymous = await request(app).get('/api/tasks')
    expect(anonymous.status).toBe(401)

    const invalid = await request(app)
      .post('/api/tasks')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', `pulseworks_session=${cookie}`)
      .send({ title: 'x' })
    expect(invalid.status).toBe(400)
  })
})
