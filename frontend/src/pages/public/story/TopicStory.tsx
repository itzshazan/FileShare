import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Blocks,
  CircleCheckBig,
  Cog,
  FileImage,
  Fingerprint,
  KeyRound,
  LockKeyhole,
  PackageCheck,
  ScanSearch,
  ShieldCheck,
  Split,
  TicketCheck,
  Vault,
  type LucideIcon,
} from 'lucide-react'
import './topic-story.css'

type Moment = { icon: LucideIcon; title: string; detail: string }
type Topic = {
  alt: string
  moments: [Moment, Moment, Moment]
}

const stories = {
  upload: {
    alt: 'A photo of the seaside arch, an orange padlock and a storage vault.',
    moments: [
      {
        icon: FileImage,
        title: 'Choose your photo',
        detail: 'When you upload Arch.jpg, the server saves a digital fingerprint of the original photo.',
      },
      {
        icon: LockKeyhole,
        title: 'Lock it up',
        detail: 'A fresh key scrambles the photo. A separate key creates a seal that can reveal changes.',
      },
      {
        icon: Vault,
        title: 'Store it safely',
        detail: 'Storage holds the scrambled photo. The database keeps its fingerprint, seal and protected keys.',
      },
    ],
  },
  download: {
    alt: 'An access pass at a gate, a letter under inspection and the photo in a delivery tray.',
    moments: [
      {
        icon: TicketCheck,
        title: 'Check Aditi’s pass',
        detail:
          'Aditi clicks Download. The server checks that she can still save a copy and that her access hasn’t expired.',
      },
      {
        icon: ScanSearch,
        title: 'Inspect the seal',
        detail:
          'The server checks the encrypted photo for changes. A broken seal stops the download before the photo is opened.',
      },
      {
        icon: FileImage,
        title: 'Deliver the original',
        detail: 'The server unlocks the photo. If its fingerprint matches the original, Aditi gets Arch.jpg.',
      },
    ],
  },
  keys: {
    alt: 'Two small keys, a locked orange case and a larger key kept beside a separate vault.',
    moments: [
      {
        icon: KeyRound,
        title: 'Two keys, two jobs',
        detail: 'Each photo gets two keys. One scrambles the image. The other makes a seal to detect changes.',
      },
      {
        icon: PackageCheck,
        title: 'Lock the keys together',
        detail: 'The server’s public key acts like a lockbox. It protects both file keys before they go into the database.',
      },
      {
        icon: Vault,
        title: 'Keep the private key apart',
        detail: 'Only the matching private key opens that box. The server keeps it outside the database.',
      },
    ],
  },
  integrity: {
    alt: 'A sealed envelope, a magnifying glass inspecting the seal and a check mark on a shield.',
    moments: [
      {
        icon: ShieldCheck,
        title: 'Seal the envelope',
        detail: 'Imagine the encrypted photo in an envelope. The server adds a digital seal called an HMAC tag.',
      },
      {
        icon: Fingerprint,
        title: 'Look for a change',
        detail: 'The server uses the same secret key to make a new tag from the stored data. It compares the two tags.',
      },
      {
        icon: CircleCheckBig,
        title: 'Check before opening',
        detail: 'Different tags block the download. If they match, the server opens the photo and checks its fingerprint.',
      },
    ],
  },
  des: {
    alt: 'A photo divided into tiles, a glass machine with interlocking gears and a cluster of mixed blocks.',
    moments: [
      {
        icon: Split,
        title: 'Divide the photo',
        detail: 'Think of a print cut into tiles. The server pads the photo’s data and splits it into equal blocks.',
      },
      {
        icon: Cog,
        title: 'Mix each block',
        detail: 'A fresh starting value changes the first block. DES then mixes the data with the file key over 16 rounds.',
      },
      {
        icon: Blocks,
        title: 'Link the blocks',
        detail: 'Each encrypted block helps shape the next one. This chain is called CBC.',
      },
    ],
  },
} satisfies Record<string, Topic>

export type StoryTopic = keyof typeof stories
type Flight = ReturnType<typeof import('./topicFlight').createFlight>

export function TopicStory({ topic }: { topic: StoryTopic }) {
  const { alt, moments } = stories[topic]
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const flight = useRef<Flight>(undefined)
  const [active, setActive] = useState(0)
  // Object centres within each wide illustration, shared by the spotlight and the plane.
  const position = 0.18 + active * 0.32
  const destination = useRef(position)
  const [manual, setManual] = useState(false)
  const [visible, setVisible] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let inView = false
    const update = () => setVisible(inView && !document.hidden)
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.intersectionRatio >= 0.35
        update()
      },
      { threshold: [0, 0.35] },
    )
    observer.observe(frame.current!)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  // Keep timing independent of WebGL so the captions work even on a low-power device.
  const animated = visible && ready
  useEffect(() => {
    if (!animated || manual || active === moments.length - 1) return
    const timer = window.setTimeout(() => setActive(active + 1), 5300)
    return () => clearTimeout(timer)
  }, [animated, manual, active, moments.length])

  useEffect(() => {
    if (!animated) return
    let cancelled = false
    const surface = canvas.current!
    void import('./topicFlight')
      .then(({ createFlight }) => {
        if (cancelled) return
        flight.current = createFlight(surface, destination.current)
      })
      .catch(() => {
        /* Keep the generated illustration and interactive text available. */
      })
    return () => {
      cancelled = true
      flight.current?.dispose()
      flight.current = undefined
    }
  }, [animated])
  useEffect(() => {
    destination.current = position
    flight.current?.move(position)
  }, [position])

  function select(index: number) {
    setManual(true)
    setActive(index)
  }

  return (
    <div className="topic-story" style={{ '--stop': position * 100 + '%' } as CSSProperties}>
      <div className="topic-art" ref={frame} data-stop={active}>
        <img
          width="1672"
          height="941"
          src={'/guide/' + topic + '.webp'}
          alt={alt}
          loading="lazy"
          onLoad={() => setReady(true)}
        />
        <div className="topic-light" aria-hidden="true" />
        {animated && <canvas aria-hidden="true" ref={canvas} />}
        <div className="topic-zones">
          {moments.map(({ title }, i) => (
            <button
              type="button"
              key={title}
              tabIndex={-1}
              aria-label={'Show ' + title}
              aria-pressed={active === i}
              onClick={() => select(i)}
            />
          ))}
        </div>
        {(manual || active === moments.length - 1) && (
          <button
            type="button"
            className="topic-replay"
            onClick={() => {
              setManual(false)
              setActive(0)
            }}
          >
            Replay story
          </button>
        )}
      </div>
      <ol className="topic-notes">
        {moments.map(({ title, detail, icon: Icon }, i) => (
          <li key={title}>
            <button type="button" aria-pressed={active === i} onClick={() => select(i)}>
              <span className="topic-icon">
                <Icon aria-hidden="true" />
              </span>
              <span>
                <strong>{title}</strong>
                <span>{detail}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
