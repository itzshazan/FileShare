import { useEffect, useRef, useState } from 'react'

const chapters = {
  login: [
    ['Your space', 'Your rules'],
    ['See who has', 'access'],
    ['Revoke it', 'anytime'],
  ],
  signup: [
    ['Start with', 'one file'],
    ['Choose a', 'recipient'],
    ['Set a time', 'limit'],
  ],
}

type Player = ReturnType<typeof import('./accountScene').startAccountScene>

export function AuthStory({ route }: { route: string }) {
  const kind = route === '/register' ? 'signup' : 'login'
  const interactive = route === '/register' || route === '/login'
  const panel = useRef<HTMLElement>(null)
  const player = useRef<Player>(undefined)
  const [chapter, setChapter] = useState(0)
  const lines = chapters[kind][chapter]

  useEffect(() => {
    if (!interactive) return
    const element = panel.current!
    const canvas = element.querySelector('canvas')!
    let disposed = false
    function stop() {
      player.current?.dispose()
      player.current = undefined
      element.classList.remove('auth-live')
    }
    async function load() {
      try {
        const { startAccountScene } = await import('./accountScene')
        if (disposed || player.current) return
        player.current = startAccountScene(canvas, kind, setChapter)
        if (player.current) element.classList.add('auth-live')
      } catch {
        // Keep the illustrated still and headline available if WebGL cannot start.
        stop()
      }
    }
    void load()
    return () => {
      disposed = true
      stop()
    }
  }, [interactive, kind])

  return (
    <aside className={'auth-scene auth-' + kind + '-art'} ref={panel} aria-label="File sharing story">
      <img className="auth-landscape" src={'/home/' + kind + '.webp'} width="1122" height="1402" alt="" />
      {interactive && <canvas aria-hidden="true" />}
      <div className="auth-caption">
        <p key={chapter}>
          {lines[0]}
          {kind === 'login' && chapter === 0 && <span>.</span>}
          <br />
          {lines[1]}
          <span>.</span>
        </p>
      </div>
    </aside>
  )
}
