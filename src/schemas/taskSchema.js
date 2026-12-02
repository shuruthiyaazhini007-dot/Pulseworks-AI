import { z } from 'zod'

export const taskSchema = z.object({
  title: z
    .string()
    .min(3, 'Title must be at least 3 characters')
    .max(100, 'Title must be under 100 characters'),
  description: z
    .string()
    .min(10, 'Description must be at least 10 characters')
    .max(500, 'Description must be under 500 characters'),
  priority: z.enum(['low', 'medium', 'high', 'critical'], {
    errorMap: () => ({ message: 'Select a priority' }),
  }),
  status: z.enum(['backlog', 'todo', 'in-progress', 'review', 'done'], {
    errorMap: () => ({ message: 'Select a status' }),
  }),
  assignee: z.string().min(2, 'Assignee name is required'),
  dueDate: z
    .string()
    .refine((d) => !isNaN(Date.parse(d)), { message: 'Enter a valid due date' }),
  tags: z.string().optional(),
  progress: z.number().int().min(0).max(100).optional(),
})
