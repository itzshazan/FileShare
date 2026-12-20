import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUp, ArrowUpRight, Menu, Minus, Plus, Upload, X } from 'lucide-react'
import { useAuth } from '@/auth/AuthContext'
import { useClickOutside, useDocumentTitle } from '@/hooks'
import { LogoMark } from '@/components/ui/Logo'
import { FAQS } from '@/lib/content'
import { TEAM } from '@/lib/constants'
import { Postcard } from './story/Postcard'
import { Sharing } from './story/Sharing'
import { scenes, useStory, type Jump } from './story/useStory'
import './story/home.css'

const menu = [
  ['Features', 2],
  ['How it works', 1],
  ['About', 3],
  ['FAQ', 6],
  ['Contact', 4],
] as const

const questions = [
  ['How much storage do I get?', 'Each free account includes 500 MB of storage.'],
  [
    'Who can open my files?',
    FAQS.find((f) => f.id === 'q-who-can-i-share-with')?.a ?? 'You choose which registered users can access each file.',
  ],
  ['Can I set an expiry date?', 'Yes. Choose a duration or a custom date and time when sharing a file.'],
  [
    'Can I revoke access after sharing?',
    'Yes. Open Shared by me and revoke access. This cannot remove copies already downloaded.',
  ],
  ['How do I report a problem?', 'Choose Bug report on the contact form and tell us what happened.'],
]

function Wordmark({ onClick, intro }: { onClick: () => void; intro?: boolean }) {
  return (
    <button type="button" className="ss-wordmark" onClick={onClick} data-intro-logo={intro || undefined}>
      <LogoMark />
      SecureShare
    </button>
  )
}

function About() {
  return (
    <div className="ss-team">
      <h2 id="about-title">
        Behind the folder<span>.</span>
      </h2>
      <p>We’re three students at Manav Rachna University building a simpler way to share files.</p>
      <div className="ss-badges">
        {TEAM.map((member) => (
          <article key={member.name}>
            {member.portrait ? (
              <img className="ss-picture" src={member.portrait} alt={member.name} loading="lazy" />
            ) : (
              <div className="ss-picture ss-illustration" />
            )}
            <h3>{member.name}</h3>
            <p>{member.role.replace('Crypto &', 'Cryptography &')}</p>
          </article>
        ))}
      </div>
    </div>
  )
}

