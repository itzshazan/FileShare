import { useState } from 'react'
import { ArrowRight, Check, Sparkles } from 'lucide-react'
import { useAuth } from '@/auth/AuthContext'
import { useDocumentTitle } from '@/hooks'
import { FAQS, HOME_FAQ_IDS } from '@/lib/content'
import { LinkButton } from '@/components/ui/Button'
import { Accordion } from '@/components/ui/Accordion'
import { HeroVisual } from '@/components/marketing/HeroVisual'
import { FeatureBento } from '@/components/marketing/FeatureBento'
import { CtaBand, Reveal, SectionHeading } from '@/components/marketing/Section'
import { ArrowLink, SecurityModelSplit, StatsBand, StepsSection, TeamGrid, TechStrip, TrustStrip, UseCases } from '@/components/marketing/Blocks'

export function HomePage() {
  useDocumentTitle('SecureShare · Encrypted file sharing', true)
  const { status } = useAuth()
  const authed = status === 'authenticated'
  const [openFaq, setOpenFaq] = useState<string | null>(HOME_FAQ_IDS[0]!)
  const faqs = HOME_FAQ_IDS.map((id) => FAQS.find((f) => f.id === id)!).map((f) => ({ id: `home-${f.id}`, question: f.q, answer: f.a }))

  return (
    <>
      {/* 1 · Hero */}
      <section className="relative overflow-hidden bg-cream">
        <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_70%_30%,black_10%,transparent_65%)]" aria-hidden />
        <div className="container-x relative grid items-center gap-16 pb-24 pt-16 lg:grid-cols-[1.05fr_1fr] lg:pb-32 lg:pt-24 [&>*]:min-w-0">
          <div>
            <p className="inline-flex animate-fade-up items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13.5px] font-medium text-ink-soft shadow-card">
              <Sparkles className="size-4 text-brand" /> Network Security Project · 2026
            </p>
            <h1 className="display mt-7 animate-fade-up text-[56px] [animation-delay:60ms] sm:text-[72px] lg:text-[80px]">
              Share files.
              <br />
              <span className="relative inline-block italic text-brand">
                Not secrets.
                <svg viewBox="0 0 300 14" className="absolute -bottom-2 left-0 w-full text-apricot" preserveAspectRatio="none" aria-hidden>
                  <path d="M2 10 C 80 2, 200 2, 298 8" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
                </svg>
              </span>
            </h1>
            <p className="mt-8 max-w-xl animate-fade-up text-[19px] leading-relaxed text-ink-soft [animation-delay:120ms] sm:text-[20px]">
              Every file is encrypted with <strong className="font-semibold text-ink">DES-CBC</strong>, its key locked with{' '}
              <strong className="font-semibold text-ink">RSA-2048</strong>, and every download verified with{' '}
              <strong className="font-semibold text-ink">HMAC-SHA-256</strong>.
            </p>
            <div className="mt-10 flex animate-fade-up flex-col gap-3 [animation-delay:180ms] sm:flex-row">
              {authed ? (
                <LinkButton to="/app/dashboard" size="lg" iconRight={<ArrowRight className="size-[18px]" />}>
                  Open dashboard
                </LinkButton>
              ) : (
                <LinkButton to="/register" size="lg" iconRight={<ArrowRight className="size-[18px]" />}>
                  Get started free
                </LinkButton>
              )}
              <LinkButton to="/how-it-works" size="lg" variant="secondary">
                See how it works
              </LinkButton>
            </div>
            <ul className="mt-8 flex animate-fade-up flex-wrap gap-x-6 gap-y-2 text-[14.5px] text-ink-soft [animation-delay:240ms]">
              {['Free for students', '500 MB encrypted storage', 'Full audit trail'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-4 text-success" strokeWidth={3} /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="animate-fade-up [animation-delay:200ms]">
            <HeroVisual />
          </div>
        </div>
      </section>

      {/* 2 · Trust strip */}
      <TrustStrip />

      {/* 3 · Features bento */}
      <section className="container-x py-24 sm:py-32">
        <SectionHeading
          eyebrow="Features"
          title={
            <>
              Security you can <span className="italic text-brand">see</span>, not just trust
            </>
          }
          description="Six building blocks that keep a file private from the moment you upload it to the moment someone downloads it."
        />
        <div className="mt-16">
          <FeatureBento />
        </div>
      </section>

      {/* 4 · How it works */}
      <section className="border-y border-line bg-cream py-24 sm:py-32">
        <div className="container-x">
          <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
            <SectionHeading
              align="left"
              eyebrow="How it works"
              title="From upload to verified download in four steps"
              description="Keys are generated per file, wrapped immediately and never shown, not even to you."
            />
            <Reveal>
              <LinkButton to="/how-it-works" variant="dark" iconRight={<ArrowRight className="size-4" />}>
                Explore the full flow
              </LinkButton>
            </Reveal>
          </div>
          <div className="mt-14">
            <StepsSection />
          </div>
        </div>
      </section>

      {/* 5 · Security model */}
      <section className="container-x py-24 sm:py-32">
        <SectionHeading
          eyebrow="Security model"
          title="Steal the database. Get nothing."
          description="Ciphertext, wrapped keys and Argon2 hashes are useless without the RSA private key, which never lives in Supabase."
          action={<ArrowLink to="/how-it-works#security-model">Read the security model</ArrowLink>}
        />
        <div className="mt-14">
          <SecurityModelSplit />
        </div>
        <div className="mt-5">
          <StatsBand />
        </div>
      </section>

      {/* 6 · Use cases */}
      <section className="border-t border-line bg-cream py-24 sm:py-32">
        <div className="container-x">
          <SectionHeading eyebrow="Use cases" title="Made for people who share sensitive work" />
          <div className="mt-14">
            <UseCases />
          </div>
        </div>
      </section>

      {/* 7 · Tech stack */}
      <section className="border-y border-line py-14">
        <p className="mb-7 text-center text-[14px] font-medium text-muted">Built with a modern, open-source stack</p>
        <TechStrip />
      </section>

      {/* 8 · Team */}
      <section className="container-x py-24 sm:py-32">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <SectionHeading align="left" eyebrow="The team" title="Built by three B.Tech students" description="Manav Rachna University, Faridabad · Network Security, 2026." />
          <Reveal>
            <ArrowLink to="/about#team">Meet the team</ArrowLink>
          </Reveal>
        </div>
        <div className="mt-12">
          <TeamGrid />
        </div>
      </section>

      {/* 9 · FAQ preview */}
      <section className="border-t border-line bg-cream py-24 sm:py-32">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.4fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading align="left" eyebrow="FAQ" title="Questions, answered honestly" description="Including the ones about DES. We would rather tell you the limits up front." />
            <Reveal className="mt-8 flex flex-wrap gap-3">
              <LinkButton to="/faq" variant="dark">
                View all FAQs
              </LinkButton>
              <LinkButton to="/contact" variant="secondary">
                Ask the team
              </LinkButton>
            </Reveal>
          </div>
          <Reveal>
            <Accordion items={faqs} openId={openFaq} onToggle={setOpenFaq} />
          </Reveal>
        </div>
      </section>

      {/* 10 · Final CTA */}
      <CtaBand />
    </>
  )
}
