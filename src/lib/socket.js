import { io } from 'socket.io-client'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api'
const SOCKET_ORIGIN = new URL(API_BASE_URL, window.location.origin).origin

export const workspaceSocket = io(SOCKET_ORIGIN, {
  path: '/api/socket.io',
  withCredentials: true,
  autoConnect: false,
})
