import { Server } from 'socket.io'

const SOCKET_PATH = '/api/socket.io'

function getCookie(header, name) {
  for (const cookie of (header ?? '').split(';')) {
    const separator = cookie.indexOf('=')
    if (separator >= 0 && cookie.slice(0, separator).trim() === name) {
      return cookie.slice(separator + 1).trim()
    }
  }
  return null
}

function isAllowedOrigin(origin, configuredOrigin) {
  if (origin === configuredOrigin) return true
  if (process.env.NODE_ENV === 'production' || !origin) return false

  try {
    const parsedOrigin = new URL(origin)
    return ['http:', 'https:'].includes(parsedOrigin.protocol) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(parsedOrigin.hostname) &&
      parsedOrigin.origin === origin
  } catch {
    return false
  }
}

export function initializeWorkspaceSocket(server, app, appOrigin) {
  const io = new Server(server, {
    path: SOCKET_PATH,
    cors: {
      origin: (origin, callback) => {
        callback(null, isAllowedOrigin(origin, appOrigin))
      },
      credentials: true,
    },
    allowRequest: (request, callback) => {
      callback(null, isAllowedOrigin(request.headers.origin, appOrigin))
    },
  })

  io.use(async (socket, next) => {
    try {
      const token = getCookie(socket.handshake.headers.cookie, 'pulseworks_session')
      const user = await app.locals.getSessionUser(token)
      if (!user) return next(new Error('Authentication required.'))

      socket.data.user = { id: user.id, name: user.name, role: user.role }
      return next()
    } catch (error) {
      return next(error)
    }
  })

  io.on('connection', (socket) => {
    const user = socket.data.user
    socket.join('workspace')
    socket.emit('activity:connected', {
      message: 'Connected to live workspace',
      user,
      timestamp: new Date().toISOString(),
    })

    socket.on('chat:send', (data, acknowledge) => {
      const message = typeof data?.message === 'string' ? data.message.trim() : ''
      if (!message || message.length > 1000) {
        if (typeof acknowledge === 'function') {
          acknowledge({ error: 'Messages must contain 1 to 1000 characters.' })
        }
        return
      }

      io.to('workspace').emit('chat:message', {
        userId: user.id,
        userName: user.name,
        message,
        timestamp: new Date().toISOString(),
      })
      if (typeof acknowledge === 'function') acknowledge({ ok: true })
    })
  })

  const broadcastActivity = (activity) => {
    io.to('workspace').emit('activity:update', activity)
  }
  app.locals.workspaceEvents.on('activity:update', broadcastActivity)
  io.on('close', () => {
    app.locals.workspaceEvents.off('activity:update', broadcastActivity)
  })

  return io
}
