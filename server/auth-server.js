import { randomBytes, randomUUID, scrypt as scryptCallback, scryptSync, createHmac, timingSafeEqual } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { chmodSync, mkdirSync } from 'node:fs'
import { unlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import express from 'express'
import { DatabaseSync } from 'node:sqlite'
import multer from 'multer'
import { MOCK_TASKS } from '../src/lib/mock-data.js'
import { initializeWorkspaceSocket } from './workspace-socket.js'

const scrypt = promisify(scryptCallback)
const COOKIE_NAME = 'pulseworks_session'
const SESSION_SECONDS = 7 * 24 * 60 * 60
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DUMMY_HASH = scryptSync('invalid-login', randomBytes(16), 64)
const TASK_PRIORITIES = new Set(['critical', 'high', 'medium', 'low'])
const TASK_STATUSES = new Set(['backlog', 'todo', 'in-progress', 'review', 'done'])
const IMAGE_TYPES = new Map([
  ['image/jpeg', { extension: '.jpg', valid: (buffer) => buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff }],
  ['image/png', { extension: '.png', valid: (buffer) => buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) }],
  ['image/webp', { extension: '.webp', valid: (buffer) => buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP' }],
  ['image/gif', { extension: '.gif', valid: (buffer) => ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6)) }],
])
const taskAttachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, callback) => {
    if (IMAGE_TYPES.has(file.mimetype)) return callback(null, true)
    const error = new Error('Only JPEG, PNG, WEBP, and GIF images are allowed.')
    error.status = 400
    return callback(error)
  },
})

function hashPassword(password) {
  const salt = randomBytes(16)
  return scrypt(password, salt, 64).then((hash) => (
    `${salt.toString('base64url')}:${Buffer.from(hash).toString('base64url')}`
  ))
}

async function verifyPassword(password, storedHash) {
  const [saltPart, hashPart] = (storedHash ?? '').split(':')
  const salt = Buffer.from(saltPart ?? '', 'base64url')
  const expected = Buffer.from(hashPart ?? '', 'base64url')
  const fallback = expected.length === 64 ? expected : DUMMY_HASH
  const actual = Buffer.from(await scrypt(password, salt.length ? salt : Buffer.alloc(16), 64))
  const matches = timingSafeEqual(actual, fallback)
  return expected.length === 64 && matches
}

