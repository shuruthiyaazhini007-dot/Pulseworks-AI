import { chmodSync, mkdirSync } from 'node:fs'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { GridFSBucket, MongoClient } from 'mongodb'

const ATTACHMENT_MIME_TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
}

function mimeTypeFromFileName(fileName) {
  return ATTACHMENT_MIME_TYPES[fileName.split('.').pop()] ?? 'application/octet-stream'
}

function createSqliteDatabase(databasePath) {
  const resolvedPath = resolve(databasePath)
  mkdirSync(dirname(resolvedPath), { recursive: true })
  if (process.platform !== 'win32') chmodSync(dirname(resolvedPath), 0o700)
  const uploadsDirectory = resolve(dirname(resolvedPath), 'uploads')
  mkdirSync(uploadsDirectory, { recursive: true })
  if (process.platform !== 'win32') chmodSync(uploadsDirectory, 0o700)

  const database = new DatabaseSync(resolvedPath)
  if (process.platform !== 'win32') chmodSync(resolvedPath, 0o600)
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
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

  const userByEmail = database.prepare('SELECT * FROM users WHERE email = ?')
  const taskById = database.prepare('SELECT * FROM tasks WHERE id = ?')
  return {
    uploadsDirectory,
    saveAttachment: (fileName, buffer) => writeFile(
      resolve(uploadsDirectory, fileName),
      buffer,
      { flag: 'wx', mode: 0o600 },
    ),
    getAttachment: async (fileName) => {
      try {
        return {
          buffer: await readFile(resolve(uploadsDirectory, fileName)),
          mimeType: mimeTypeFromFileName(fileName),
        }
      } catch (error) {
        if (error.code === 'ENOENT') return null
        throw error
      }
    },
    removeAttachment: async (fileName) => {
      try {
        await unlink(resolve(uploadsDirectory, fileName))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    },
    close: () => database.close(),
    findUserByEmail: (email) => userByEmail.get(email),
    findUserById: (id) => database.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(id),
    insertUser: (user) => database.prepare(
      'INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    ).run(user.id, user.name, user.email, user.password_hash, user.role),
    promoteUser: (id) => database.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id),
    listUsers: () => database.prepare(
      'SELECT id, name, email, role, created_at AS createdAt FROM users ORDER BY created_at DESC',
    ).all(),
    findTaskById: (id) => taskById.get(id),
    listTasks: () => database.prepare('SELECT * FROM tasks ORDER BY created_at DESC, id').all(),
    insertTask: (task) => database.prepare(`
      INSERT INTO tasks (id, title, description, priority, status, assignee, due_date, tags, progress)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(task.id, task.title, task.description, task.priority, task.status, task.assignee,
      task.due_date, task.tags, task.progress),
    replaceTask: (id, task) => database.prepare(`
      UPDATE tasks SET title = ?, description = ?, priority = ?, status = ?, assignee = ?,
        due_date = ?, tags = ?, progress = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(task.title, task.description, task.priority, task.status, task.assignee,
      task.due_date, task.tags, task.progress, id),
    setTaskAttachments: (id, attachments) => database.prepare(
      'UPDATE tasks SET attachments = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    ).run(attachments, id),
    removeTask: (id) => database.prepare('DELETE FROM tasks WHERE id = ?').run(id),
    hasSeededTasks: () => Boolean(database.prepare(
      'SELECT value FROM app_metadata WHERE key = ?',
    ).get('demo_tasks_seeded')),
    countTasks: () => database.prepare('SELECT COUNT(*) AS count FROM tasks').get().count,
    markTasksSeeded: () => database.prepare(
      'INSERT INTO app_metadata (key, value) VALUES (?, ?)',
    ).run('demo_tasks_seeded', 'true'),
  }
}

async function createMongoDatabase(uri, databaseName) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 })
  let database
  let users
  let tasks
  let metadata
  try {
    await client.connect()
    database = client.db(databaseName)
    users = database.collection('users')
    tasks = database.collection('tasks')
    metadata = database.collection('app_metadata')
    await users.createIndex({ email: 1 }, { unique: true })
    await tasks.createIndex({ created_at: -1, id: 1 })
  } catch (error) {
    await client.close()
    throw error
  }

  const attachmentBucket = new GridFSBucket(database, { bucketName: 'task_attachments' })
  return {
    saveAttachment: (fileName, buffer, mimeType) => new Promise((resolveUpload, rejectUpload) => {
      const upload = attachmentBucket.openUploadStream(fileName, { metadata: { mimeType } })
      upload.once('error', rejectUpload)
      upload.once('finish', resolveUpload)
      upload.end(buffer)
    }),
    getAttachment: async (fileName) => {
      const [file] = await attachmentBucket.find({ filename: fileName }).limit(1).toArray()
      if (!file) return null
      const chunks = []
      for await (const chunk of attachmentBucket.openDownloadStream(file._id)) {
        chunks.push(chunk)
      }
      return {
        buffer: Buffer.concat(chunks),
        mimeType: file.metadata?.mimeType ?? mimeTypeFromFileName(fileName),
      }
    },
    removeAttachment: async (fileName) => {
      const files = await attachmentBucket.find({ filename: fileName }).toArray()
      await Promise.all(files.map((file) => attachmentBucket.delete(file._id)))
    },
    close: () => client.close(),
    findUserByEmail: (email) => users.findOne({ email }),
    findUserById: (id) => users.findOne({ id }, { projection: { _id: 0, id: 1, name: 1, email: 1, role: 1 } }),
    insertUser: (user) => users.insertOne({ ...user, created_at: new Date().toISOString() }),
    promoteUser: (id) => users.updateOne({ id }, { $set: { role: 'admin' } }),
    listUsers: () => users.find({}, {
      projection: { _id: 0, id: 1, name: 1, email: 1, role: 1, created_at: 1 },
    }).sort({ created_at: -1 }).map((user) => ({ ...user, createdAt: user.created_at })).toArray(),
    findTaskById: (id) => tasks.findOne({ id }, { projection: { _id: 0 } }),
    listTasks: () => tasks.find({}, { projection: { _id: 0 } }).sort({ created_at: -1, id: 1 }).toArray(),
    insertTask: (task) => {
      const now = new Date().toISOString()
      return tasks.insertOne({
        ...task,
        attachments: task.attachments ?? '[]',
        created_at: now,
        updated_at: now,
      })
    },
    replaceTask: (id, task) => tasks.updateOne({ id }, {
      $set: { ...task, updated_at: new Date().toISOString() },
    }),
    setTaskAttachments: (id, attachments) => tasks.updateOne({ id }, {
      $set: { attachments, updated_at: new Date().toISOString() },
    }),
    removeTask: (id) => tasks.deleteOne({ id }),
    hasSeededTasks: async () => Boolean(await metadata.findOne({ key: 'demo_tasks_seeded' })),
    countTasks: () => tasks.countDocuments(),
    markTasksSeeded: () => metadata.updateOne(
      { key: 'demo_tasks_seeded' },
      { $set: { key: 'demo_tasks_seeded', value: 'true' } },
      { upsert: true },
    ),
  }
}

export async function connectDatabase({
  databasePath,
  mongoUri,
  databaseName = 'pulseworks',
} = {}) {
  if (mongoUri) {
    if (!databaseName || !/^[\w.-]+$/.test(databaseName)) {
      throw new Error('MONGODB_DATABASE must be a valid MongoDB database name.')
    }
    return createMongoDatabase(mongoUri, databaseName)
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('MONGODB_URI must be configured in production.')
  }
  return createSqliteDatabase(databasePath ?? 'server/data/pulseworks.sqlite')
}
