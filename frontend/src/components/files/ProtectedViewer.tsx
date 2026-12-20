import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useQuery } from '@tanstack/react-query'
import { EyeOff, FileLock2, Loader2, Printer, ScanEye } from 'lucide-react'
import { toast } from 'sonner'
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { filesApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import type { FileItem } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { Card, EmptyState, ErrorState } from '@/components/ui/Misc'
import { fileKind } from '@/lib/fileIcons'
import { formatDateTime } from '@/lib/format'

/*
 * The protected viewer lets a "View only" recipient read a file without being handed a copy.
 *
 * A web page cannot stop screenshots completely: the operating system takes them, and a phone camera
 * needs no software at all. So the viewer does what a page can do:
 *  - images and PDF pages are drawn on canvases with the viewer's name, e-mail and the time stamped
 *    into the pixels, so any screenshot or photo that gets through still says who leaked it;
 *  - the content is covered the moment a screenshot shortcut starts (Win/Cmd, Print Screen, Ctrl+Shift),
 *    while the window is in the background, and when printing;
 *  - saving, printing, copying, dragging and the right-click menu are turned off.
 */

type Kind = 'image' | 'pdf' | 'text' | 'csv'
const KINDS: Record<string, Kind> = { '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.pdf': 'pdf', '.txt': 'text', '.csv': 'csv' }

export function previewKind(name: string): Kind | null {
  const dot = name.lastIndexOf('.')
  return dot < 0 ? null : (KINDS[name.slice(dot).toLowerCase()] ?? null)
}

/* ------------------------------------------------------------------ watermark */

const MARK_FONT = '"Figtree Variable", Figtree, Arial, sans-serif'
const MARK_ANGLE = -0.36 // about 20 degrees

/** One tile of the repeating diagonal watermark, drawn at `scale` canvas pixels per CSS pixel. */
function markTile(text: string, scale: number) {
  const size = 13 * scale
  const font = `600 ${size}px ${MARK_FONT}`
  const probe = document.createElement('canvas').getContext('2d')!
  probe.font = font
  const width = probe.measureText(text).width
  const tile = document.createElement('canvas')
  tile.width = Math.ceil(width * Math.cos(MARK_ANGLE) + 90 * scale)
  tile.height = Math.ceil(width * Math.abs(Math.sin(MARK_ANGLE)) + 64 * scale)
  const ctx = tile.getContext('2d')!
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.translate(tile.width / 2, tile.height / 2)
  ctx.rotate(MARK_ANGLE)
  // A light outline under a dark fill keeps the mark readable on both light and dark content.
  ctx.lineWidth = Math.max(1, size / 6)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)'
  ctx.fillStyle = 'rgba(17, 14, 12, 0.2)'
  ctx.strokeText(text, 0, 0)
  ctx.fillText(text, 0, 0)
  return tile
}

/** Burn the watermark into a canvas, sized for how large the canvas is shown. */
function stamp(canvas: HTMLCanvasElement, text: string) {
  const ctx = canvas.getContext('2d')!
  const shown = canvas.getBoundingClientRect().width || canvas.width
  const pattern = ctx.createPattern(markTile(text, canvas.width / shown), 'repeat')
  if (!pattern) return
  ctx.save()
  ctx.fillStyle = pattern
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.restore()
}

const fontsReady = () => document.fonts?.load(`600 13px ${MARK_FONT}`).catch(() => undefined)

/* ------------------------------------------------------------------ screen guard */

type Cover = 'away' | 'capture' | 'print'

/**
 * Covers the viewer (data-shield on `ref`) whenever its content could be captured or saved. The cover is
 * switched on the DOM node directly, so it is painted in the very next frame: pressing Win or Cmd, the
 * first key of every system screenshot shortcut, hides the file before the shortcut completes.
 */
