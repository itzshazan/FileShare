import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Link2, MessageCircleQuestion, Search, X } from 'lucide-react'
import { useDocumentTitle, useQueryParam } from '@/hooks'
import { FAQ_TABS, FAQS, type FaqCategory } from '@/lib/content'
import { Accordion } from '@/components/ui/Accordion'
import { Tabs } from '@/components/ui/Tabs'
import { LinkButton } from '@/components/ui/Button'
import { copyText } from '@/components/ui/Misc'
import { PageHero } from '@/components/marketing/Section'

export function FaqPage() {
  useDocumentTitle('FAQ')
  const location = useLocation()
  const [tabParam, setTab] = useQueryParam('tab', 'general')
  const [query, setQuery] = useState('')
  const hashId = location.hash.replace('#', '')
  const hashFaq = FAQS.find((f) => f.id === hashId)
  const tab = (FAQ_TABS.some((t) => t.id === tabParam) ? tabParam : 'general') as FaqCategory
  const [openId, setOpenId] = useState<string | null>(hashFaq?.id ?? null)

  // Deep link: /faq?tab=security#q-is-des-secure
  useEffect(() => {
    if (hashFaq) {
      if (hashFaq.category !== tab) setTab(hashFaq.category)
      setOpenId(hashFaq.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hashId])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q) return FAQS.filter((f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q))
    return FAQS.filter((f) => f.category === tab)
  }, [query, tab])

  const counts = Object.fromEntries(FAQ_TABS.map((t) => [t.id, FAQS.filter((f) => f.category === t.id).length]))

  return (
    <>
      <PageHero eyebrow="Help" title="Frequently asked questions" description="Everything about encryption, sharing and your account. Can’t find it? The team is one message away.">
        <div className="relative mx-auto max-w-xl">
          <Search className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search questions…"
            aria-label="Search questions"
            className="h-14 w-full rounded-full border border-line-strong bg-surface pl-14 pr-12 text-[16px] shadow-card outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/12"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:text-ink" aria-label="Clear search">
              <X className="size-4" />
            </button>
          )}
        </div>
      </PageHero>

      <section className="container-x max-w-3xl py-16 sm:py-20">
        {!query && (
          <Tabs
            tabs={FAQ_TABS.map((t) => ({ ...t, count: counts[t.id] }))}
            value={tab}
            onChange={(id) => {
              setTab(id)
              setOpenId(null)
            }}
            label="FAQ categories"
            variant="pill"
            idPrefix="faq"
            className="mx-auto mb-10"
          />
        )}
        {query && (
          <p className="mb-6 text-[15px] text-muted" aria-live="polite">
            {results.length} result{results.length === 1 ? '' : 's'} for “{query}”
          </p>
        )}

        <div role={query ? undefined : 'tabpanel'} id={query ? undefined : 'faq-panel'}>
          {results.length ? (
            <Accordion
              items={results.map((f) => ({
                id: f.id,
                question: f.q,
                answer: <p>{f.a}</p>,
                extra: (
                  <button
                    type="button"
                    onClick={() => copyText(`${window.location.origin}/faq?tab=${f.category}#${f.id}`)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[13px] font-medium text-muted transition-colors hover:border-ink/30 hover:text-ink"
                  >
                    <Link2 className="size-3.5" /> Copy link
                  </button>
                ),
              }))}
              openId={openId}
              onToggle={(id) => {
                setOpenId(id)
                if (id) history.replaceState(null, '', `${location.pathname}${location.search}#${id}`)
              }}
            />
          ) : (
            <div className="rounded-[24px] border border-dashed border-line-strong bg-cream p-10 text-center">
              <p className="text-[17px] font-semibold">No results.</p>
              <p className="mt-1 text-ink-soft">
                Try a different word, or{' '}
                <Link to="/contact" className="font-semibold text-brand hover:underline">
                  contact us
                </Link>
                .
              </p>
            </div>
          )}
        </div>

        <div className="mt-16 flex flex-col items-center gap-5 rounded-[28px] bg-cream p-10 text-center sm:flex-row sm:text-left">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand text-white">
            <MessageCircleQuestion className="size-7" />
          </span>
          <div className="flex-1">
            <h2 className="display text-[28px]">Still have questions?</h2>
            <p className="text-ink-soft">Contact our team for help. We reply within 2 working days.</p>
          </div>
          <LinkButton to="/contact" variant="dark">
            Contact us
          </LinkButton>
        </div>
      </section>
    </>
  )
}
