import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link } from 'react-router-dom'
import { Clock, Mail, MapPin, Send } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/cn'
import { useDocumentTitle } from '@/hooks'
import { CONTACT_EMAIL, GITHUB_URL } from '@/lib/constants'
import { contactApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/Field'
import { GithubIcon } from '@/components/ui/Logo'
import { PageHero } from '@/components/marketing/Section'

const SUBJECTS = ['General question', 'Bug report', 'Project feedback', 'Other']

const schema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name').max(120, 'Name is too long'),
  email: z.string().trim().email('Enter a valid email address'),
  subject: z.string().refine((v) => SUBJECTS.includes(v), 'Choose a subject'),
  message: z.string().trim().min(20, 'Message must be at least 20 characters').max(2000, 'Message must be under 2000 characters'),
  agree: z.boolean().refine((v) => v, 'Please agree to the Privacy Policy'),
  website: z.string().max(0).optional(),
})
type FormValues = z.infer<typeof schema>

export function ContactPage() {
  useDocumentTitle('Contact')
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', subject: SUBJECTS[0], message: '', agree: false, website: '' },
  })
  const messageLength = watch('message')?.length ?? 0

  const onSubmit = async (v: FormValues) => {
    try {
      await contactApi.send({ name: v.name, email: v.email, subject: v.subject, message: v.message, website: v.website ?? '' })
      toast.success('Message sent', { description: 'We’ll get back to you within 2 working days.' })
      reset()
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 429) toast.error('Too many messages, try later')
      else if (err.status === 422 && err.fields) Object.entries(err.fields).forEach(([k, m]) => setError(k as keyof FormValues, { message: m }))
      else toast.error(err.detail)
    }
  }

  const info = [
    { icon: Mail, title: 'Email', body: <a href={`mailto:${CONTACT_EMAIL}`} className="font-semibold text-ink hover:text-brand">{CONTACT_EMAIL}</a> },
    { icon: MapPin, title: 'University', body: 'Manav Rachna University, Sector 43, Aravalli Hills, Delhi–Surajkund Road, Faridabad, Haryana 121004' },
    {
      icon: GithubIcon,
      title: 'GitHub repository',
      body: (
        <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink hover:text-brand">
          View the source code
        </a>
      ),
    },
    { icon: Clock, title: 'Response time', body: 'Within 2 working days' },
  ]

  return (
    <>
      <PageHero eyebrow="Contact" title="Contact the team" description="Send a question, bug report or project feedback. A real person on the team will read it." />

      <section className="container-x grid gap-8 py-16 sm:py-20 lg:grid-cols-[1.4fr_1fr]">
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="rounded-[28px] border border-line bg-surface p-6 shadow-card sm:p-10">
          <h2 className="display text-[30px]">Send us a message</h2>
          <p className="mt-1 text-ink-soft">Fields marked * are required.</p>

          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            <Field label="Full name" required error={errors.name?.message}>
              {(id, d) => <Input id={id} aria-describedby={d} autoComplete="name" invalid={!!errors.name} {...register('name')} />}
            </Field>
            <Field label="Email" required error={errors.email?.message}>
              {(id, d) => <Input id={id} type="email" aria-describedby={d} autoComplete="email" invalid={!!errors.email} {...register('email')} />}
            </Field>
            <Field label="Subject" required error={errors.subject?.message} className="sm:col-span-2">
              {(id, d) => <Select id={id} aria-describedby={d} options={SUBJECTS.map((s) => ({ value: s, label: s }))} invalid={!!errors.subject} {...register('subject')} />}
            </Field>
            <Field
              label="Message"
              required
              error={errors.message?.message}
              className="sm:col-span-2"
              aside={<span className={cn('text-[13px] tabular-nums', messageLength > 2000 ? 'text-danger' : 'text-muted')}>{messageLength} / 2000</span>}
            >
              {(id, d) => <Textarea id={id} aria-describedby={d} rows={6} maxLength={2100} invalid={!!errors.message} placeholder="Tell us what’s on your mind…" {...register('message')} />}
            </Field>
            {/* Honeypot: must stay empty */}
            <div className="hidden" aria-hidden>
              <label>
                Website <input tabIndex={-1} autoComplete="off" {...register('website')} />
              </label>
            </div>
            <div className="sm:col-span-2">
              <Checkbox
                invalid={!!errors.agree}
                label={
                  <>
                    I agree to the{' '}
                    <Link to="/privacy" className="font-semibold text-ink underline underline-offset-4 hover:text-brand">
                      Privacy Policy
                    </Link>
                  </>
                }
                {...register('agree')}
              />
              {errors.agree && <p className="mt-1.5 text-[13px] text-danger" role="alert">{errors.agree.message}</p>}
            </div>
          </div>
          <Button type="submit" size="lg" className="mt-8 w-full sm:w-auto" loading={isSubmitting} iconRight={!isSubmitting && <Send className="size-4" />}>
            {isSubmitting ? 'Sending…' : 'Send message'}
          </Button>
        </form>

        <aside className="space-y-4">
          {info.map((c) => (
            <div key={c.title} className="flex gap-4 rounded-[22px] border border-line bg-cream p-6">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-surface text-brand shadow-card">
                <c.icon className="size-5" />
              </span>
              <div>
                <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-muted">{c.title}</p>
                <div className="mt-1 text-[15.5px] leading-relaxed text-ink-soft">{c.body}</div>
              </div>
            </div>
          ))}
        </aside>
      </section>
    </>
  )
}