function useScreenGuard(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const active = new Set<Cover>()
    let release = 0
    const sync = () => {
      if (active.size === 0) delete node.dataset.shield
      else node.dataset.shield = active.has('capture') ? 'capture' : active.has('print') ? 'print' : 'away'
    }
    const on = (c: Cover) => {
      active.add(c)
      sync()
    }
    const off = (c: Cover) => {
      active.delete(c)
      sync()
    }
    /** Cover for a screenshot shortcut, lifted `ms` after the last related key event. */
    const capture = (ms: number) => {
      on('capture')
      window.clearTimeout(release)
      release = window.setTimeout(() => off('capture'), ms)
    }

    const away = () => on('away')
    const back = () => {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return
      off('away')
      if (active.has('capture')) capture(700) // the key-up went to the screenshot tool, not to us
    }
    const visibility = () => (document.hidden ? away() : back())
    const keydown = (e: KeyboardEvent) => {
      if (e.key === 'Meta' || e.key === 'OS' || e.key === 'PrintScreen' || (e.shiftKey && (e.ctrlKey || e.metaKey))) capture(3000)
      if ((e.ctrlKey || e.metaKey) && /^[sp]$/i.test(e.key)) {
        e.preventDefault()
        toast.info('Saving and printing are turned off for view-only files.')
      }
    }
    const keyup = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        capture(2500)
        // Windows copies a Print Screen to the clipboard: replace it while we still have focus.
        void navigator.clipboard?.writeText('Screenshots of view-only SecureShare files are turned off.').catch(() => undefined)
      } else if (active.has('capture')) capture(900)
    }
    const printing = () => on('print')
    const printed = () => off('print')
    const block = (e: Event) => e.preventDefault()
    const blocked = ['contextmenu', 'dragstart', 'copy', 'cut', 'selectstart'] as const

    window.addEventListener('blur', away)
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('keydown', keydown, true)
    window.addEventListener('keyup', keyup, true)
    window.addEventListener('beforeprint', printing)
    window.addEventListener('afterprint', printed)
    blocked.forEach((type) => node.addEventListener(type, block))
    if (!document.hasFocus()) away()
    return () => {
      window.clearTimeout(release)
      window.removeEventListener('blur', away)
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('keydown', keydown, true)
      window.removeEventListener('keyup', keyup, true)
      window.removeEventListener('beforeprint', printing)
      window.removeEventListener('afterprint', printed)
      blocked.forEach((type) => node.removeEventListener(type, block))
    }
  }, [ref])
}

/* ------------------------------------------------------------------ viewer */

export function ProtectedViewer({ file }: { file: FileItem }) {
  const { user } = useAuth()
  const kind = previewKind(file.original_name)
  const guard = useRef<HTMLDivElement>(null)
  const [openedAt] = useState(() => new Date().toISOString())
  const mark = `${user?.full_name ?? 'Viewer'} · ${user?.email ?? ''} · ${formatDateTime(openedAt)}`
  // Each opening fetches (and audits) a fresh copy; nothing decrypted outlives the page.
  const content = useQuery({ queryKey: ['file-view', file.id], queryFn: () => filesApi.view(file.id), enabled: kind !== null, staleTime: Infinity, gcTime: 0, retry: false })
  useScreenGuard(guard)

  if (kind === null) {
    return (
      <Card>
        <EmptyState
          icon={<FileLock2 />}
          title="No preview for this file type"
          description={`${fileKind(file.original_name).label} files can’t be shown in the protected viewer. You have view-only access, so ask ${file.owner_name} for download access to open it.`}
          className="py-10"
        />
      </Card>
    )
  }

  return (
    <Card
      title="Protected view"
      description="Stamped with your name. Saving, printing, copying and screenshots are turned off."
      action={
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-[13px] font-semibold text-brand">
          <ScanEye className="size-4" /> View only
        </span>
      }
      padded={false}
    >
      <div
        ref={guard}
        data-protected
        className="group relative isolate select-none overflow-hidden rounded-b-[20px] [-webkit-touch-callout:none] print:hidden"
      >
        <div className="group-data-shield:invisible">
          {content.isPending ? (
            <Working label="Decrypting and verifying…" />
          ) : content.isError ? (
            <ErrorState message={toApiError(content.error).detail} onRetry={() => void content.refetch()} />
          ) : kind === 'image' ? (
            <ImageView blob={content.data} mark={mark} />
          ) : kind === 'pdf' ? (
            <PdfView blob={content.data} mark={mark} />
          ) : (
            <TextView blob={content.data} mark={mark} csv={kind === 'csv'} />
          )}
        </div>
        <div aria-live="polite" className="absolute inset-0 z-10 hidden flex-col items-center justify-center gap-3 bg-surface px-6 text-center group-data-shield:flex">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <EyeOff className="hidden size-7 group-data-[shield=away]:block group-data-[shield=capture]:block" />
            <Printer className="hidden size-7 group-data-[shield=print]:block" />
          </span>
          <p className="hidden text-[17px] font-semibold text-ink group-data-[shield=away]:block">Viewing paused</p>
          <p className="hidden text-[17px] font-semibold text-ink group-data-[shield=capture]:block">Screenshots are turned off</p>
          <p className="hidden text-[17px] font-semibold text-ink group-data-[shield=print]:block">Printing is turned off</p>
          <p className="max-w-sm text-[14px] text-muted">
            <span className="hidden group-data-[shield=away]:inline">The file is hidden while another window or app is in front. Click here to keep reading.</span>
            <span className="hidden group-data-[shield=capture]:inline">This file is view-only. It comes back when you release the keys.</span>
            <span className="hidden group-data-[shield=print]:inline">This file is view-only.</span>
          </p>
        </div>
      </div>
    </Card>
  )
}

