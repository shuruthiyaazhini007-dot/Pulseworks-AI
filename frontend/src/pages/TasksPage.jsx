import { Filter, Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import TaskCard from '@/components/TaskCard'
import TaskCreationForm from '@/components/TaskCreationForm'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'

const STATUS_COLS = [
  { status: 'backlog',     label: 'Backlog',     color: 'bg-gray-400'    },
  { status: 'todo',        label: 'To Do',       color: 'bg-slate-500'   },
  { status: 'in-progress', label: 'In Progress', color: 'bg-blue-500'    },
  { status: 'review',      label: 'Review',      color: 'bg-purple-500'  },
  { status: 'done',        label: 'Done',        color: 'bg-emerald-500' },
]

const PRIORITIES = ['all', 'critical', 'high', 'medium', 'low']

export default function TasksPage({
  tasks,
  loading,
  openCreateForm,
  onCreateFormOpened,
  onSaveTask,
  onDeleteTask,
  onStatusChange,
}) {
  const [showForm, setShowForm]     = useState(false)
  const [search, setSearch]         = useState('')
  const [filterPriority, setFilter] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [editingTask, setEditingTask] = useState(null)

  useEffect(() => {
    if (!openCreateForm) return
    setShowForm(true)
    onCreateFormOpened()
  }, [openCreateForm, onCreateFormOpened])

  async function handleSave(data, files) {
    try {
      await onSaveTask({ ...data, ...(editingTask ? { id: editingTask.id } : {}) }, files)
      setShowForm(false)
      setEditingTask(null)
    } catch {
      // The parent displays the API error while keeping the form open for correction.
    }
  }

  const filtered = tasks.filter((t) => {
    const matchSearch =
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      t.assignee.toLowerCase().includes(search.toLowerCase())
    const matchPriority = filterPriority === 'all' || t.priority === filterPriority
    const matchStatus = filterStatus === 'all' || t.status === filterStatus
    return matchSearch && matchPriority && matchStatus
  })

  const inProgressCount = tasks.filter((task) => task.status === 'in-progress').length
  const completedCount = tasks.filter((task) => task.status === 'done').length
  const handleDelete = (id) => {
    if (window.confirm('Delete this task and its attachments?')) onDeleteTask(id)
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Tasks</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {loading ? 'Syncing workspace tasks…' : `${tasks.length} tasks across all statuses`}
          </p>
        </div>
        <Button onClick={() => {
          setEditingTask(null)
          setShowForm(true)
        }}>
          <Plus className="w-4 h-4" /> New Task
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: 'Total tasks', value: tasks.length },
          { label: 'In progress', value: inProgressCount },
          { label: 'Completed', value: completedCount },
        ].map(({ label, value }) => (
          <Card key={label}>
            <CardContent className="pt-4">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Task creation form */}
      {showForm && (
        <Card>
          <CardContent className="pt-5">
            <TaskCreationForm
              initialData={editingTask}
              onSubmit={handleSave}
              onCancel={() => {
                setShowForm(false)
                setEditingTask(null)
              }}
            />
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-3 h-9 flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks or assignees…"
            className="bg-transparent text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none w-full"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Filter className="w-4 h-4 text-gray-400" />
          {PRIORITIES.map((p) => (
            <Button
              key={p}
              variant={filterPriority === p ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilter(p)}
              className="capitalize"
            >
              {p}
            </Button>
          ))}
        </div>
        <select
          value={filterStatus}
          onChange={(event) => setFilterStatus(event.target.value)}
          aria-label="Filter by status"
          className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-700"
        >
          <option value="all">All statuses</option>
          {STATUS_COLS.map(({ status, label }) => (
            <option key={status} value={status}>{label}</option>
          ))}
        </select>
      </div>

      {/* Kanban columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {STATUS_COLS.map(({ status, label, color }) => {
          const col = filtered.filter((t) => t.status === status)
          return (
            <div key={status} className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${color}`} />
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{label}</span>
                <span className="ml-auto text-xs text-gray-400 bg-gray-100 rounded-full px-2 py-0.5">
                  {col.length}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {col.length === 0 ? (
                  <div className="rounded-xl border-2 border-dashed border-gray-200 p-4 text-center text-xs text-gray-400">
                    No tasks
                  </div>
                ) : (
                  col.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onEdit={(selectedTask) => {
                        setEditingTask(selectedTask)
                        setShowForm(true)
                      }}
                      onDelete={handleDelete}
                      onStatusChange={onStatusChange}
                    />
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
