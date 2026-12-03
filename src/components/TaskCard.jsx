import { Calendar, LoaderCircle, Paperclip, Pencil, Sparkles, Tag, Trash2, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { getApiAssetUrl, summarizeTask } from '@/lib/api'

const PRIORITY_VARIANT = { critical: 'critical', high: 'high', medium: 'medium', low: 'low' }
const STATUS_VARIANT   = { backlog: 'backlog', todo: 'todo', 'in-progress': 'in-progress', review: 'review', done: 'done' }
const STATUS_LABEL     = { backlog: 'Backlog', todo: 'To Do', 'in-progress': 'In Progress', review: 'Review', done: 'Done' }

export default function TaskCard({ task, onEdit, onDelete, onStatusChange }) {
  const [summary, setSummary] = useState('')
  const [summaryError, setSummaryError] = useState('')
  const [summarizing, setSummarizing] = useState(false)
  const isOverdue = task.status !== 'done' && new Date(task.dueDate) < new Date()

  useEffect(() => {
    setSummary('')
    setSummaryError('')
  }, [task.updatedAt, task.title, task.description])

  async function handleSummarize() {
    setSummarizing(true)
    setSummaryError('')
    try {
      setSummary(await summarizeTask(task.id))
    } catch (error) {
      setSummaryError(error.message)
    } finally {
      setSummarizing(false)
    }
  }

  return (
    <Card className="flex flex-col hover:shadow-md transition-shadow">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="line-clamp-2 leading-snug">{task.title}</CardTitle>
          <Badge variant={PRIORITY_VARIANT[task.priority]} className="shrink-0 capitalize">
            {task.priority}
          </Badge>
        </div>
        <p className="text-xs text-gray-500 line-clamp-2 mt-1">{task.description}</p>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <div>
          <button
            type="button"
            onClick={handleSummarize}
            disabled={summarizing}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 disabled:opacity-50"
          >
            {summarizing
              ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              : <Sparkles className="h-3.5 w-3.5" />}
            {summarizing ? 'Summarizing…' : summary ? 'Refresh summary' : 'AI summary'}
          </button>
          {summary && (
            <p className="mt-1 rounded-md bg-indigo-50 p-2 text-xs text-indigo-900" aria-live="polite">
              {summary}
            </p>
          )}
          {summaryError && (
            <p className="mt-1 text-xs text-red-600" role="alert">{summaryError}</p>
          )}
        </div>

        {/* Progress bar */}
        {task.progress > 0 && (
          <div>
            <div className="flex justify-between text-xs text-gray-400 mb-1">
              <span>Progress</span>
              <span>{task.progress}%</span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-1.5">
              <div
                className="bg-indigo-500 h-1.5 rounded-full transition-all"
                style={{ width: `${task.progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Tags */}
        {task.tags.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap">
            <Tag className="w-3 h-3 text-gray-400" />
            {task.tags.map((tag) => (
              <Badge key={tag} variant="outline">{tag}</Badge>
            ))}
          </div>
        )}

        {task.attachments?.length > 0 && (
          <div className="flex flex-col gap-1">
            {task.attachments.map((attachment) => (
              <a
                key={attachment.url}
                href={getApiAssetUrl(attachment.url)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-xs text-indigo-600 hover:underline"
              >
                <Paperclip className="h-3 w-3" />
                <span className="truncate">{attachment.name}</span>
              </a>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-1 border-t border-gray-100">
          <Badge variant={STATUS_VARIANT[task.status]}>{STATUS_LABEL[task.status]}</Badge>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span className="flex items-center gap-1">
              <User className="w-3 h-3" />
              {task.assignee.split(' ')[0]}
            </span>
            <span className={`flex items-center gap-1 ${isOverdue ? 'text-red-500' : ''}`}>
              <Calendar className="w-3 h-3" />
              {task.dueDate}
            </span>
          </div>
        </div>

        {(onStatusChange || onEdit || onDelete) && (
          <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2">
            {onStatusChange ? (
              <select
                value={task.status}
                onChange={(event) => onStatusChange(task.id, event.target.value)}
                aria-label={`Status for ${task.title}`}
                className="min-w-0 rounded-md border border-gray-200 bg-white px-2 py-1.5 text-xs"
              >
                <option value="backlog">Backlog</option>
                <option value="todo">To Do</option>
                <option value="in-progress">In Progress</option>
                <option value="review">Review</option>
                <option value="done">Done</option>
              </select>
            ) : <span />}
            <div className="flex gap-1">
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(task)}
                  aria-label={`Edit ${task.title}`}
                  className="rounded-md p-1.5 text-gray-500 hover:bg-indigo-50 hover:text-indigo-600"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(task.id)}
                  aria-label={`Delete ${task.title}`}
                  className="rounded-md p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
