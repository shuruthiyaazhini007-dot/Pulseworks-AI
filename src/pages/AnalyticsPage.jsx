import { useEffect, useState } from 'react'
import { Server } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { fetchHealth } from '@/lib/api'
import { ANALYTICS_WEEKLY } from '@/lib/mock-data'

export default function AnalyticsPage({ tasks }) {
  const [apiStatus, setApiStatus] = useState('Checking API…')
  const [apiHealthy, setApiHealthy] = useState(false)

  useEffect(() => {
    let active = true
    fetchHealth()
      .then(({ message }) => {
        if (active) {
          setApiStatus(message)
          setApiHealthy(true)
        }
      })
      .catch(() => {
        if (active) {
          setApiStatus('API connection failed')
          setApiHealthy(false)
        }
      })
    return () => {
      active = false
    }
  }, [])

  const byStatus = [
    { name: 'Backlog',     value: tasks.filter((t) => t.status === 'backlog').length,     fill: '#94a3b8' },
    { name: 'To Do',       value: tasks.filter((t) => t.status === 'todo').length,        fill: '#64748b' },
    { name: 'In Progress', value: tasks.filter((t) => t.status === 'in-progress').length, fill: '#3b82f6' },
    { name: 'Review',      value: tasks.filter((t) => t.status === 'review').length,      fill: '#a855f7' },
    { name: 'Done',        value: tasks.filter((t) => t.status === 'done').length,        fill: '#10b981' },
  ]

  const avgProgress = tasks.length
    ? Math.round(tasks.reduce((sum, task) => sum + task.progress, 0) / tasks.length)
    : 0
  const completionRate = tasks.length
    ? Math.round((tasks.filter((task) => task.status === 'done').length / tasks.length) * 100)
    : 0
  const priorityDistribution = [
    { name: 'Critical', value: tasks.filter((task) => task.priority === 'critical').length, fill: '#ef4444' },
    { name: 'High', value: tasks.filter((task) => task.priority === 'high').length, fill: '#f97316' },
    { name: 'Medium', value: tasks.filter((task) => task.priority === 'medium').length, fill: '#eab308' },
    { name: 'Low', value: tasks.filter((task) => task.priority === 'low').length, fill: '#22c55e' },
  ]
  const workload = Object.entries(tasks.reduce((assignees, task) => {
    const assignee = assignees[task.assignee] ?? { total: 0, done: 0 }
    assignee.total += 1
    if (task.status === 'done') assignee.done += 1
    assignees[task.assignee] = assignee
    return assignees
  }, {}))

  const tooltipStyle = { borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12 }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Analytics</h1>
        <p className="text-sm text-gray-500 mt-0.5">Sprint performance and task distribution.</p>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Tasks',     value: tasks.length    },
          { label: 'Avg Progress',    value: `${avgProgress}%`    },
          { label: 'Completion Rate', value: `${completionRate}%` },
          { label: 'Critical Items',  value: tasks.filter((t) => t.priority === 'critical').length },
        ].map(({ label, value }) => (
          <Card key={label}>
            <CardContent className="pt-5">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="flex items-center gap-3 pt-5">
          <Server className="h-5 w-5 text-indigo-600" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-gray-800">API service</p>
            <p className={`text-xs ${apiHealthy ? 'text-emerald-600' : 'text-gray-500'}`}>
              {apiStatus}
            </p>
          </div>
          <span className={`h-2.5 w-2.5 rounded-full ${apiHealthy ? 'bg-emerald-500' : 'bg-gray-300'}`} />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Weekly activity */}
        <Card>
          <CardHeader><CardTitle>Weekly Task Activity</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={ANALYTICS_WEEKLY} barSize={10}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="created"   name="Created"   fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Priority distribution */}
        <Card>
          <CardHeader><CardTitle>Priority Distribution</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={priorityDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                  dataKey="value"
                  label={({ name, value }) => `${name}: ${value}`}
                  labelLine={false}
                >
                  {priorityDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Tasks by status */}
        <Card>
          <CardHeader><CardTitle>Tasks by Status</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={byStatus} layout="vertical" barSize={12}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} width={80} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="value" name="Tasks" radius={[0, 4, 4, 0]}>
                  {byStatus.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Assignee Workload</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {workload.length === 0 ? (
              <p className="text-sm text-gray-500">No assigned tasks yet.</p>
            ) : workload.map(([name, counts]) => (
              <div key={name} className="flex items-center gap-3">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                  {name.split(' ').map((part) => part[0]).join('').toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="truncate font-medium text-gray-700">{name}</span>
                    <span className="ml-2 text-gray-400">{counts.done}/{counts.total}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-gray-100">
                    <div
                      className="h-1.5 rounded-full bg-indigo-500"
                      style={{ width: `${(counts.done / counts.total) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
