import { CheckCircle2, FileText, FolderPlus, MessageSquare, UserPlus } from 'lucide-react'

const ACTIVITIES = [
  {
    id: 'completed',
    title: 'Task completed',
    description: 'Workspace setup was marked as completed.',
    time: '10 minutes ago',
    icon: CheckCircle2,
    color: 'bg-emerald-50 text-emerald-600',
  },
  {
    id: 'project',
    title: 'New project created',
    description: 'A new project was added to the workspace.',
    time: '1 hour ago',
    icon: FolderPlus,
    color: 'bg-blue-50 text-blue-600',
  },
  {
    id: 'document',
    title: 'Document uploaded',
    description: 'A project document was uploaded.',
    time: '3 hours ago',
    icon: FileText,
    color: 'bg-violet-50 text-violet-600',
  },
  {
    id: 'member',
    title: 'Team member added',
    description: 'A new member joined the workspace.',
    time: 'Yesterday',
    icon: UserPlus,
    color: 'bg-amber-50 text-amber-600',
  },
  {
    id: 'discussion',
    title: 'Discussion updated',
    description: 'A project discussion received an update.',
    time: 'Yesterday',
    icon: MessageSquare,
    color: 'bg-pink-50 text-pink-600',
  },
]

export default function ActivityFeed() {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="mb-5 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-gray-900">Recent Activity</h2>
          <p className="mt-1 text-xs text-gray-500">Latest workspace updates</p>
        </div>
        <span className="text-right text-xs font-medium text-indigo-600">Sample preview</span>
      </div>

      <div className="space-y-4">
        {ACTIVITIES.map(({ id, title, description, time, icon: Icon, color }) => (
          <article key={id} className="flex gap-3">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${color}`}>
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-xs font-semibold text-gray-800">{title}</h3>
              <p className="mt-1 text-xs text-gray-500">{description}</p>
              <p className="mt-1.5 text-[11px] text-gray-400">{time}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
