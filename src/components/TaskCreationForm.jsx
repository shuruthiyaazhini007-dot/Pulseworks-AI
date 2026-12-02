import { zodResolver } from '@hookform/resolvers/zod'
import { Paperclip, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { taskSchema } from '@/schemas/taskSchema'

export default function TaskCreationForm({ onSubmit, onCancel, initialData, error }) {
  const [selectedFiles, setSelectedFiles] = useState([])
  const [fileError, setFileError] = useState('')
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: initialData?.title ?? '',
      description: initialData?.description ?? '',
      priority: initialData?.priority ?? 'medium',
      status: initialData?.status ?? 'todo',
      assignee: initialData?.assignee ?? '',
      dueDate: initialData?.dueDate ?? '',
      tags: initialData?.tags?.join(', ') ?? '',
      progress: initialData?.progress ?? 0,
    },
  })

  useEffect(() => {
    reset({
      title: initialData?.title ?? '',
      description: initialData?.description ?? '',
      priority: initialData?.priority ?? 'medium',
      status: initialData?.status ?? 'todo',
      assignee: initialData?.assignee ?? '',
      dueDate: initialData?.dueDate ?? '',
      tags: initialData?.tags?.join(', ') ?? '',
      progress: initialData?.progress ?? 0,
    })
    setSelectedFiles([])
    setFileError('')
  }, [initialData, reset])

  function handleFileSelection(event) {
    const files = Array.from(event.target.files ?? [])
    const oversizedFile = files.find((file) => file.size > 5 * 1024 * 1024)
    if (files.length > 5) {
      setSelectedFiles([])
      setFileError('Select no more than 5 images at a time.')
    } else if (oversizedFile) {
      setSelectedFiles([])
      setFileError(`${oversizedFile.name} exceeds the 5 MB limit.`)
    } else {
      setSelectedFiles(files)
      setFileError('')
    }
  }

  return (
    <form
      onSubmit={handleSubmit((data) => {
        if (!fileError) return onSubmit(data, selectedFiles)
        return undefined
      })}
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between mb-1">
        <h2 className="font-semibold text-gray-800">{initialData ? 'Edit Task' : 'Create New Task'}</h2>
        <Button type="button" variant="ghost" size="icon" onClick={onCancel}>
          <X className="w-4 h-4" />
        </Button>
      </div>

      <Input
        label="Title"
        placeholder="e.g. Implement OAuth2 login"
        error={errors.title?.message}
        {...register('title')}
      />

      <Textarea
        label="Description"
        placeholder="Describe the task in detail…"
        rows={3}
        error={errors.description?.message}
        {...register('description')}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Select label="Priority" error={errors.priority?.message} {...register('priority')}>
          <option value="">Select priority</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </Select>

        <Select label="Status" error={errors.status?.message} {...register('status')}>
          <option value="">Select status</option>
          <option value="backlog">Backlog</option>
          <option value="todo">To Do</option>
          <option value="in-progress">In Progress</option>
          <option value="review">Review</option>
          <option value="done">Done</option>
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Assignee"
          placeholder="e.g. Alex Morgan"
          error={errors.assignee?.message}
          {...register('assignee')}
        />
        <Input
          label="Due Date"
          type="date"
          error={errors.dueDate?.message}
          {...register('dueDate')}
        />
      </div>

      <Input
        label="Tags (comma-separated)"
        placeholder="e.g. Frontend, Security, API"
        error={errors.tags?.message}
        {...register('tags')}
      />

      <Input
        label="Progress (0-100)"
        type="number"
        min="0"
        max="100"
        error={errors.progress?.message}
        {...register('progress', { valueAsNumber: true })}
      />

      <div className="flex flex-col gap-1">
        <label htmlFor="task-attachments" className="text-xs font-medium text-gray-700">
          Image attachments
        </label>
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-gray-400" />
          <input
            id="task-attachments"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            onChange={handleFileSelection}
            className="w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-indigo-700"
          />
        </div>
        <p className="text-xs text-gray-400">Up to 5 images, 5 MB each (JPEG, PNG, WEBP, GIF).</p>
        {fileError && <p role="alert" className="text-xs text-red-600">{fileError}</p>}
        {selectedFiles.length > 0 && (
          <p className="text-xs text-gray-600">{selectedFiles.length} image(s) selected.</p>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-3 justify-end pt-2 border-t border-gray-100">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : initialData ? 'Save Changes' : 'Create Task'}
        </Button>
      </div>
    </form>
  )
}
