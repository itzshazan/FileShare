import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Send, MailCheck } from 'lucide-react'
import { SUBJECTS, useContactForm } from '../useContactForm'

export function Postcard() {
  const [sent, setSent] = useState(false)
  const postcard = useRef<HTMLDivElement>(null)
  const {
    register,
    onSubmit,
    formState: { errors, isSubmitting },
  } = useContactForm(() => setSent(true))

  useLayoutEffect(() => {
    const card = postcard.current!
    const section = card.closest<HTMLElement>('.ss-view')!
    if (!sent || section.inert) return
    // On phones the shorter confirmation can replace the form above the viewport.
    // Leave the page alone if the visitor has already moved to another chapter.
    const { top, bottom } = section.getBoundingClientRect()
    if (top >= innerHeight || bottom <= 0) return
    card.querySelector<HTMLElement>('[role="status"]')?.focus({ preventScroll: true })
    if (getComputedStyle(section).position === 'relative') {
      section.scrollIntoView({ behavior: 'instant', block: 'start' })
    }
  }, [sent])

  return (
    <div className="ss-post" ref={postcard}>
      <div className="ss-note">
        <small>Contact us</small>
        <h2 id="contact-title">
          Let’s talk<span>.</span>
        </h2>
        <p>
          Have a question or feedback?
          <br />
          Send us a note.
        </p>
        <div className="ss-stamp" aria-hidden="true">
          <img src="/home/arch.webp" alt="" />
          <svg viewBox="0 0 170 90" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="45" cy="45" r="39" />
            <circle cx="45" cy="45" r="32" />
            {[27, 43, 59].map((y) => (
              <path key={y} d={`M74 ${y} q22 -10 46 0 t46 0`} />
            ))}
          </svg>
        </div>
      </div>
      {sent ? (
        <div className="ss-thanks" role="status" tabIndex={-1}>
          <MailCheck size={56} />
          <strong>Message sent.</strong>
          <button type="button" onClick={() => setSent(false)}>
            Write another message
          </button>
        </div>
      ) : (
        <form onSubmit={onSubmit} aria-label="Contact us" noValidate>
          <label>
            Full name
            <input autoComplete="name" required aria-invalid={!!errors.name} {...register('name')} />
            {errors.name && <em role="alert">{errors.name.message}</em>}
          </label>
          <label>
            Email
            <input type="email" autoComplete="email" required aria-invalid={!!errors.email} {...register('email')} />
            {errors.email && <em role="alert">{errors.email.message}</em>}
          </label>
          <label>
            Subject
            <select aria-invalid={!!errors.subject} {...register('subject')}>
              {SUBJECTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            {errors.subject && <em role="alert">{errors.subject.message}</em>}
          </label>
          <label>
            Message
            <textarea
              rows={2}
              required
              minLength={20}
              maxLength={2000}
              placeholder="At least 20 characters"
              aria-invalid={!!errors.message}
              {...register('message')}
            />
            {errors.message && <em role="alert">{errors.message.message}</em>}
          </label>
          <input type="hidden" tabIndex={-1} autoComplete="off" {...register('website')} />
          <div>
            <label>
              <input type="checkbox" required aria-invalid={!!errors.agree} {...register('agree')} /> I agree to the{' '}
              <Link to="/privacy">Privacy Policy</Link>
            </label>
            {errors.agree && <em role="alert">{errors.agree.message}</em>}
            {errors.website && <em role="alert">{errors.website.message}</em>}
            {errors.root?.server && <em role="alert">{errors.root.server.message}</em>}
          </div>
          <button type="submit" className="ss-button" disabled={isSubmitting}>
            {isSubmitting ? 'Sending…' : 'Send message'} <Send />
          </button>
        </form>
      )}
    </div>
  )
}
