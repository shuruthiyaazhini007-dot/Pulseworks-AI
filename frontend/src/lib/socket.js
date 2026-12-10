import { io } from 'socket.io-client'
import { API_BASE_URL } from './api.js'

const SOCKET_ORIGIN = new URL(API_BASE_URL, window.location.origin).origin

export const workspaceSocket = io(SOCKET_ORIGIN, {
  path: '/api/socket.io',
  transports: ['websocket'],
  withCredentials: true,
  autoConnect: false,
})
