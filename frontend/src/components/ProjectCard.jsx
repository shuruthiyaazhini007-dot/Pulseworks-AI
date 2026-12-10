import { ArrowUpRight, CalendarDays } from 'lucide-react'

const STATUS_STYLES = {
  'In Progress': 'bg-blue-50 text-blue-700',
  Planning: 'bg-amber-50 text-amber-700',
  Completed: 'bg-emerald-50 text-emerald-700',
}

export default function ProjectCard({ name, description, progress, status, dueDate, members, color }) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-4 transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className={`h-10 w-10 shrink-0 rounded-lg ${color}`} />
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-gray-900">{name}</h3>
            <p className="mt-1 line-clamp-2 text-xs text-gray-500">{description}</p>
          </div>
        </div>
        <ArrowUpRight aria-hidden="true" className="h-4 w-4 shrink-0 text-gray-400" />
      </div>

      <div className="mt-5 flex items-center justify-between">
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[status]}`}>
          {status}
        </span>
        <span className="text-sm font-semibold text-gray-700">{progress}%</span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${name} progress`}
      >
        <div className="h-full rounded-full bg-indigo-600" style={{ width: `${progress}%` }} />
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
        <div className="flex -space-x-2">
          {members.slice(0, 4).map((member) => (
            <span
              key={member}
              title={member}
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-gray-200 text-xs font-semibold text-gray-700"
            >
              {member.charAt(0).toUpperCase()}
            </span>
          ))}
        </div>
        <span className="flex items-center gap-1.5 text-xs text-gray-500">
          <CalendarDays className="h-3.5 w-3.5" />
          {dueDate}
        </span>
      </div>
    </article>
  )
}
