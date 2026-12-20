import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'

// A regular document scroll drives the hinged folder. Text and links work without WebGL.
function usePhotoJourney() {
  const story = useRef<HTMLElement>(null)
  useEffect(() => {
    const section = story.current!
    const art = section.querySelector('figure')!
    const canvas = art.querySelector('canvas')!
    const photo = art.querySelector<HTMLImageElement>('.journey-photo')!
    const chapters = [...section.querySelectorAll<HTMLElement>('article')]
    let model: ReturnType<typeof import('./folder').createFolder> | undefined
    let visible = false,
      disposed = false,
      frame = 0
    const stop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }
    let step = 0
    function measure() {
      if (!visible || !model) return
      if (getComputedStyle(art).position !== 'sticky') {
        step = 0
        return
      }
      // Measure the actual centres, including any text wrapping or zoom.
      const middle = art.getBoundingClientRect().top + art.clientHeight / 2
      const centres = chapters.map((item) => {
        const rect = item.getBoundingClientRect()
        return rect.top + rect.height / 2
      })
      const i = middle < centres[1] ? 0 : 1
      const t = (middle - centres[i]) / Math.max(1, centres[i + 1] - centres[i])
      step = Math.max(0, Math.min(2, i + t))
    }
    function draw(now: number) {
      frame = 0
      if (!model || !visible || document.hidden) return
      model.drawJourney(step, now / 1000)
      if (!art.classList.contains('journey-live')) art.classList.add('journey-live')
      run()
    }
    function run() {
      if (!frame && visible && model && !document.hidden) frame = requestAnimationFrame(draw)
    }
    function resize() {
      if (art.clientHeight && art.clientWidth) model?.resize(art.clientWidth, art.clientHeight)
      measure()
      run()
    }
    function release() {
      stop()
      art.classList.remove('journey-live')
      model?.dispose()
      model = undefined
    }
    async function load() {
      try {
        const [{ createFolder }] = await Promise.all([import('./folder'), photo.decode()])
        if (
          disposed ||
          model ||
          !canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
        )
          return
        model = createFolder(canvas, photo)
        resize()
      } catch {
        release()
      }
    }
    const bounds = new ResizeObserver(resize)
    bounds.observe(art)
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      measure()
      if (visible) run()
      else stop()
    })
    observer.observe(art)
    window.addEventListener('scroll', measure, { passive: true })
    document.addEventListener('visibilitychange', run)
    canvas.addEventListener('webglcontextlost', release)
    canvas.addEventListener('webglcontextrestored', load)
    void load()
    return () => {
      disposed = true
      bounds.disconnect()
      observer.disconnect()
      window.removeEventListener('scroll', measure)
      document.removeEventListener('visibilitychange', run)
      canvas.removeEventListener('webglcontextlost', release)
      canvas.removeEventListener('webglcontextrestored', load)
      release()
    }
  }, [])
  return story
}

export function PhotoJourney() {
  const story = usePhotoJourney()
  return (
    <section className="journey" ref={story} aria-label="The journey of Arch.jpg">
      <article>
        <span className="guide-label">How it works</span>
        <h1>
          One photo<span>.</span>
          <br />
          One friend<span>.</span>
        </h1>
        <p>
          You took a photo by the sea. Aditi needs it for your project. What happens to <strong>Arch.jpg</strong> between
          your upload and her download?
        </p>
        <div className="guide-actions">
          <Link className="guide-button" to="#sharing-the-photo">
            Follow the photo
          </Link>
          <Link to="#technical-guide">Technical guide</Link>
        </div>
      </article>
      <figure aria-hidden="true">
        <img className="journey-still" src="/home/share.webp" alt="" />
        <img hidden className="journey-photo" src="/home/arch.webp" alt="" />
        <canvas />
      </figure>
      <article id="sharing-the-photo">
        <span className="guide-label">Upload &amp; sharing</span>
        <h2>
          You decide who gets a copy<span>.</span>
        </h2>
        <p>
          As you upload, the server takes a digital fingerprint of the photo, encrypts it with a fresh key and stores the
          encrypted file.
        </p>
        <p>
          You give Aditi download access for one day. You can revoke it sooner. Copies she’s already saved stay with her.
        </p>
        <div className="guide-actions">
          <Link className="guide-button" to="#opening-the-photo">
            See what Aditi gets
          </Link>
          <Link to="?tab=keys">Where are the keys?</Link>
        </div>
      </article>
      <article id="opening-the-photo">
        <span className="guide-label">Verified download</span>
        <h2>
          Same sky.
          <br />
          Same photo<span>.</span>
        </h2>
        <p>
          When Aditi clicks Download, the server checks her permission and verifies the encrypted file before opening it.
        </p>
        <p>
          It compares the decrypted photo with the original fingerprint. A match lets Aditi download Arch.jpg. If a check
          fails, the transfer stops.
        </p>
        <div className="guide-actions">
          <Link className="guide-button" to="?tab=integrity">
            Try the integrity check
          </Link>
          <Link to="?tab=download">Download flow</Link>
        </div>
      </article>
    </section>
  )
}
