import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import {
  Activity,
  Download,
  ExternalLink,
  Eye,
  Folder,
  Inbox,
  LayoutGrid,
  List,
  Lock,
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useRef } from 'react'
import { cn } from '@/lib/cn'
import { useReadyStagger } from '@/lib/motion'
import { formatBytes, formatDateTime, formatExpiry, formatWhen, isExpiringSoon } from '@/lib/format'
import { TYPE_FILTERS } from '@/lib/fileIcons'
import { useDebounce, useDocumentTitle, useLocalStorage } from '@/hooks'
import { filesApi, sharesApi, type FileListParams } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import type { FileItem, Share, ShareStatus } from '@/api/types'
import { useUI } from '@/state/ui'
import { useDashboardSummary } from '@/components/nav/AppNav'
import { PageHeader } from '@/components/nav/PageHeader'
import { Button, IconButton, LinkButton } from '@/components/ui/Button'
import { Segmented, Select } from '@/components/ui/Field'
import { AccessBadge, StatusBadge } from '@/components/ui/Badge'
import { Dropdown, MenuItem, MenuSeparator } from '@/components/ui/Dropdown'
import { AvatarStack, EmptyState, ErrorState, Pagination, SkeletonRows } from '@/components/ui/Misc'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Tabs } from '@/components/ui/Tabs'
import { FileIcon } from '@/components/files/FileIcon'
import { BulkDeleteModal, DeleteFileModal, EditShareModal, RenameModal, RevokeShareModal } from '@/components/files/Modals'
import { useDownload, useRefreshFiles } from '@/components/files/useFileActions'

type FilesTab = 'mine' | 'shared-with-me' | 'shared-by-me'

const TITLES: Record<FilesTab, string> = { mine: 'My files', 'shared-with-me': 'Shared with me', 'shared-by-me': 'Shared by me' }

const SORTS = [
  { value: 'created_at:desc', label: 'Newest first' },
  { value: 'created_at:asc', label: 'Oldest first' },
  { value: 'name:asc', label: 'Name A–Z' },
  { value: 'size:desc', label: 'Largest first' },
]

