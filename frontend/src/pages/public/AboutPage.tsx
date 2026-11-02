import { ArrowUpRight, Check, Download, GraduationCap } from 'lucide-react'
import { useDocumentTitle } from '@/hooks'
import { OBJECTIVES, REFERENCES, TECH_STACK, TIMELINE } from '@/lib/content'
import { LinkButton } from '@/components/ui/Button'
import { CtaBand, PageHero, Reveal, SectionHeading } from '@/components/marketing/Section'
import { TeamGrid } from '@/components/marketing/Blocks'

export function AboutPage() {
  useDocumentTitle('About')
  return (
    <>
      <PageHero
        eyebrow="About SecureShare"
        title={
          <>
            A Network Security project by <span className="italic text-brand">three</span> B.Tech students
          </>
        }
        description="Manav Rachna University, Faridabad · Department of Computer Science & Engineering · 2026"
      />

      {/* Project */}
      <section id="project" className="container-x scroll-mt-24 py-24">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.2fr] lg:gap-20">
          <SectionHeading align="left" eyebrow="The project" title="Why we built it" />
          <Reveal className="space-y-5 text-[18px] leading-relaxed text-ink-soft">
            <p>
              Students, faculty and small teams share sensitive files every day through chat apps and public cloud links. Those files usually sit on someone else’s server in
              readable form, with no record of who opened them and no way to take access back.
            </p>
            <p>
              SecureShare applies the hybrid cryptosystem taught in our Network Security course to this everyday problem. A symmetric cipher (DES-CBC) protects file contents,
              an asymmetric cipher (RSA-2048) protects the file keys, a keyed hash (HMAC-SHA-256) detects tampering, and a memory-hard function (Argon2id) protects passwords.
              Every security-relevant event is logged.
            </p>
            <LinkButton to="/docs/synopsis.pdf" variant="dark" icon={<Download className="size-4" />} className="!mt-8">
              Download synopsis (PDF)
            </LinkButton>
          </Reveal>
        </div>
      </section>

      {/* Objectives */}
      <section id="objectives" className="scroll-mt-24 border-y border-line bg-cream py-24">
        <div className="container-x">
          <SectionHeading eyebrow="Objectives" title="What the project sets out to do" />
          <ol className="mt-14 grid gap-4 sm:grid-cols-2">
            {OBJECTIVES.map((o, i) => (
              <Reveal key={o} delay={(i % 2) * 80}>
                <li className="flex h-full gap-5 rounded-[20px] border border-line bg-surface p-6">
                  <span className="display text-[34px] leading-none text-brand">{String(i + 1).padStart(2, '0')}</span>
                  <span className="flex-1 pt-1 text-[16px] leading-relaxed">{o}</span>
                  <Check className="mt-1.5 size-5 shrink-0 text-success" strokeWidth={3} aria-hidden />
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* Team */}
      <section id="team" className="container-x scroll-mt-24 py-24">
        <SectionHeading eyebrow="Meet the team" title="The people behind SecureShare" />
        <div className="mt-14">
          <TeamGrid detailed />
        </div>

        {/* Mentor */}
        <Reveal className="mt-8">
          <div id="mentor" className="flex scroll-mt-28 flex-col items-start gap-5 rounded-[24px] border border-line bg-cream p-7 sm:flex-row sm:items-center">
            <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-ink text-white">
              <GraduationCap className="size-8" />
            </span>
            <div className="flex-1">
              <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-brand">Faculty mentor</p>
              <p className="display mt-1 text-[28px]">Dr. [Mentor Name]</p>
              <p className="text-[15.5px] text-ink-soft">[Designation] · Department of Computer Science &amp; Engineering, Manav Rachna University</p>
            </div>
          </div>
        </Reveal>
      </section>

      {/* Tech stack */}
      <section id="tech" className="scroll-mt-24 border-y border-line bg-cream py-24">
        <div className="container-x">
          <SectionHeading eyebrow="Technology stack" title="What it is built with" />
          <Reveal className="mx-auto mt-12 max-w-4xl">
            <div className="overflow-x-auto rounded-[24px] border border-line bg-surface shadow-card">
              <table className="w-full min-w-[560px] text-left">
                <thead className="border-b border-line text-[13px] uppercase tracking-wider text-muted">
                  <tr>
                    <th scope="col" className="px-6 py-4 font-semibold">Layer</th>
                    <th scope="col" className="px-6 py-4 font-semibold">Technology</th>
                    <th scope="col" className="px-6 py-4 font-semibold">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {TECH_STACK.map((t) => (
                    <tr key={t.layer}>
                      <th scope="row" className="px-6 py-4 text-[15px] font-semibold">{t.layer}</th>
                      <td className="px-6 py-4 text-[15px]">{t.tech}</td>
                      <td className="px-6 py-4 text-[14px] text-ink-soft">{t.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Timeline */}
      <section id="timeline" className="container-x scroll-mt-24 py-24">
        <SectionHeading eyebrow="Project timeline" title="From idea to viva" />
        <ol className="relative mx-auto mt-14 max-w-3xl">
          <span className="absolute bottom-3 left-[19px] top-3 w-px bg-line-strong sm:left-1/2" aria-hidden />
          {TIMELINE.map((t, i) => (
            <Reveal key={t.title} delay={60}>
              <li className="relative mb-8 grid grid-cols-[40px_1fr] gap-5 sm:grid-cols-2 sm:gap-12">
                <span className="absolute left-[19px] top-1.5 z-10 flex size-[14px] -translate-x-1/2 items-center justify-center rounded-full border-[3px] border-bg bg-brand ring-1 ring-brand sm:left-1/2" aria-hidden />
                <div className={i % 2 === 0 ? 'col-start-2 sm:col-start-1 sm:text-right' : 'col-start-2'}>
                  <p className="text-[13px] font-semibold text-brand">Phase {i + 1}</p>
                  <p className="display text-[24px]">{t.title}</p>
                  <p className="text-[15px] text-ink-soft">{t.text}</p>
                </div>
              </li>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* References */}
      <section id="references" className="scroll-mt-24 border-t border-line bg-cream py-24">
        <div className="container-x max-w-4xl">
          <SectionHeading align="left" eyebrow="References" title="Standards and papers we built on" />
          <ol className="mt-10 space-y-3">
            {REFERENCES.map((r, i) => (
              <li key={r.text} className="flex gap-4 rounded-2xl border border-line bg-surface p-4 text-[15px]">
                <span className="font-mono text-[13px] font-semibold text-brand">[{i + 1}]</span>
                <span className="flex-1 text-ink-soft">
                  {r.text}
                  {r.href && (
                    <a href={r.href} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-0.5 font-medium text-ink underline-offset-4 hover:text-brand hover:underline">
                      Link <ArrowUpRight className="size-3.5" />
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <CtaBand
        title="Have a question for the team?"
        description="Bug reports, feedback and viva questions are all welcome."
        primary={{ label: 'Contact the team', to: '/contact' }}
        secondary={null}
      />
    </>
  )
}
