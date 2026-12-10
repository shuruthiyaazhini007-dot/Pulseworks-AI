import { AlertCircle, CheckCircle2, Clock, FolderKanban, ListTodo, Plus, TrendingUp, Users, Zap } from 'lucide-react'
import WorkspaceStatCard from '@/components/StatCard'
import TaskCard from '@/components/TaskCard'
import ActivityFeed from '@/components/ActivityFeed'
import ProjectCard from '@/components/ProjectCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { MOCK_TEAM } from '@/lib/mock-data'

const SAMPLE_PROJECTS = [
  {
    name: 'PulseWorks AI',
    description: 'Secure enterprise workspace and collaboration platform.',
    progress: 45,
    status: 'In Progress',
    dueDate: 'Dec 10, 2026',
    members: ['Sowmya', 'Alex', 'Maya'],
    color: 'bg-blue-100',
  },
  {
    name: 'AI Document Intelligence',
    description: 'Intelligent document analysis and knowledge retrieval.',
    progress: 25,
    status: 'Planning',
    dueDate: 'Dec 20, 2026',
    members: ['Sowmya', 'Ryan'],
    color: 'bg-violet-100',
  },
  {
    name: 'Team Collaboration Hub',
    description: 'Real-time communication and project coordination.',
    progress: 100,
    status: 'Completed',
    dueDate: 'Nov 20, 2026',
    members: ['Maya', 'Alex', 'Ryan'],
    color: 'bg-emerald-100',
  },
]

function StatCard({ label, value, icon: Icon, delta, color }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-gray-500 mb-1">{label}</p>
            <p className="text-2xl font-bold text-gray-900">{value}</p>
            {delta && <p className="text-xs text-emerald-600 mt-1">{delta}</p>}
          </div>
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${color}`}>
            <Icon className="w-4 h-4 text-white" />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export default function DashboardPage({ tasks, onCreateNew }) {
  const done       = tasks.filter((t) => t.status === 'done').length
  const inProgress = tasks.filter((t) => t.status === 'in-progress').length
  const overdue    = tasks.filter((t) => t.status !== 'done' && new Date(t.dueDate) < new Date()).length
  const critical   = tasks.filter((t) => t.priority === 'critical').length
  const activeTasks = tasks.length - done
  const taskAssignees = new Set(tasks.map((task) => task.assignee)).size

  const recentTasks = [...tasks]
    .sort((a, b) => new Date(b.dueDate) - new Date(a.dueDate))
    .slice(0, 4)

  const formattedDate = new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())
  const overviewStats = [
    { title: 'Total Projects', value: SAMPLE_PROJECTS.length, description: 'Sample project cards', icon: FolderKanban, iconColor: 'text-blue-600', iconBackground: 'bg-blue-50' },
    { title: 'Active Tasks', value: activeTasks, description: 'Tasks not marked done', icon: ListTodo, iconColor: 'text-violet-600', iconBackground: 'bg-violet-50' },
    { title: 'Completed Tasks', value: done, description: 'Tasks marked done', icon: CheckCircle2, iconColor: 'text-emerald-600', iconBackground: 'bg-emerald-50' },
    { title: 'Team Members', value: taskAssignees, description: 'Unique task assignees', icon: Users, iconColor: 'text-amber-600', iconBackground: 'bg-amber-50' },
  ]

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-gray-500">{formattedDate}</p>
          <h1 className="mt-1 text-xl font-bold text-gray-900">Welcome to PulseWorks AI</h1>
          <p className="mt-0.5 text-sm text-gray-500">Here's what's happening across your workspace.</p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Create New
        </button>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-800">Workspace Overview</h2>
          <span className="text-xs text-gray-400">Project cards use sample data</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {overviewStats.map((stat) => <WorkspaceStatCard key={stat.title} {...stat} />)}
        </div>
      </section>

      {/* Stat cards */}
      <section>
      <h2 className="mb-3 text-sm font-semibold text-gray-800">Task Health</h2>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Completed"   value={done}       icon={CheckCircle2} delta="+2 this week" color="bg-emerald-500" />
        <StatCard label="In Progress" value={inProgress} icon={Clock}                             color="bg-blue-500"    />
        <StatCard label="Overdue"     value={overdue}    icon={AlertCircle}                        color="bg-red-500"     />
        <StatCard label="Critical"    value={critical}   icon={Zap}                                color="bg-orange-500"  />
      </div>
      </section>

      {/* Project overview */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section className="xl:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-gray-800">Recent Projects</h2>
              <p className="mt-0.5 text-xs text-gray-500">Sample project cards from the workspace preview</p>
            </div>
            <span className="text-xs text-gray-400">Preview data</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {SAMPLE_PROJECTS.map((project) => (
              <ProjectCard key={project.name} {...project} />
            ))}
          </div>
        </section>
        <ActivityFeed />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Recent tasks */}
        <div className="lg:col-span-2 flex flex-col gap-3">
          <h2 className="font-semibold text-gray-800 text-sm">Recent Tasks</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {recentTasks.map((task) => (
              <TaskCard key={task.id} task={task} />
            ))}
          </div>
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-4">
          {/* Team activity */}
          <div>
            <h2 className="font-semibold text-gray-800 text-sm flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-gray-400" /> Team Activity
            </h2>
            <Card>
              <CardContent className="pt-5 flex flex-col gap-4">
                {MOCK_TEAM.map((member) => (
                  <div key={member.id} className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full ${member.color} flex items-center justify-center text-white text-xs font-semibold shrink-0`}>
                      {member.initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-medium text-gray-800 truncate">{member.name}</p>
                        <span className="text-xs text-gray-400">{member.tasksCompleted}/{member.tasksTotal}</span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-1.5">
                        <div
                          className="bg-indigo-500 h-1.5 rounded-full"
                          style={{ width: `${(member.tasksCompleted / member.tasksTotal) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Sprint health */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-500" /> Sprint Health
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {[
                { label: 'Velocity',  value: '87%', color: 'text-emerald-600' },
                { label: 'Burn rate', value: '72%', color: 'text-blue-600'    },
                { label: 'Blockers',  value: '2',   color: 'text-red-600'     },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex justify-between text-sm">
                  <span className="text-gray-500">{label}</span>
                  <span className={`font-semibold ${color}`}>{value}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* All tasks */}
      <div>
        <h2 className="font-semibold text-gray-800 text-sm mb-3">All Tasks</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tasks.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </div>
      </div>
    </div>
  )
}
