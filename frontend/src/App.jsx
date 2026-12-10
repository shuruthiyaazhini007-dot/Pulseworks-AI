import { useEffect, useState } from 'react'
import Navbar from '@/components/Navbar'
import Sidebar from '@/components/Sidebar'
import SystemBanner from '@/components/SystemBanner'
import apiClient, {
  createTask,
  deleteTask,
  fetchTasks,
  updateTask,
  uploadTaskAttachments,
} from '@/lib/api'
import AdminPage from '@/pages/AdminPage'
import AuthPage from '@/pages/AuthPage'
import AnalyticsPage from '@/pages/AnalyticsPage'
import DashboardPage from '@/pages/DashboardPage'
import SettingsPage from '@/pages/SettingsPage'
import TasksPage from '@/pages/TasksPage'
import WorkspaceLivePage from '@/pages/WorkspaceLivePage'

export default function App() {
  const [tasks, setTasks] = useState([])
  const [page, setPage]   = useState('dashboard')
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')
  const [tasksLoading, setTasksLoading] = useState(false)
  const [taskError, setTaskError] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [openCreateForm, setOpenCreateForm] = useState(false)

  useEffect(() => {
    let active = true
    apiClient.get('/auth/me')
      .then(({ data }) => {
        if (active) setUser(data.user)
      })
      .catch((error) => {
        if (!active) return
        if (error.status !== 401) setAuthError(error.message)
      })
      .finally(() => {
        if (active) setAuthReady(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!user) return undefined
    let active = true
    setTasksLoading(true)
    setTaskError('')
    fetchTasks()
      .then((loadedTasks) => {
        if (active) setTasks(loadedTasks)
      })
      .catch((error) => {
        if (active) setTaskError(error.message)
      })
      .finally(() => {
        if (active) setTasksLoading(false)
      })
    return () => {
      active = false
    }
  }, [user])

  async function handleAuthenticate(mode, credentials) {
    setAuthError('')
    const endpoint = mode === 'register' ? '/auth/register' : '/auth/login'
    const payload = mode === 'register'
      ? credentials
      : { email: credentials.email, password: credentials.password }
    const { data } = await apiClient.post(endpoint, payload)
    setUser(data.user)
    setAuthError('')
    setPage('dashboard')
  }

  async function handleLogout() {
    try {
      await apiClient.post('/auth/logout')
      setUser(null)
      setTasks([])
      setAuthError('')
      setTaskError('')
      setPage('dashboard')
    } catch (error) {
      setAuthError(error.message)
    }
  }

  async function handleSaveTask(taskData, files = []) {
    setTaskError('')
    try {
      const savedTask = taskData.id
        ? await updateTask(taskData.id, taskData)
        : await createTask(taskData)
      setTasks((previous) => taskData.id
        ? previous.map((task) => task.id === savedTask.id ? savedTask : task)
        : [savedTask, ...previous])

      if (files.length > 0) {
        try {
          const attachments = await uploadTaskAttachments(savedTask.id, files)
          const taskWithAttachments = { ...savedTask, attachments }
          setTasks((previous) => previous.map((task) => (
            task.id === taskWithAttachments.id ? taskWithAttachments : task
          )))
        } catch (error) {
          setTaskError(`Task saved, but attachment upload failed: ${error.message}`)
        }
      }
      return savedTask
    } catch (error) {
      setTaskError(error.message)
      throw error
    }
  }

  async function handleStatusChange(id, status) {
    setTaskError('')
    try {
      const updatedTask = await updateTask(id, { status })
      setTasks((previous) => previous.map((task) => task.id === id ? updatedTask : task))
    } catch (error) {
      setTaskError(error.message)
    }
  }

  async function handleDeleteTask(id) {
    setTaskError('')
    try {
      await deleteTask(id)
      setTasks((previous) => previous.filter((task) => task.id !== id))
    } catch (error) {
      setTaskError(error.message)
    }
  }

  function handleCreateNew() {
    setPage('tasks')
    setOpenCreateForm(true)
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100 text-sm text-gray-500">
        Checking your session…
      </div>
    )
  }

  if (!user) {
    return <AuthPage onAuthenticate={handleAuthenticate} initialError={authError} />
  }

  return (
    <div className="flex flex-col h-screen bg-gray-100 font-sans antialiased">
      <SystemBanner />
      <Navbar
        user={user}
        onNavigate={setPage}
        onLogout={handleLogout}
        onOpenSidebar={() => setSidebarOpen(true)}
      />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          activePage={page}
          isAdmin={user.role === 'admin'}
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onNavigate={setPage}
        />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {authError && (
            <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {authError}
            </p>
          )}
          {taskError && (
            <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {taskError}
            </p>
          )}
          {page === 'dashboard' && <DashboardPage tasks={tasks} onCreateNew={handleCreateNew} />}
          {page === 'tasks'     && (
            <TasksPage
              tasks={tasks}
              loading={tasksLoading}
              openCreateForm={openCreateForm}
              onCreateFormOpened={() => setOpenCreateForm(false)}
              onSaveTask={handleSaveTask}
              onDeleteTask={handleDeleteTask}
              onStatusChange={handleStatusChange}
            />
          )}
          {page === 'analytics' && <AnalyticsPage tasks={tasks} />}
          {page === 'workspace-live' && <WorkspaceLivePage />}
          {page === 'settings'  && <SettingsPage />}
          {page === 'admin' && user.role === 'admin' && <AdminPage />}
        </main>
      </div>
    </div>
  )
}
