import axios from 'axios'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'

if (
  import.meta.env.PROD &&
  new URL(API_BASE_URL, window.location.origin).protocol !== 'https:'
) {
  throw new Error('VITE_API_BASE_URL must use HTTPS in production.')
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
})

export async function fetchTasks() {
  const { data } = await apiClient.get('/tasks')
  return data.tasks
}

export async function fetchHealth() {
  const { data } = await apiClient.get('/health')
  return data
}

export async function summarizeTask(id) {
  const { data } = await apiClient.post(
    `/tasks/${encodeURIComponent(id)}/summarize`,
    null,
    { timeout: 30_000 },
  )
  return data.summary
}

export async function createTask(task) {
  const { data } = await apiClient.post('/tasks', task)
  return data.task
}

export async function updateTask(id, changes) {
  const { data } = await apiClient.put(`/tasks/${encodeURIComponent(id)}`, changes)
  return data.task
}
export async function deleteTask(id) {
  await apiClient.delete(`/tasks/${encodeURIComponent(id)}`)
}

export async function uploadTaskAttachments(id, files) {
  const body = new FormData()
  files.forEach((file) => body.append('attachments', file))
  const { data } = await apiClient.post(
    `/tasks/${encodeURIComponent(id)}/attachments`,
    body,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  )
  return data.attachments
}

export function getApiAssetUrl(path) {
  const baseURL = new URL(apiClient.defaults.baseURL ?? API_BASE_URL, window.location.origin)
  return new URL(path, baseURL).toString()
}

apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    if (axios.isAxiosError(err)) {
      const status = err.response?.status ?? 0
      const serverMessage = err.response?.data?.error
      const message = typeof serverMessage === 'string' ? serverMessage :
        status === 401 ? 'Unauthorised — please sign in again.'
        : status === 403 ? 'You do not have permission to perform this action.'
        : status >= 500 ? 'A server error occurred. Please try again later.'
        : err.message
      const normalizedError = new Error(message)
      normalizedError.status = status
      return Promise.reject(normalizedError)
    }
    return Promise.reject(err)
  },
)

export default apiClient