function Questions({ jump }: { jump: Jump }) {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section className="ss-questions" id="faq" tabIndex={-1} aria-label="Common questions">
      <div>
        <small>FAQ</small>
        <h2>
          Common
          <br />
          questions<span>.</span>
        </h2>
        <img src="/home/faq.webp" width="1402" height="1122" alt="" loading="lazy" />
      </div>
      <div>
        {questions.map(([q, answer], i) => {
          const expanded = open === i
          return (
            <div className="ss-question" key={q}>
              <button onClick={() => setOpen(expanded ? null : i)} aria-expanded={expanded} aria-controls={'faq-' + i}>
                {q}
                {expanded ? <Minus /> : <Plus />}
              </button>
              <p id={'faq-' + i} hidden={!expanded}>
                {answer} {i === 4 && (
                  <a
                    href="/"
                    onClick={(e) => {
                      e.preventDefault()
                      jump(4)
                    }}
                  >
                    Contact us
                  </a>
                )}
              </p>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function StoryFooter({ jump }: { jump: Jump }) {
  return (
    <footer className="ss-footer">
      <div className="ss-footer-main">
        <div>
          <Wordmark onClick={() => jump(0)} />
          <p>
            A student project at
            <br />
            Manav Rachna University
          </p>
        </div>
        <nav aria-label="Explore">
          <h3>Explore</h3>
          <button onClick={() => jump(2)}>Features</button>
          <button onClick={() => jump(1)}>How it works</button>
          <button onClick={() => jump(6)}>FAQ</button>
        </nav>
        <nav aria-label="Project">
          <h3>Project</h3>
          <button onClick={() => jump(3)}>About</button>
          <button onClick={() => jump(4)}>Contact</button>
        </nav>
        <nav aria-label="Legal">
          <h3>Legal</h3>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
        <button className="ss-top" onClick={() => jump(0)} aria-label="Back to top">
          <ArrowUp aria-hidden />
          <span>Back to top</span>
        </button>
      </div>
      <div className="ss-credits">
        <p>© {new Date().getFullYear()} SecureShare</p>
        <p>Built by {new Intl.ListFormat('en-GB').format(TEAM.map((member) => member.name))}</p>
      </div>
    </footer>
  )
}

function Scene({ i, children }: { i: number; children: ReactNode }) {
  return (
    <section className={'ss-view ss-s' + i} id={scenes[i]} tabIndex={-1} aria-labelledby={scenes[i] + '-title'}>
      <img
        className="ss-still"
        alt=""
        src={'/home/' + ['hero', 'lock', 'share', 'about', 'post', 'final'][i] + '.webp'}
        loading={i === 0 ? 'eager' : 'lazy'}
      />
      {children}
    </section>
  )
}

export function HomePage() {
  useDocumentTitle('SecureShare — Encrypted file sharing', true)
  const { status } = useAuth()
  const user = status === 'authenticated'
  const enter = user ? '/app/dashboard' : '/register'
  const { root, active, jump } = useStory()
  const [expanded, setExpanded] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const header = useClickOutside<HTMLElement>(expanded, () => setExpanded(false))
  const go = (id: number) => {
    setExpanded(false)
    jump(id)
  }
  return (
    <div ref={root} className="ss-home" data-active={active}>
      <button className="ss-skip" onClick={() => go(0)}>
        Skip to content
      </button>
      <button className="ss-skip" onClick={() => go(6)}>
        Skip to common questions
      </button>
      <header
        className="ss-nav"
        ref={header}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && expanded) {
            setExpanded(false)
            toggle.current?.focus()
          }
        }}
      >
        <Wordmark intro onClick={() => go(0)} />
        <button
          ref={toggle}
          className="ss-hamburger"
          aria-label="Menu"
          aria-controls="story-nav"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X /> : <Menu />}
        </button>
        <nav id="story-nav" aria-label="Homepage" className={expanded ? 'ss-expanded' : ''}>
          {menu.map(([label, id]) => (
            <button key={label} onClick={() => go(id)} aria-current={active === id ? 'location' : undefined}>
              {label}
            </button>
          ))}
          {!user && (
            <Link className="ss-mobile-login" to="/login">
              Log in
            </Link>
          )}
        </nav>
        <div>
          {!user && (
            <Link className="ss-login" to="/login">
              Log in
            </Link>
          )}
          <Link to={enter} className="ss-join">
            {user ? 'Open dashboard' : 'Get started'} <ArrowUpRight />
          </Link>
        </div>
      </header>
      <main id="main">
        <div className="ss-scroll">
          <div className="ss-stage">
            <div className="ss-night" />
            <div className="ss-sea" />
            <div className="ss-shadow" />
            <canvas className="ss-canvas" aria-hidden="true" />
            <div className="ss-portal" />
            <Scene i={0}>
              <div className="ss-copy">
                <h1 id="start-title">
                  Share files<span>.</span>
                  <br />
                  Keep control<span>.</span>
                </h1>
                <p>Choose who can open your files and when their access expires.</p>
                <div className="ss-actions">
                  <Link to={enter} className="ss-button">
                    <Upload />
                    {user ? 'Open dashboard' : 'Start sharing'}
                  </Link>
                  <button onClick={() => jump(1)}>
                    How it works <ArrowDownRight />
                  </button>
                </div>
              </div>
            </Scene>
            <Scene i={1}>
              <div className="ss-copy">
                <small>File encryption</small>
                <h2 id="encryption-title">
                  Locked on
                  <br />
                  upload<span>.</span>
                </h2>
                <p>SecureShare encrypts each file before it goes into storage.</p>
                <Link to="/how-it-works" className="ss-text">
                  See how it works <ArrowUpRight />
                </Link>
              </div>
            </Scene>
            <Scene i={2}>
              <div className="ss-copy">
                <small>Sharing controls</small>
                <h2 id="sharing-title">
                  You choose
                  <br />
                  who gets in<span>.</span>
                </h2>
                <p>Set a time limit or revoke access whenever you want.</p>
                <button
                  className="ss-text"
                  onClick={() => {
                    const demo = root.current?.querySelector('.ss-demo')
                    demo?.querySelector<HTMLElement>('select:enabled,button')?.focus({ preventScroll: true })
                    if (demo && demo.getBoundingClientRect().bottom > innerHeight) demo.scrollIntoView({ block: 'center' })
                  }}
                >
                  <svg viewBox="0 0 64 30" width="56" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M1 2Q22 24 60 20M51 12L61 20L50 28" />
                  </svg>
                  Try the controls
                </button>
              </div>
              <Sharing />
            </Scene>
            <Scene i={3}>
              <About />
            </Scene>
            <Scene i={4}>
              <Postcard />
            </Scene>
            <Scene i={5}>
              <div className="ss-copy">
                <h2 id="finale-title">
                  Send your
                  <br />
                  first file<span>.</span>
                </h2>
                <p>Start free with 500 MB of storage.</p>
                <div className="ss-actions">
                  <Link className="ss-button" to={enter}>
                    {user ? 'Open dashboard' : 'Create free account'} <ArrowUpRight />
                  </Link>
                  {!user && (
                    <Link to="/login">
                      <u>Log in</u>
                    </Link>
                  )}
                </div>
              </div>
            </Scene>
          </div>
        </div>
        <Questions jump={jump} />
      </main>
      <StoryFooter jump={jump} />
    </div>
  )
}
