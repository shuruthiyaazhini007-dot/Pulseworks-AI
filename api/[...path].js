import { createServer } from 'node:http'
import { createConfiguredApp } from '../backend/server/auth-server.js'
import { initializeWorkspaceSocket } from '../backend/server/workspace-socket.js'

const { app, appOrigin } = await createConfiguredApp()
const server = createServer(app)

initializeWorkspaceSocket(server, app, appOrigin)

export { app }
export default server
