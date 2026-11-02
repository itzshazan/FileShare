import { useCallback, useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, CloudUpload, Eye, Loader2, Lock, Share2, X, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/cn'
import { extOf, formatBytes } from '@/lib/format'
import { ALLOWED_EXTENSIONS, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from '@/lib/constants'
import { filesApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { ProgressBar } from '@/components/ui/Misc'
import { FileIcon } from './FileIcon'
import { useRefreshFiles } from './useFileActions'

type Status = 'waiting' | 'uploading' | 'encrypting' | 'done' | 'error' | 'invalid'

interface QueueItem {
  key: string
  file: File
  status: Status
  progress: number
  error?: string
  fileId?: string
}

function validate(file: File): string | null {
  if (!ALLOWED_EXTENSIONS.includes(extOf(file.name))) return 'File type not allowed'
  if (file.size === 0) return 'File is empty'
  if (file.size > MAX_UPLOAD_BYTES) return `Larger than ${MAX_UPLOAD_MB} MB`
  return null
}

export function useUploadQueue() {
  const [items, setItems] = useState<QueueItem[]>([])
  const refresh = useRefreshFiles()
  const running = items.some((i) => i.status === 'uploading' || i.status === 'encrypting')
  const cancelled = useRef(false)

  const add = useCallback((files: FileList | File[]) => {
    const next = Array.from(files).map<QueueItem>((file) => {
      const error = validate(file)
      return { key: `${file.name}-${file.size}-${crypto.randomUUID()}`, file, status: error ? 'invalid' : 'waiting', progress: 0, error: error ?? undefined }
    })
    setItems((prev) => [...prev, ...next])
  }, [])

  const update = (key: string, patch: Partial<QueueItem>) => setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)))

  const start = async () => {
    cancelled.current = false
    const pending = items.filter((i) => i.status === 'waiting')
    let ok = 0
    for (const item of pending) {
      if (cancelled.current) break
      update(item.key, { status: 'uploading', progress: 0 })
      try {
        const res = await filesApi.upload(item.file, (pct) => update(item.key, pct >= 100 ? { progress: 100, status: 'encrypting' } : { progress: pct }))
        update(item.key, { status: 'done', progress: 100, fileId: res.id })
        ok++
      } catch (e) {
        update(item.key, { status: 'error', error: toApiError(e).detail })
      }
    }
    if (ok) {
      refresh()
      toast.success(ok === 1 ? `${pending[0]!.file.name} encrypted & uploaded` : `${ok} files encrypted & uploaded`)
    }
  }

  return {
    items,
    add,
    remove: (key: string) => setItems((prev) => prev.filter((i) => i.key !== key)),
    clear: () => setItems([]),
    cancel: () => {
      cancelled.current = true
    },
    start,
    running,
    canStart: !running && items.some((i) => i.status === 'waiting'),
    allDone: items.length > 0 && !running && !items.some((i) => i.status === 'waiting'),
  }
}

export type UploadQueue = ReturnType<typeof useUploadQueue>

const STATUS_LABEL: Record<Status, string> = {
  waiting: 'Waiting',
  uploading: 'Uploading',
  encrypting: 'Encrypting…',
  done: 'Encrypted',
  error: 'Error',
  invalid: 'Skipped',
}

export function Dropzone({ onFiles, compact }: { onFiles: (f: FileList) => void; compact?: boolean }) {
  const [over, setOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files)
  }
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn(
        'relative flex flex-col items-center justify-center rounded-[22px] border-2 border-dashed text-center transition-all duration-200',
        compact ? 'px-6 py-8' : 'px-6 py-14',
        over ? 'scale-[1.01] border-brand bg-brand-soft' : 'border-line-strong bg-cream hover:border-ink/30',
      )}
    >
      <div className={cn('flex items-center justify-center rounded-2xl bg-surface text-brand shadow-card transition-transform', compact ? 'size-12' : 'size-16', over && '-translate-y-1')}>
        <CloudUpload className={compact ? 'size-6' : 'size-8'} />
      </div>
      <p className={cn('mt-4 font-semibold', compact ? 'text-[16px]' : 'text-[18px]')}>{over ? 'Drop to add files' : 'Drag and drop files here'}</p>
      <p className="mt-1 text-[14.5px] text-muted">
        or{' '}
        <button type="button" onClick={() => inputRef.current?.click()} className="font-semibold text-brand underline-offset-4 hover:underline">
          browse files
        </button>
      </p>
      <p className="mt-4 text-[12.5px] text-muted">
        {ALLOWED_EXTENSIONS.map((e) => e.slice(1).toUpperCase()).join(' · ')} · Max {MAX_UPLOAD_MB} MB per file
      </p>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ALLOWED_EXTENSIONS.join(',')}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}

export function UploadQueueList({ queue, onNavigate }: { queue: UploadQueue; onNavigate?: () => void }) {
  const navigate = useNavigate()
  const go = (to: string) => {
    onNavigate?.()
    navigate(to)
  }
  if (!queue.items.length) return null
  return (
    <ul className="mt-5 divide-y divide-line overflow-hidden rounded-[18px] border border-line" aria-live="polite">
      {queue.items.map((i) => (
        <li key={i.key} className={cn('flex items-center gap-3 px-4 py-3', i.status === 'invalid' && 'bg-danger-soft/40')}>
          <FileIcon name={i.file.name} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-[14.5px] font-medium">{i.file.name}</p>
              <span className="shrink-0 text-[12.5px] text-muted">{formatBytes(i.file.size)}</span>
            </div>
            {i.status === 'invalid' || i.status === 'error' ? (
              <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] font-medium text-danger">
                <XCircle className="size-3.5" /> {i.error}
              </p>
            ) : i.status === 'done' ? (
              <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-success">
                <CheckCircle2 className="size-3.5" /> Encrypted with DES-CBC · key wrapped with RSA-2048
              </p>
            ) : (
              <div className="mt-1.5 flex items-center gap-3">
                <ProgressBar value={i.status === 'encrypting' ? 100 : i.progress} tone={i.status === 'encrypting' ? 'success' : 'brand'} className="h-1.5" label={`${i.file.name} progress`} />
                <span className={cn('flex shrink-0 items-center gap-1 text-[12px] font-medium', i.status === 'encrypting' ? 'text-success' : 'text-muted')}>
                  {(i.status === 'uploading' || i.status === 'encrypting') && (i.status === 'encrypting' ? <Lock className="size-3 animate-pulse" /> : <Loader2 className="size-3 animate-spin" />)}
                  {i.status === 'uploading' ? `${i.progress}%` : STATUS_LABEL[i.status]}
                </span>
              </div>
            )}
          </div>
          {i.status === 'done' && i.fileId ? (
            <div className="flex shrink-0 gap-1">
              <Button size="sm" variant="soft" className="h-8" icon={<Share2 className="size-3.5" />} onClick={() => go(`/app/files/${i.fileId}/sharing`)}>
                Share
              </Button>
              <Button size="sm" variant="secondary" className="h-8" icon={<Eye className="size-3.5" />} onClick={() => go(`/app/files/${i.fileId}/overview`)}>
                View
              </Button>
            </div>
          ) : (
            (i.status === 'waiting' || i.status === 'invalid' || i.status === 'error') && (
              <button
                type="button"
                onClick={() => queue.remove(i.key)}
                className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"
                aria-label={`Remove ${i.file.name}`}
              >
                <X className="size-4" />
              </button>
            )
          )}
        </li>
      ))}
    </ul>
  )
}