function signToken(userId, secret) {
  const now = Math.floor(Date.now() / 1000)
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    iat: now,
    exp: now + SESSION_SECONDS,
  })).toString('base64url')
  const body = `${header}.${payload}`
  const signature = createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${signature}`
}

function verifyToken(token, secret) {
  const parts = token.split('.')
  if (parts.length !== 3) return null

  const [encodedHeader, encodedPayload, encodedSignature] = parts
  const signedBody = `${encodedHeader}.${encodedPayload}`
  const expected = createHmac('sha256', secret).update(signedBody).digest()
  const signature = Buffer.from(encodedSignature, 'base64url')
  if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) return null

  try {
    const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8'))
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'))
    if (
      header.alg !== 'HS256' ||
      typeof payload.sub !== 'string' ||
      !Number.isSafeInteger(payload.exp) ||
      payload.exp <= Date.now() / 1000
    ) {
      return null
    }
    return payload.sub
  } catch {
    return null
  }
}

function getCookie(req, name) {
  const cookies = req.headers.cookie?.split(';') ?? []
  for (const cookie of cookies) {
    const separator = cookie.indexOf('=')
    if (separator < 0 || cookie.slice(0, separator).trim() !== name) continue
    return cookie.slice(separator + 1).trim()
  }
  return null
}

function isAllowedOrigin(origin, configuredOrigin) {
  if (origin === configuredOrigin) return true
  if (process.env.NODE_ENV === 'production') return false
  try {
    const parsedOrigin = new URL(origin)
    return ['http:', 'https:'].includes(parsedOrigin.protocol) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(parsedOrigin.hostname) &&
      parsedOrigin.origin === origin
  } catch {
    return false
  }
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role }
}

function taskFromRow(row) {
  const assignee = row.assignee
  const tags = JSON.parse(row.tags)
  const attachments = JSON.parse(row.attachments)
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    priority: row.priority,
    status: row.status,
    assignee,
    avatarInitials: assignee.split(/\s+/).map((part) => part[0]).join('').toUpperCase(),
    dueDate: row.due_date,
    tags,
    progress: row.progress,
    attachments,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function validateTask(input, existing = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Task data must be an object.' }
  }

  const allowedFields = new Set(['title', 'description', 'priority', 'status', 'assignee', 'dueDate', 'tags', 'progress'])
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    return { error: 'Task data contains unsupported fields.' }
  }

  const data = { ...existing, ...input }
  const title = typeof data.title === 'string' ? data.title.trim() : ''
  const description = typeof data.description === 'string' ? data.description.trim() : ''
  const assignee = typeof data.assignee === 'string' ? data.assignee.trim() : ''
  const dueDate = typeof data.dueDate === 'string' ? data.dueDate : ''
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dueDate) &&
    !Number.isNaN(Date.parse(`${dueDate}T00:00:00Z`)) &&
    new Date(`${dueDate}T00:00:00Z`).toISOString().slice(0, 10) === dueDate
  if (data.tags !== undefined && !Array.isArray(data.tags) && typeof data.tags !== 'string') {
    return { error: 'Tags must be a comma-separated string or list.' }
  }
  if (Array.isArray(data.tags) && data.tags.some((tag) => typeof tag !== 'string')) {
    return { error: 'Each tag must be text.' }
  }
  const tags = Array.isArray(data.tags) ? data.tags : (data.tags ?? '').split(',')
  const normalizedTags = [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))]
  const progress = Number(data.progress ?? 0)

  if (title.length < 3 || title.length > 100) return { error: 'Title must be between 3 and 100 characters.' }
  if (description.length < 10 || description.length > 500) return { error: 'Description must be between 10 and 500 characters.' }
  if (!TASK_PRIORITIES.has(data.priority)) return { error: 'Select a valid task priority.' }
  if (!TASK_STATUSES.has(data.status)) return { error: 'Select a valid task status.' }
  if (assignee.length < 2 || assignee.length > 80) return { error: 'Assignee must be between 2 and 80 characters.' }
  if (!validDate) return { error: 'Enter a valid due date.' }
  if (normalizedTags.length > 10 || normalizedTags.some((tag) => tag.length > 30)) {
    return { error: 'Use at most 10 tags, each no longer than 30 characters.' }
  }
  if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
    return { error: 'Progress must be a whole number between 0 and 100.' }
  }

  return {
    task: { title, description, priority: data.priority, status: data.status, assignee, dueDate, tags: normalizedTags, progress },
  }
}

function createRateLimiter(maxAttempts, windowMs, getKey = (req) => req.ip) {
  const attempts = new Map()
  return (req, res, next) => {
    const now = Date.now()
    const key = getKey(req)
    const current = attempts.get(key)
    if (!current || now - current.startedAt >= windowMs) {
      attempts.set(key, { startedAt: now, count: 1 })
      return next()
    }
    if (current.count >= maxAttempts) {
      res.setHeader('Retry-After', Math.ceil((windowMs - (now - current.startedAt)) / 1000))
      return res.status(429).json({ error: 'Too many attempts. Please try again later.' })
    }
    current.count += 1
    return next()
  }
}

export function createApp({
  databasePath = process.env.DATABASE_PATH ?? 'server/data/pulseworks.sqlite',
  authSecret = process.env.AUTH_SECRET ?? randomBytes(32).toString('hex'),
  appOrigin = process.env.APP_ORIGIN ?? 'http://localhost:5173',
  secureCookies = process.env.NODE_ENV === 'production',
  bootstrapAdmin = null,
  seedDemoTasks = process.env.NODE_ENV !== 'production',
  openAiApiKey = process.env.OPENAI_API_KEY,
  openAiModel = process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
  aiFetch = fetch,
} = {}) {
  if (typeof authSecret !== 'string' || authSecret.length < 32) {
    throw new Error('AUTH_SECRET must contain at least 32 characters.')
  }
  try {
    const parsedOrigin = new URL(appOrigin)
    if (!['http:', 'https:'].includes(parsedOrigin.protocol) || parsedOrigin.origin !== appOrigin) {
      throw new Error()
    }
  } catch {
    throw new Error('APP_ORIGIN must be an HTTP(S) origin without a path.')
  }
  if (bootstrapAdmin && (
    typeof bootstrapAdmin.email !== 'string' ||
    !EMAIL_PATTERN.test(bootstrapAdmin.email.trim()) ||
    typeof bootstrapAdmin.password !== 'string' ||
    bootstrapAdmin.password.length < 12
  )) {
    throw new Error('Bootstrap admin requires a valid email and a password of at least 12 characters.')
  }

  const resolvedDatabasePath = resolve(databasePath)
  mkdirSync(dirname(resolvedDatabasePath), { recursive: true })
  if (process.platform !== 'win32') chmodSync(dirname(resolvedDatabasePath), 0o700)
  const uploadsDirectory = resolve(dirname(resolvedDatabasePath), 'uploads')
  mkdirSync(uploadsDirectory, { recursive: true })
  if (process.platform !== 'win32') chmodSync(uploadsDirectory, 0o700)
  const database = new DatabaseSync(resolvedDatabasePath)
  if (process.platform !== 'win32') chmodSync(resolvedDatabasePath, 0o600)
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `)
  database.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium', 'low')),
      status TEXT NOT NULL CHECK (status IN ('backlog', 'todo', 'in-progress', 'review', 'done')),
      assignee TEXT NOT NULL,
      due_date TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
      attachments TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS app_metadata (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `)

  const findByEmail = database.prepare('SELECT * FROM users WHERE email = ?')
  const insertUser = database.prepare(
    'INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
  )
  const insertTask = database.prepare(`
    INSERT INTO tasks (id, title, description, priority, status, assignee, due_date, tags, progress)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const seededTasks = database.prepare('SELECT value FROM app_metadata WHERE key = ?').get('demo_tasks_seeded')
  if (seedDemoTasks && !seededTasks) {
    const taskCount = database.prepare('SELECT COUNT(*) AS count FROM tasks').get().count
    if (taskCount === 0) {
      for (const task of MOCK_TASKS) {
        insertTask.run(
          task.id,
          task.title,
          task.description,
          task.priority,
          task.status,
          task.assignee,
          task.dueDate,
          JSON.stringify(task.tags),
          task.progress,
        )
      }
    }
    database.prepare('INSERT INTO app_metadata (key, value) VALUES (?, ?)').run('demo_tasks_seeded', 'true')
  }

  if (bootstrapAdmin) {
    const email = bootstrapAdmin.email.trim().toLowerCase()
    const existing = findByEmail.get(email)
    if (existing) {
      database.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(existing.id)
    } else {
      const salt = randomBytes(16)
      const saltedHash = scryptSync(bootstrapAdmin.password, salt, 64)
      insertUser.run(
        randomBytes(16).toString('hex'),
        'Workspace Admin',
        email,
        `${salt.toString('base64url')}:${saltedHash.toString('base64url')}`,
        'admin',
      )
    }
  }

  const app = express()
  app.disable('x-powered-by')
  app.locals.database = database
  app.locals.workspaceEvents = new EventEmitter()
  app.use((req, res, next) => {
    const origin = req.get('Origin')
    if (origin && !isAllowedOrigin(origin, appOrigin)) {
      return res.status(403).json({ error: 'Request origin is not allowed.' })
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Vary', 'Origin')
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
      return res.sendStatus(204)
    }
    return next()
  })
  app.use(express.json({ limit: '10kb' }))

  const cookieOptions = `Path=/api; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${secureCookies ? '; Secure' : ''}`
  const sessionLimiter = createRateLimiter(10, 15 * 60 * 1000)
  const aiSummaryLimiter = createRateLimiter(5, 15 * 60 * 1000, (req) => req.user.id)
  const requireAuth = (req, res, next) => {
    const token = getCookie(req, COOKIE_NAME)
    const user = app.locals.getSessionUser(token)
    if (!user) return res.status(401).json({ error: 'Authentication required.' })
    req.user = user
    return next()
  }
  app.locals.getSessionUser = (token) => {
    const userId = token && verifyToken(token, authSecret)
    return userId && database.prepare(
      'SELECT id, name, email, role FROM users WHERE id = ?',
    ).get(userId)
  }
  const requireAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator access required.' })
    }
    return next()
  }
  const findTaskById = database.prepare('SELECT * FROM tasks WHERE id = ?')
  const listTasks = database.prepare('SELECT * FROM tasks ORDER BY created_at DESC, id')

  app.get('/api/health', (req, res) => {
    return res.json({ success: true, message: 'Pulseworks API is running.' })
  })

  app.get('/api/tasks', requireAuth, (req, res) => {
    return res.json({ tasks: listTasks.all().map(taskFromRow) })
  })

  app.get('/api/tasks/:id', requireAuth, (req, res) => {
    const task = findTaskById.get(req.params.id)
    if (!task) return res.status(404).json({ error: 'Task not found.' })
    return res.json({ task: taskFromRow(task) })
  })

  app.post('/api/tasks/:id/summarize', requireAuth, aiSummaryLimiter, async (req, res) => {
    const task = findTaskById.get(req.params.id)
    if (!task) return res.status(404).json({ error: 'Task not found.' })
    if (!openAiApiKey) {
      return res.status(503).json({ error: 'AI summarization is not configured on this server.' })
    }

    let upstream
    try {
      upstream = await aiFetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openAiApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: openAiModel,
          messages: [
            {
              role: 'system',
              content: 'Summarize the task in 1-2 concise sentences. State the goal and the next actionable step. Do not invent details.',
            },
            {
              role: 'user',
              content: JSON.stringify({
                title: task.title,
                description: task.description,
                status: task.status,
                priority: task.priority,
                assignee: task.assignee,
                dueDate: task.due_date,
                progress: task.progress,
                tags: JSON.parse(task.tags),
              }),
            },
          ],
          max_tokens: 120,
          temperature: 0.3,
        }),
        signal: AbortSignal.timeout(20_000),
      })
    } catch (error) {
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        return res.status(504).json({ error: 'AI summarization timed out. Please try again.' })
      }
      return res.status(502).json({ error: 'The AI summarization service is unavailable.' })
    }

    if (!upstream.ok) {
      return res.status(502).json({ error: 'The AI summarization service could not complete the request.' })
    }

    let result
    try {
      result = await upstream.json()
    } catch {
      return res.status(502).json({ error: 'The AI summarization service returned an invalid response.' })
    }
    const summary = result?.choices?.[0]?.message?.content
    if (typeof summary !== 'string' || !summary.trim()) {
      return res.status(502).json({ error: 'The AI summarization service returned an invalid response.' })
    }
    return res.json({ summary: summary.trim() })
  })

  app.post('/api/tasks', requireAuth, (req, res) => {
    const { task, error } = validateTask(req.body)
    if (error) return res.status(400).json({ error })

    const id = randomUUID()
    insertTask.run(
      id,
      task.title,
      task.description,
      task.priority,
      task.status,
      task.assignee,
      task.dueDate,
      JSON.stringify(task.tags),
      task.progress,
    )
    const savedTask = taskFromRow(findTaskById.get(id))
    app.locals.workspaceEvents.emit('activity:update', {
      message: `Task "${savedTask.title}" was created by ${req.user.name}`,
      timestamp: new Date().toISOString(),
    })
    return res.status(201).json({ task: savedTask })
  })

  app.put('/api/tasks/:id', requireAuth, (req, res) => {
    const existingRow = findTaskById.get(req.params.id)
    if (!existingRow) return res.status(404).json({ error: 'Task not found.' })

    const { task, error } = validateTask(req.body, taskFromRow(existingRow))
    if (error) return res.status(400).json({ error })

    database.prepare(`
      UPDATE tasks
      SET title = ?, description = ?, priority = ?, status = ?, assignee = ?,
          due_date = ?, tags = ?, progress = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      task.title,
      task.description,
      task.priority,
      task.status,
      task.assignee,
      task.dueDate,
      JSON.stringify(task.tags),
      task.progress,
      req.params.id,
    )
    const savedTask = taskFromRow(findTaskById.get(req.params.id))
    app.locals.workspaceEvents.emit('activity:update', {
      message: `Task "${savedTask.title}" was updated by ${req.user.name}`,
      timestamp: new Date().toISOString(),
    })
    return res.json({ task: savedTask })
  })

  app.delete('/api/tasks/:id', requireAuth, async (req, res) => {
    const existingRow = findTaskById.get(req.params.id)
    if (!existingRow) return res.status(404).json({ error: 'Task not found.' })
    const task = taskFromRow(existingRow)
    const fileNames = task.attachments.map(({ url }) => url.split('/').pop())
    for (const fileName of fileNames) {
      if (!/^[\da-f-]{36}\.(jpg|png|webp|gif)$/.test(fileName)) continue
      try {
        await unlink(resolve(uploadsDirectory, fileName))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }
    database.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id)
    app.locals.workspaceEvents.emit('activity:update', {
      message: `Task "${task.title}" was deleted by ${req.user.name}`,
      timestamp: new Date().toISOString(),
    })
    return res.sendStatus(204)
  })

  app.post('/api/tasks/:id/attachments', requireAuth, taskAttachmentUpload.array('attachments', 5), async (req, res) => {
    const existingRow = findTaskById.get(req.params.id)
    if (!existingRow) return res.status(404).json({ error: 'Task not found.' })
    if (!req.files?.length) return res.status(400).json({ error: 'Select at least one image to upload.' })

    const formats = req.files.map((file) => IMAGE_TYPES.get(file.mimetype))
    if (formats.some((format, index) => !format || !format.valid(req.files[index].buffer))) {
      return res.status(400).json({ error: 'One or more files are not valid supported images.' })
    }

    const savedPaths = []
    try {
      const newAttachments = []
      for (const [index, file] of req.files.entries()) {
        const fileName = `${randomUUID()}${formats[index].extension}`
        const filePath = resolve(uploadsDirectory, fileName)
        await writeFile(filePath, file.buffer, { flag: 'wx', mode: 0o600 })
        savedPaths.push(filePath)
        newAttachments.push({
          name: file.originalname.slice(0, 180),
          url: `/api/uploads/${fileName}`,
          size: file.size,
          mimeType: file.mimetype,
        })
      }
      const attachments = [...taskFromRow(existingRow).attachments, ...newAttachments]
      database.prepare('UPDATE tasks SET attachments = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(JSON.stringify(attachments), req.params.id)
      app.locals.workspaceEvents.emit('activity:update', {
        message: `Attachments were added to task "${existingRow.title}" by ${req.user.name}`,
        timestamp: new Date().toISOString(),
      })
      return res.status(201).json({ attachments })
    } catch (error) {
      await Promise.all(savedPaths.map(async (filePath) => {
        try {
          await unlink(filePath)
        } catch (cleanupError) {
          if (cleanupError.code !== 'ENOENT') console.error('Attachment cleanup failed:', cleanupError)
        }
      }))
      throw error
    }
  })

  app.get('/api/uploads/:fileName', requireAuth, (req, res, next) => {
    if (!/^[\da-f-]{36}\.(jpg|png|webp|gif)$/.test(req.params.fileName)) {
      return res.status(404).json({ error: 'Attachment not found.' })
    }
    return res.sendFile(req.params.fileName, { root: uploadsDirectory }, (error) => {
      if (!error || res.headersSent) return
      if (error.code === 'ENOENT') return res.status(404).json({ error: 'Attachment not found.' })
      return next(error)
    })
  })

  app.post('/api/auth/register', sessionLimiter, async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''

    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: 'Name must be between 2 and 80 characters.' })
    }
    if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      return res.status(400).json({ error: 'Enter a valid email address.' })
    }
    if (password.length < 10 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 10 and 128 characters.' })
    }

    const passwordHash = await hashPassword(password)
    const id = randomBytes(16).toString('hex')
    try {
      insertUser.run(id, name, email, passwordHash, 'member')
    } catch (error) {
      if (error.errcode === 2067 || error.code?.startsWith('ERR_SQLITE_CONSTRAINT_UNIQUE')) {
        return res.status(409).json({ error: 'An account with that email already exists.' })
      }
      throw error
    }

    res.setHeader('Set-Cookie', `${COOKIE_NAME}=${signToken(id, authSecret)}; ${cookieOptions}`)
    return res.status(201).json({
      user: { id, name, email, role: 'member' },
    })
  })

  app.post('/api/auth/login', sessionLimiter, async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = typeof req.body?.password === 'string' ? req.body.password : ''
    const user = findByEmail.get(email)
    const valid = await verifyPassword(password, user?.password_hash)
    if (!user || !valid) {
      return res.status(401).json({ error: 'Invalid email or password.' })
    }

    res.setHeader('Set-Cookie', `${COOKIE_NAME}=${signToken(user.id, authSecret)}; ${cookieOptions}`)
    return res.json({ user: publicUser(user) })
  })

  app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }))

  app.post('/api/auth/logout', (req, res) => {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0${secureCookies ? '; Secure' : ''}`)
    return res.sendStatus(204)
  })

  app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
    const users = database.prepare(
      'SELECT id, name, email, role, created_at AS createdAt FROM users ORDER BY created_at DESC',
    ).all()
    return res.json({ users })
  })

  app.use((req, res) => res.status(404).json({ error: 'Not found.' }))
  app.use((error, req, res, next) => {
    console.error('API request failed:', error)
    if (res.headersSent) return next(error)
    if (error instanceof multer.MulterError) {
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'Image size must not exceed 5 MB.'
        : 'Upload no more than 5 images at a time.'
      return res.status(status).json({ error: message })
    }
    return res.status(error.status ?? 500).json({
      error: error.status ? error.message : 'An unexpected server error occurred.',
    })
  })

  return app
}