/** Helper to update several search params at once (and reset the page). */
function useParams() {
  const [params, setParams] = useSearchParams()
  const set = (patch: Record<string, string | null>, resetPage = true) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === '') next.delete(k)
          else next.set(k, v)
        }
        if (resetPage && !('page' in patch)) next.delete('page')
        return next
      },
      { replace: true },
    )
  return [params, set] as const
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [text, setText] = useState(value)
  const debounced = useDebounce(text, 300)
  useEffect(() => setText(value), [value])
  useEffect(() => {
    if (debounced !== value) onChange(debounced)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-xs">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setText('')}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 w-full rounded-full border border-line-strong bg-surface pl-9 pr-8 text-[14px] outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/12"
      />
      {text && (
        <button type="button" onClick={() => setText('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted hover:text-ink" aria-label="Clear search">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

export function FilesPage({ tab }: { tab: FilesTab }) {
  useDocumentTitle(TITLES[tab])
  const navigate = useNavigate()
  const { openUpload } = useUI()
  const { data: summary } = useDashboardSummary()

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Files', to: '/app/files/mine' }, { label: TITLES[tab] }]}
        title="Files"
        subtitle="Every file is encrypted with DES-CBC and verified with HMAC-SHA-256 on download."
        actions={
          tab === 'mine' && (
            <Button icon={<Plus className="size-4" strokeWidth={2.5} />} onClick={openUpload}>
              Upload
            </Button>
          )
        }
      />
      <Tabs
        tabs={[
          { id: 'mine', label: 'My files', count: summary?.stats.my_files, icon: <Folder className="size-4" /> },
          { id: 'shared-with-me', label: 'Shared with me', count: summary?.stats.shared_with_me_active, icon: <Inbox className="size-4" /> },
          { id: 'shared-by-me', label: 'Shared by me', count: summary?.stats.shared_by_me_active, icon: <Share2 className="size-4" /> },
        ]}
        value={tab}
        onChange={(id) => navigate(`/app/files/${id}`)}
        label="File lists"
        idPrefix="files"
        className="mb-6"
      />
      <div role="tabpanel" id="files-panel" aria-labelledby={`files-${tab}`}>
        {tab === 'mine' && <MyFiles />}
        {tab === 'shared-with-me' && <SharedWithMe />}
        {tab === 'shared-by-me' && <SharedByMe />}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ My files */

function OwnerRowMenu({ file, onRename, onDelete }: { file: FileItem; onRename: () => void; onDelete: () => void }) {
  const navigate = useNavigate()
  const { download } = useDownload()
  return (
    <Dropdown
      trigger={({ toggle, ref, ...aria }) => (
        <IconButton ref={ref} aria-label={`Actions for ${file.original_name}`} size="sm" onClick={(e) => (e.stopPropagation(), toggle())} {...aria}>
          <MoreVertical className="size-4" />
        </IconButton>
      )}
    >
      {(close) => (
        <>
          <MenuItem close={close} onClick={() => navigate(`/app/files/${file.id}/overview`)}>
            <ExternalLink /> Open
          </MenuItem>
          <MenuItem close={close} onClick={() => void download(file)}>
            <Download /> Download
          </MenuItem>
          <MenuItem close={close} onClick={() => navigate(`/app/files/${file.id}/sharing`)}>
            <Share2 /> Share
          </MenuItem>
          <MenuItem close={close} onClick={onRename}>
            <Pencil /> Rename
          </MenuItem>
          <MenuItem close={close} onClick={() => navigate(`/app/files/${file.id}/encryption`)}>
            <Lock /> Encryption details
          </MenuItem>
          <MenuItem close={close} onClick={() => navigate(`/app/files/${file.id}/activity`)}>
            <Activity /> Activity
          </MenuItem>
          <MenuSeparator />
          <MenuItem danger close={close} onClick={onDelete}>
            <Trash2 /> Delete
          </MenuItem>
        </>
      )}
    </Dropdown>
  )
}

function Checkbox({ checked, onChange, label, indeterminate }: { checked: boolean; onChange: (v: boolean) => void; label: string; indeterminate?: boolean }) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      ref={(el) => {
        if (el) el.indeterminate = !!indeterminate
      }}
      onChange={(e) => onChange(e.target.checked)}
      onClick={(e) => e.stopPropagation()}
      className="size-[18px] cursor-pointer rounded accent-[var(--brand)]"
    />
  )
}

function MyFiles() {
  const card = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { openUpload } = useUI()
  const { download } = useDownload()
  const [params, setParams] = useParams()
  const [view, setView] = useLocalStorage<'list' | 'grid'>('ss.filesView', 'list')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [renaming, setRenaming] = useState<FileItem | null>(null)
  const [deleting, setDeleting] = useState<FileItem | null>(null)
  const [bulkDelete, setBulkDelete] = useState(false)
  const [bulkDownloading, setBulkDownloading] = useState(false)

  const q = params.get('q') ?? ''
  const type = params.get('type') ?? ''
  const sort = (params.get('sort') ?? 'created_at') as FileListParams['sort']
  const order = (params.get('order') ?? (sort === 'name' ? 'asc' : 'desc')) as FileListParams['order']
  const page = Number(params.get('page') ?? 1)

  const query = useQuery({
    queryKey: ['files', { q, type, sort, order, page }],
    queryFn: () => filesApi.list({ q, type, sort, order, page, page_size: 20 }),
    placeholderData: keepPreviousData,
  })
  const items = query.data?.items ?? []
  useReadyStagger(card, 'tbody tr, ul > li', !query.isLoading)
  useEffect(() => setSelected(new Set()), [q, type, sort, order, page])

  const allSelected = items.length > 0 && items.every((f) => selected.has(f.id))
  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const downloadSelected = async () => {
    setBulkDownloading(true)
    for (const f of items.filter((x) => selected.has(x.id))) await download(f)
    setBulkDownloading(false)
  }

  const sortValue = SORTS.find((s) => s.value === `${sort}:${order}`)?.value ?? 'created_at:desc'
  const filtered = !!(q || type)

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchBox value={q} onChange={(v) => setParams({ q: v })} placeholder="Search files" />
        <div className="flex flex-wrap items-center gap-2">
          <Select size="sm" aria-label="Filter by type" value={type} onChange={(e) => setParams({ type: e.target.value })} options={TYPE_FILTERS} className="w-40" />
          <Select
            size="sm"
            aria-label="Sort files"
            value={sortValue}
            onChange={(e) => {
              const [s, o] = e.target.value.split(':')
              setParams({ sort: s!, order: o! })
            }}
            options={SORTS}
            className="w-40"
          />
          <Segmented
            label="View"
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: 'list', label: '', icon: <List className="size-4" /> },
              { value: 'grid', label: '', icon: <LayoutGrid className="size-4" /> },
            ]}
          />
        </div>
      </div>

      {selected.size > 0 && (
        <div className="mb-4 flex animate-fade-up flex-wrap items-center gap-3 rounded-2xl bg-ink px-4 py-2.5 text-bg">
          <span className="text-[14px] font-semibold">{selected.size} selected</span>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="secondary" className="!border-white/20 !bg-white/10 !text-white hover:!bg-white/20" icon={<Download className="size-4" />} loading={bulkDownloading} onClick={downloadSelected}>
              Download selected
            </Button>
            <Button size="sm" variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setBulkDelete(true)}>
              Delete selected
            </Button>
            <IconButton aria-label="Clear selection" size="sm" className="text-white/70 hover:bg-white/10 hover:text-white" onClick={() => setSelected(new Set())}>
              <X className="size-4" />
            </IconButton>
          </div>
        </div>
      )}

      <div ref={card} className="card overflow-hidden shadow-card">
        {query.isLoading ? (
          <SkeletonRows rows={6} />
        ) : query.isError ? (
          <ErrorState message={toApiError(query.error).detail} onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={<Search />}
              title="No matching files"
              description="Try a different search or filter."
              action={
                <Button variant="secondary" onClick={() => setParams({ q: null, type: null })}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Folder />}
              title="No files yet"
              description="Upload your first file and it will be encrypted automatically."
              action={
                <Button icon={<Plus className="size-4" />} onClick={openUpload}>
                  Upload a file
                </Button>
              }
            />
          )
        ) : view === 'grid' ? (
          <ul className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((f) => (
              <li key={f.id} className={cn('group relative rounded-[20px] border bg-surface p-4 transition-all hover:shadow-lift', selected.has(f.id) ? 'border-brand ring-2 ring-brand/20' : 'border-line')}>
                <div className="flex items-start justify-between">
                  <Checkbox checked={selected.has(f.id)} onChange={(v) => toggle(f.id, v)} label={`Select ${f.original_name}`} />
                  <OwnerRowMenu file={f} onRename={() => setRenaming(f)} onDelete={() => setDeleting(f)} />
                </div>
                <button type="button" onClick={() => navigate(`/app/files/${f.id}/overview`)} className="mt-2 flex w-full flex-col items-center text-center">
                  <FileIcon name={f.original_name} size="lg" />
                  <p className="mt-3 w-full truncate text-[15px] font-semibold">{f.original_name}</p>
                  <p className="text-[13px] text-muted">
                    {formatBytes(f.size_bytes)} · {formatWhen(f.created_at)}
                  </p>
                </button>
                <div className="mt-3 flex items-center justify-center gap-2 border-t border-line pt-3 text-[12.5px] text-muted">
                  {f.share_count ? <AvatarStack emails={f.shared_with_preview} /> : <Lock className="size-3.5" />}
                  {f.share_count ? `${f.share_count} ${f.share_count > 1 ? 'people' : 'person'}` : 'Private'}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <>
            {/* Table ≥1024px */}
            <table className="hidden w-full text-left lg:table">
              <thead className="border-b border-line bg-cream/60 text-[13px] text-muted">
                <tr>
                  <th scope="col" className="w-12 py-3 pl-5">
                    <Checkbox
                      checked={allSelected}
                      indeterminate={!allSelected && selected.size > 0}
                      onChange={(v) => setSelected(v ? new Set(items.map((f) => f.id)) : new Set())}
                      label="Select all files on this page"
                    />
                  </th>
                  <th scope="col" className="py-3 pr-4 font-semibold">Name</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Size</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Uploaded</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Shared with</th>
                  <th scope="col" className="w-14 py-3 pr-4">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((f) => (
                  <tr key={f.id} className={cn('cursor-pointer transition-colors hover:bg-cream', selected.has(f.id) && 'bg-brand-soft/40')} onClick={() => navigate(`/app/files/${f.id}/overview`)}>
                    <td className="py-3 pl-5">
                      <Checkbox checked={selected.has(f.id)} onChange={(v) => toggle(f.id, v)} label={`Select ${f.original_name}`} />
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-3">
                        <FileIcon name={f.original_name} />
                        <Link to={`/app/files/${f.id}/overview`} onClick={(e) => e.stopPropagation()} className="max-w-[340px] truncate text-[15px] font-semibold hover:text-brand">
                          {f.original_name}
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[14px] text-ink-soft">{formatBytes(f.size_bytes)}</td>
                    <td className="px-4 py-3 text-[14px] text-ink-soft" title={formatDateTime(f.created_at)}>
                      {formatWhen(f.created_at)}
                    </td>
                    <td className="px-4 py-3 text-[14px] text-muted">
                      {f.share_count ? (
                        <span className="flex items-center gap-2">
                          <AvatarStack emails={f.shared_with_preview} /> {f.share_count} {f.share_count > 1 ? 'people' : 'person'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <Lock className="size-3.5" /> Private
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right">
                      <OwnerRowMenu file={f} onRename={() => setRenaming(f)} onDelete={() => setDeleting(f)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Cards <1024px */}
            <ul className="divide-y divide-line lg:hidden">
              {items.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-4 py-3.5" onClick={() => navigate(`/app/files/${f.id}/overview`)}>
                  <Checkbox checked={selected.has(f.id)} onChange={(v) => toggle(f.id, v)} label={`Select ${f.original_name}`} />
                  <FileIcon name={f.original_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{f.original_name}</p>
                    <p className="text-[13px] text-muted">
                      {formatBytes(f.size_bytes)} · {formatWhen(f.created_at)} · {f.share_count ? `${f.share_count} shared` : 'Private'}
                    </p>
                  </div>
                  <OwnerRowMenu file={f} onRename={() => setRenaming(f)} onDelete={() => setDeleting(f)} />
                </li>
              ))}
            </ul>
          </>
        )}
        {query.data && <Pagination page={query.data.page} total={query.data.total} pageSize={query.data.page_size} onPage={(p) => setParams({ page: String(p) }, false)} />}
      </div>

      <RenameModal file={renaming} open={!!renaming} onClose={() => setRenaming(null)} />
      <DeleteFileModal file={deleting} open={!!deleting} onClose={() => setDeleting(null)} />
      <BulkDeleteModal ids={[...selected]} open={bulkDelete} onClose={() => setBulkDelete(false)} onDone={() => setSelected(new Set())} />
    </>
  )
}

/* ------------------------------------------------------------------ Shared with me */

function SharedWithMe() {
  const card = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const refresh = useRefreshFiles()
  const { download, busyId } = useDownload()
  const [params, setParams] = useParams()
  const q = params.get('q') ?? ''
  const page = Number(params.get('page') ?? 1)
  const [removing, setRemoving] = useState<FileItem | null>(null)

  const query = useQuery({
    queryKey: ['shared-with-me', { q, page }],
    queryFn: () => filesApi.sharedWithMe({ q, page }),
    placeholderData: keepPreviousData,
  })
  const remove = useMutation({
    mutationFn: (f: FileItem) => sharesApi.remove(f.share_id!),
    onSuccess: () => {
      toast.success('Removed from your list')
      refresh()
      setRemoving(null)
    },
    onError: (e) => toast.error(toApiError(e).detail),
  })
  const items = query.data?.items ?? []
  useReadyStagger(card, 'tbody tr, ul > li', !query.isLoading)

  return (
    <>
      <div className="mb-4">
        <SearchBox value={q} onChange={(v) => setParams({ q: v })} placeholder="Search shared files" />
      </div>
      <div ref={card} className="card overflow-hidden shadow-card">
        {query.isLoading ? (
          <SkeletonRows />
        ) : query.isError ? (
          <ErrorState message={toApiError(query.error).detail} onRetry={() => void query.refetch()} />
        ) : !items.length ? (
          <EmptyState icon={<Inbox />} title={q ? 'No matching files' : 'Nothing shared with you yet.'} description={q ? 'Try a different search.' : 'Files other people share with you will appear here.'} />
        ) : (
          <>
            <table className="hidden w-full text-left lg:table">
              <thead className="border-b border-line bg-cream/60 text-[13px] text-muted">
                <tr>
                  <th scope="col" className="py-3 pl-5 pr-4 font-semibold">Name</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Owner</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Permission</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Expires</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Shared on</th>
                  <th scope="col" className="py-3 pr-5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((f) => (
                  <tr key={f.id} className="transition-colors hover:bg-cream">
                    <td className="py-3 pl-5 pr-4">
                      <Link to={`/app/files/${f.id}/overview`} className="flex items-center gap-3 font-semibold hover:text-brand">
                        <FileIcon name={f.original_name} />
                        <span className="max-w-[260px] truncate">{f.original_name}</span>
                      </Link>
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-[14px] text-ink-soft">{f.owner_email}</td>
                    <td className="px-4 py-3">
                      <AccessBadge level={f.permission} />
                    </td>
                    <td className={cn('px-4 py-3 text-[14px]', isExpiringSoon(f.expires_at) ? 'font-semibold text-warning' : 'text-ink-soft')}>{formatExpiry(f.expires_at)}</td>
                    <td className="px-4 py-3 text-[14px] text-ink-soft">{f.shared_at && formatWhen(f.shared_at)}</td>
                    <td className="py-3 pr-5">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="secondary" icon={<Eye className="size-3.5" />} onClick={() => navigate(`/app/files/${f.id}/overview`)}>
                          Open
                        </Button>
                        {f.permission === 'download' && (
                          <IconButton aria-label={`Download ${f.original_name}`} size="sm" disabled={busyId === f.id} onClick={() => void download(f)}>
                            <Download className="size-4" />
                          </IconButton>
                        )}
                        <IconButton aria-label={`Remove ${f.original_name} from my list`} size="sm" tone="danger" onClick={() => setRemoving(f)}>
                          <X className="size-4" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-line lg:hidden">
              {items.map((f) => (
                <li key={f.id} className="px-4 py-4">
                  <Link to={`/app/files/${f.id}/overview`} className="flex items-center gap-3">
                    <FileIcon name={f.original_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{f.original_name}</p>
                      <p className="truncate text-[13px] text-muted">from {f.owner_email}</p>
                    </div>
                    <AccessBadge level={f.permission} />
                  </Link>
                  <div className="mt-3 flex items-center justify-between gap-2 pl-[52px]">
                    <span className={cn('text-[13px]', isExpiringSoon(f.expires_at) ? 'font-semibold text-warning' : 'text-muted')}>Expires: {formatExpiry(f.expires_at)}</span>
                    <div className="flex gap-1">
                      {f.permission === 'download' && (
                        <IconButton aria-label={`Download ${f.original_name}`} size="sm" onClick={() => void download(f)}>
                          <Download className="size-4" />
                        </IconButton>
                      )}
                      <IconButton aria-label={`Remove ${f.original_name} from my list`} size="sm" tone="danger" onClick={() => setRemoving(f)}>
                        <X className="size-4" />
                      </IconButton>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {query.data && <Pagination page={query.data.page} total={query.data.total} pageSize={query.data.page_size} onPage={(p) => setParams({ page: String(p) }, false)} />}
      </div>

      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing)}
        loading={remove.isPending}
        title="Remove from your list?"
        description={
          <>
            <strong className="text-ink">{removing?.original_name}</strong> will disappear from your list. The owner can share it with you again.
          </>
        }
        confirmLabel="Remove"
      />
    </>
  )
}

/* ------------------------------------------------------------------ Shared by me */

const STATUS_CHIPS: { value: '' | ShareStatus; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'revoked', label: 'Revoked' },
]

function SharedByMe() {
  const card = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const [params, setParams] = useParams()
  const status = (params.get('status') ?? '') as '' | ShareStatus
  const page = Number(params.get('page') ?? 1)
  const [editing, setEditing] = useState<{ share: Share; reactivate: boolean } | null>(null)
  const [revoking, setRevoking] = useState<Share | null>(null)

  const query = useQuery({
    queryKey: ['outgoing', { status, page }],
    queryFn: () => sharesApi.outgoing({ status, page }),
    placeholderData: keepPreviousData,
  })
  const items = query.data?.items ?? []
  useReadyStagger(card, 'tbody tr, ul > li', !query.isLoading)

  const actions = (s: Share) => (
    <div className="flex justify-end gap-1">
      {s.status === 'active' ? (
        <>
          <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => setEditing({ share: s, reactivate: false })}>
            Edit
          </Button>
          <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => setRevoking(s)}>
            Revoke
          </Button>
        </>
      ) : (
        <Button size="sm" variant="soft" icon={<RotateCcw className="size-3.5" />} onClick={() => setEditing({ share: s, reactivate: true })}>
          Re-activate
        </Button>
      )}
      <IconButton aria-label={`Open ${s.file_name}`} size="sm" onClick={() => navigate(`/app/files/${s.file_id}/sharing`)}>
        <ExternalLink className="size-4" />
      </IconButton>
    </div>
  )

  const chips = useMemo(() => STATUS_CHIPS, [])

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {chips.map((c) => (
          <button
            key={c.label}
            type="button"
            aria-pressed={status === c.value}
            onClick={() => setParams({ status: c.value || null })}
            className={cn(
              'h-9 rounded-full border px-4 text-[14px] font-medium transition-colors',
              status === c.value ? 'border-ink bg-ink text-bg' : 'border-line-strong bg-surface text-ink-soft hover:border-ink/40 hover:text-ink',
            )}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div ref={card} className="card overflow-hidden shadow-card">
        {query.isLoading ? (
          <SkeletonRows />
        ) : query.isError ? (
          <ErrorState message={toApiError(query.error).detail} onRetry={() => void query.refetch()} />
        ) : !items.length ? (
          <EmptyState
            icon={<Share2 />}
            title={status ? `No ${status} shares` : 'You haven’t shared any files.'}
            description={status ? 'Try another filter.' : 'Open a file and use the Sharing tab to give someone access.'}
            action={!status && <LinkButton to="/app/files/mine">Go to My files</LinkButton>}
          />
        ) : (
          <>
            <table className="hidden w-full text-left lg:table">
              <thead className="border-b border-line bg-cream/60 text-[13px] text-muted">
                <tr>
                  <th scope="col" className="py-3 pl-5 pr-4 font-semibold">File</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Recipient</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Permission</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Expires</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Shared on</th>
                  <th scope="col" className="py-3 pr-5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((s) => (
                  <tr key={s.id} className={cn('transition-colors hover:bg-cream', s.status !== 'active' && 'text-muted')}>
                    <td className="py-3 pl-5 pr-4">
                      <Link to={`/app/files/${s.file_id}/overview`} className="flex items-center gap-3 font-semibold text-ink hover:text-brand">
                        <FileIcon name={s.file_name} size="sm" />
                        <span className="max-w-[200px] truncate">{s.file_name}</span>
                      </Link>
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-[14px]">{s.recipient_email}</td>
                    <td className="px-4 py-3">
                      <AccessBadge level={s.permission} />
                    </td>
                    <td className="px-4 py-3 text-[14px]">{s.status === 'revoked' ? '—' : formatExpiry(s.expires_at)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="px-4 py-3 text-[14px]">{formatWhen(s.created_at)}</td>
                    <td className="py-3 pr-5">{actions(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-line lg:hidden">
              {items.map((s) => (
                <li key={s.id} className="space-y-3 px-4 py-4">
                  <div className="flex items-center gap-3">
                    <FileIcon name={s.file_name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{s.file_name}</p>
                      <p className="truncate text-[13px] text-muted">to {s.recipient_email}</p>
                    </div>
                    <StatusBadge status={s.status} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[13px] text-muted">
                      <AccessBadge level={s.permission} /> {s.status !== 'revoked' && formatExpiry(s.expires_at)}
                    </span>
                    {actions(s)}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {query.data && <Pagination page={query.data.page} total={query.data.total} pageSize={query.data.page_size} onPage={(p) => setParams({ page: String(p) }, false)} />}
      </div>

      <EditShareModal share={editing?.share ?? null} reactivate={editing?.reactivate} open={!!editing} onClose={() => setEditing(null)} />
      <RevokeShareModal share={revoking} open={!!revoking} onClose={() => setRevoking(null)} />
    </>
  )
}