function Working({ label }: { label: string }) {
  return (
    <div className="flex min-h-[320px] items-center justify-center gap-2.5 text-[15px] text-muted">
      <Loader2 className="size-5 animate-spin text-brand" /> {label}
    </div>
  )
}

const Unreadable = () => <ErrorState message="This file couldn’t be displayed. It may be damaged or not the type its name says." />

/* ------------------------------------------------------------------ images */

function ImageView({ blob, mark }: { blob: Blob; mark: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  useEffect(() => {
    let live = true
    void (async () => {
      const bitmap = await createImageBitmap(blob)
      const c = canvas.current
      if (!live || !c) return bitmap.close()
      const fit = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height)) // keep very large photos light
      c.width = Math.max(1, Math.round(bitmap.width * fit))
      c.height = Math.max(1, Math.round(bitmap.height * fit))
      c.getContext('2d')!.drawImage(bitmap, 0, 0, c.width, c.height)
      bitmap.close()
      setState('ready')
      await fontsReady()
      if (live) stamp(c, mark)
    })().catch(() => live && setState('failed'))
    return () => {
      live = false
    }
  }, [blob, mark])

  if (state === 'failed') return <Unreadable />
  return (
    <div className="flex min-h-[240px] items-center justify-center bg-[#efebe5] p-4 sm:p-6">
      {state === 'loading' && <Working label="Drawing…" />}
      <canvas ref={canvas} aria-label="Protected image preview" role="img" className={state === 'ready' ? 'block h-auto max-h-[75vh] w-auto max-w-full rounded-lg shadow-card' : 'hidden'} />
    </div>
  )
}

/* ------------------------------------------------------------------ PDF */

let pdfjsLoader: Promise<typeof import('pdfjs-dist')> | null = null
/** PDF.js (and its worker) only load when someone opens a protected PDF. */
function loadPdfjs() {
  pdfjsLoader ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default
    return lib
  })
  return pdfjsLoader
}

function PdfView({ blob, mark }: { blob: Blob; mark: string }) {
  const scroller = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    let task: PDFDocumentLoadingTask | null = null
    void (async () => {
      const pdfjs = await loadPdfjs()
      const data = new Uint8Array(await blob.arrayBuffer())
      if (!live) return
      task = pdfjs.getDocument({ data })
      const opened = await task.promise
      if (live) setDoc(opened)
    })().catch(() => live && setFailed(true))
    return () => {
      live = false
      void task?.destroy() // frees the worker and everything decoded from the file
    }
  }, [blob])

  if (failed) return <Unreadable />
  return (
    <div ref={scroller} className="max-h-[80vh] min-h-[320px] overflow-y-auto bg-[#e7e3dd] p-3 sm:p-6">
      {doc ? (
        <div className="mx-auto flex max-w-[900px] flex-col gap-4">
          <p className="text-center text-[13px] font-medium text-muted">
            {doc.numPages} {doc.numPages === 1 ? 'page' : 'pages'}
          </p>
          {Array.from({ length: doc.numPages }, (_, i) => (
            <PdfPage key={i} doc={doc} number={i + 1} mark={mark} root={scroller} />
          ))}
        </div>
      ) : (
        <Working label="Opening PDF…" />
      )}
    </div>
  )
}

