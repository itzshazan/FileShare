import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { contactApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'

export const SUBJECTS = ['General question', 'Bug report', 'Project feedback', 'Other']

const schema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name').max(120, 'Name is too long'),
  email: z.string().trim().email('Enter a valid email address'),
  subject: z.string().refine((v) => SUBJECTS.includes(v), 'Choose a subject'),
  message: z
    .string()
    .trim()
    .min(20, 'Message must be at least 20 characters')
    .max(2000, 'Message must be under 2000 characters'),
  agree: z.boolean().refine((v) => v, 'Please agree to the Privacy Policy'),
  website: z.string().max(0, 'Please clear the autofilled website field and try again.').optional(),
})
type FormValues = z.infer<typeof schema>

export function useContactForm(onSent?: () => void) {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', subject: SUBJECTS[0], message: '', agree: false, website: '' },
  })

  const onSubmit = async (v: FormValues) => {
    try {
      await contactApi.send({
        name: v.name,
        email: v.email,
        subject: v.subject,
        message: v.message,
        website: v.website ?? '',
      })
      form.reset()
      if (onSent) onSent()
      else toast.success('Message sent', { description: 'We’ll get back to you within 2 working days.' })
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 422 && err.fields) {
        const fields = ['name', 'email', 'subject', 'message'] as const
        const invalid = fields.filter((field) => err.fields?.[field])
        if (invalid.length) {
          invalid.forEach((field, i) => form.setError(field, { message: err.fields![field] }, { shouldFocus: i === 0 }))
          return
        }
      }
      const message =
        err.status === 429
          ? 'You’ve reached the message limit. Please try again in an hour.'
          : err.status >= 500
            ? 'We couldn’t save your message. Please try sending it again in a moment.'
            : err.detail
      form.setError('root.server', { message })
    }
  }

  return { ...form, onSubmit: form.handleSubmit(onSubmit) }
}