function startServer() {
  if (process.env.NODE_ENV === 'production' && !process.env.AUTH_SECRET) {
    throw new Error('AUTH_SECRET must be configured in production.')
  }
  const hasAdminEmail = Boolean(process.env.ADMIN_EMAIL)
  const hasAdminPassword = Boolean(process.env.ADMIN_PASSWORD)
  if (hasAdminEmail !== hasAdminPassword) {
    throw new Error('Configure both ADMIN_EMAIL and ADMIN_PASSWORD to bootstrap an administrator.')
  }
  const bootstrapAdmin = hasAdminEmail
    ? { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }
    : null
  const appOrigin = process.env.APP_ORIGIN ?? 'http://localhost:5173'
  const app = createApp({ bootstrapAdmin, appOrigin })
  if (!process.env.AUTH_SECRET) {
    console.warn('AUTH_SECRET is unset; a temporary development secret will be used.')
  }
  const port = Number(process.env.PORT ?? 3000)
  const host = process.env.HOST ?? (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1')
  const server = createServer(app)
  const io = initializeWorkspaceSocket(server, app, appOrigin)
  server.listen(port, host, () => {
    console.info(`Pulseworks auth API listening on port ${port}.`)
  })
  const shutdown = () => {
    io.close(() => {
      app.locals.database.close()
      process.exit(0)
    })
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  startServer()
}