/** Each page is drawn when it scrolls near the view, at the screen's resolution, then watermarked. */
function PdfPage({ doc, number, mark, root }: { doc: PDFDocumentProxy; number: number; mark: string; root: RefObject<HTMLDivElement | null> }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ratio, setRatio] = useState(Math.SQRT2) // A4 until the page says otherwise
  useEffect(() => {
    const el = box.current
    if (!el) return
    let live = true
    let task: RenderTask | null = null
    const draw = async () => {
      const page = await doc.getPage(number)
      const c = canvas.current
      if (!live || !c) return
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: (el.clientWidth / base.width) * Math.min(2, window.devicePixelRatio || 1) })
      c.width = Math.floor(viewport.width)
      c.height = Math.floor(viewport.height)
      setRatio(base.height / base.width)
      task = page.render({ canvas: c, viewport })
      await task.promise
      await fontsReady()
      if (live) stamp(c, mark)
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        io.disconnect()
        draw().catch(() => undefined) // cancelled when the viewer closes mid-draw
      },
      { root: root.current, rootMargin: '1200px 0px' },
    )
    io.observe(el)
    return () => {
      live = false
      io.disconnect()
      task?.cancel()
    }
  }, [doc, number, mark, root])

  return (
    <div ref={box} className="relative w-full overflow-hidden rounded-md bg-white shadow-card" style={{ aspectRatio: `1 / ${ratio}` }}>
      <canvas ref={canvas} aria-label={`Page ${number}`} role="img" className="block size-full" />
    </div>
  )
}

/* ------------------------------------------------------------------ text and CSV */

const MAX_CHARS = 400_000
const MAX_ROWS = 1000

function TextView({ blob, mark, csv }: { blob: Blob; mark: string; csv: boolean }) {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void blob.text().then((t) => live && setText(t))
    return () => {
      live = false
    }
  }, [blob])
  // Text stays real text, so the watermark is a layer on top of it (images and PDFs carry it in their pixels).
  const tile = useMemo(() => {
    const scale = Math.min(2, window.devicePixelRatio || 1)
    const t = markTile(mark, scale)
    return { url: t.toDataURL(), width: t.width / scale, height: t.height / scale }
  }, [mark])

  if (text === null) return <Working label="Opening…" />
  const cut = text.length > MAX_CHARS
  const shown = cut ? text.slice(0, MAX_CHARS) : text
  const table = csv ? parseCsv(shown) : null
  return (
    <div className="max-h-[75vh] min-h-[200px] overflow-auto bg-surface">
      <div className={table ? 'relative w-max min-w-full' : 'relative'}>
        {table ? (
          <table className="min-w-full text-left text-[13.5px]">
            <thead className="sticky top-0 z-[1] bg-cream">
              <tr>
                {table.rows[0]?.map((cell, i) => (
                  <th key={i} className="border-b border-line px-4 py-2.5 font-semibold text-ink">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.slice(1).map((row, r) => (
                <tr key={r} className="odd:bg-ink/[0.02]">
                  {row.map((cell, i) => (
                    <td key={i} className="max-w-[420px] border-b border-line px-4 py-2 align-top text-ink-soft">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <pre className="whitespace-pre-wrap break-words p-5 font-mono text-[13.5px] leading-relaxed text-ink sm:p-6">{shown}</pre>
        )}
        <div aria-hidden className="pointer-events-none absolute inset-0 z-[2]" style={{ backgroundImage: `url(${tile.url})`, backgroundSize: `${tile.width}px ${tile.height}px` }} />
      </div>
      {(cut || table?.more) && (
        <p className="border-t border-line px-5 py-3 text-[13px] text-muted">
          Showing the first {table?.more ? `${MAX_ROWS.toLocaleString('en-IN')} rows` : `${MAX_CHARS.toLocaleString('en-IN')} characters`}.
        </p>
      )}
    </div>
  )
}

/** A small RFC 4180 reader: quoted fields, doubled quotes and line breaks inside quotes. */
function parseCsv(text: string): { rows: string[][]; more: boolean } {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch !== '"') field += ch
      else if (text[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = false
    } else if (ch === '"' && field === '') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      if (rows.length > MAX_ROWS) return { rows, more: true }
    } else field += ch
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return { rows, more: false }
}
