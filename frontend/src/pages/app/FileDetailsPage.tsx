import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Download, FileQuestion, Info, Loader2, Lock, Pencil, RefreshCw, Share2, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/cn'
import { formatBytes, formatDateTime, formatExpiry, formatWhen } from '@/lib/format'
import { fileKind } from '@/lib/fileIcons'
import { downloadCsv } from '@/lib/csv'
import { EXPIRY_OPTIONS, expiryToIso } from '@/lib/constants'
import { useDocumentTitle } from '@/hooks'
import { filesApi, sharesApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import type { AuditEvent, FileItem, Permission, Share } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { PageHeader } from '@/components/nav/PageHeader'
import { Button, LinkButton } from '@/components/ui/Button'
import { AccessBadge, Badge, EncryptedBadge, StatusBadge } from '@/components/ui/Badge'
import { Field, Input, Select } from '@/components/ui/Field'
import { Avatar, Card, DefinitionList, EmptyState, ErrorState, HexValue, Skeleton, SkeletonRows } from '@/components/ui/Misc'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Tabs } from '@/components/ui/Tabs'
import { FileIcon } from '@/components/files/FileIcon'
import { DeleteFileModal, EditShareModal, RenameModal, RevokeShareModal } from '@/components/files/Modals'
import { useDownload, useRefreshFiles } from '@/components/files/useFileActions'
import { ProtectedViewer } from '@/components/files/ProtectedViewer'
import { EventBadge, eventSentence } from './ActivityPage'

const TABS = ['overview', 'sharing', 'encryption', 'activity'] as const
type Tab = (typeof TABS)[number]

export function FileDetailsPage() {
  const { fileId = '', tab: rawTab } = useParams()
  const navigate = useNavigate()
  const refresh = useRefreshFiles()
  const { download, busyId } = useDownload()
  const [renaming, setRenaming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [removing, setRemoving] = useState(false)

  const fileQ = useQuery({ queryKey: ['file', fileId], queryFn: () => filesApi.get(fileId), retry: false })
  const file = fileQ.data
  useDocumentTitle(file?.original_name ?? 'File')

  const removeShare = useMutation({
    mutationFn: () => sharesApi.remove(file!.share_id!),
    onSuccess: () => {
      toast.success('Removed from your list')
      refresh()
      navigate('/app/files/shared-with-me')
    },
    onError: (e) => toast.error(toApiError(e).detail),
  })

  if (fileQ.isLoading) {
    return (
      <div>
        <Skeleton className="mb-4 h-4 w-40" />
        <div className="flex items-center gap-4">
          <Skeleton className="size-14 rounded-2xl" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-80" />
          </div>
        </div>
        <Skeleton className="mt-8 h-64 w-full rounded-[20px]" />
      </div>
    )
  }

  if (fileQ.isError || !file) {
    const err = toApiError(fileQ.error)
    return (
      <Card className="mx-auto mt-10 max-w-xl">
        <EmptyState
          icon={err.status === 403 ? <Lock /> : <FileQuestion />}
          title={err.status === 403 ? 'Access expired' : 'File not found'}
          description={err.status === 403 ? err.detail : 'File not found or you don’t have access.'}
          action={
            <LinkButton to="/app/files/mine" variant="secondary" icon={<ArrowLeft className="size-4" />}>
              Back to files
            </LinkButton>
          }
        />
      </Card>
    )
  }

  const isOwner = file.permission === 'owner'
  if (!rawTab) return <Navigate to={`/app/files/${fileId}/overview`} replace />
  if (!TABS.includes(rawTab as Tab) || (!isOwner && rawTab !== 'overview')) return <Navigate to={`/app/files/${fileId}/overview`} replace />
  const tab = rawTab as Tab
  const canDownload = isOwner || file.permission === 'download'

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Files', to: isOwner ? '/app/files/mine' : '/app/files/shared-with-me' }, { label: file.original_name }]}
        leading={<FileIcon name={file.original_name} size="lg" />}
        title={file.original_name}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span>
              {fileKind(file.original_name).label} · {formatBytes(file.size_bytes)} · Uploaded by {isOwner ? 'you' : file.owner_name} · {formatDateTime(file.created_at)}
            </span>
            <AccessBadge level={file.permission} />
            {!isOwner && file.expires_at && <Badge tone="warning">Expires {formatExpiry(file.expires_at)}</Badge>}
            <EncryptedBadge />
          </span>
        }
        actions={
          <>
            {canDownload && (
              <Button
                icon={busyId === file.id ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                disabled={busyId === file.id}
                onClick={() => void download(file)}
              >
                {busyId === file.id ? 'Decrypting & verifying…' : 'Download'}
              </Button>
            )}
            {isOwner ? (
              <>
                <Button variant="dark" icon={<Share2 className="size-4" />} onClick={() => navigate(`/app/files/${file.id}/sharing`)}>
                  Share
                </Button>
                <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setRenaming(true)}>
                  Rename
                </Button>
                <Button variant="ghost" className="text-danger hover:bg-danger-soft" icon={<Trash2 className="size-4" />} onClick={() => setDeleting(true)}>
                  Delete
                </Button>
              </>
            ) : (
              <Button variant="secondary" icon={<X className="size-4" />} onClick={() => setRemoving(true)}>
                Remove from my list
              </Button>
            )}
          </>
        }
      />

      {isOwner && (
        <Tabs
          tabs={TABS.map((t) => ({ id: t, label: t[0]!.toUpperCase() + t.slice(1) }))}
          value={tab}
          onChange={(id) => navigate(`/app/files/${file.id}/${id}`)}
          label="File details"
          idPrefix="file"
          className="mb-6"
        />
      )}

      <div role="tabpanel" id="file-panel" aria-labelledby={`file-${tab}`} key={tab} className="animate-fade-up">
        {tab === 'overview' && <OverviewTab file={file} />}
        {tab === 'sharing' && <SharingTab file={file} />}
        {tab === 'encryption' && <EncryptionTab file={file} />}
        {tab === 'activity' && <ActivityTab file={file} />}
      </div>

      <RenameModal file={file} open={renaming} onClose={() => setRenaming(false)} />
      <DeleteFileModal file={file} open={deleting} onClose={() => setDeleting(false)} requireName onDeleted={() => navigate('/app/files/mine')} />
      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        onConfirm={() => removeShare.mutate()}
        loading={removeShare.isPending}
        title="Remove from your list?"
        description="You’ll lose access until the owner shares it with you again."
        confirmLabel="Remove"
      />
    </>
  )
}

/* ------------------------------------------------------------------ overview */

function OverviewTab({ file }: { file: FileItem }) {
  const { user } = useAuth()
  const isOwner = file.permission === 'owner'
  return (
    <div className="space-y-6">
      {file.permission === 'view' && <ProtectedViewer file={file} />}
      <OverviewDetails file={file} isOwner={isOwner} userName={user?.full_name} />
    </div>
  )
}

function OverviewDetails({ file, isOwner, userName }: { file: FileItem; isOwner: boolean; userName?: string }) {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Card title="File details">
        <DefinitionList
          items={[
            { label: 'Name', value: <span className="break-all">{file.original_name}</span> },
            { label: 'Type', value: `${fileKind(file.original_name).label} (${file.content_type})` },
            { label: 'Size', value: `${formatBytes(file.size_bytes)} (${file.size_bytes.toLocaleString('en-IN')} bytes)` },
            { label: 'Uploaded', value: formatDateTime(file.created_at) },
            {
              label: 'Owner',
              value: (
                <span className="flex items-center gap-2">
                  <Avatar name={file.owner_name} size="xs" /> {isOwner ? `${userName} (you)` : `${file.owner_name} · ${file.owner_email}`}
                </span>
              ),
            },
            { label: 'Your permission', value: <AccessBadge level={file.permission} /> },
            { label: 'Expiry', value: isOwner ? '—' : formatExpiry(file.expires_at) },
          ]}
        />
      </Card>
      <div className="space-y-6">
        <Card title="SHA-256 fingerprint" description="Computed from the original file at upload.">
          <HexValue value={file.sha256} label="Copy fingerprint" />
          <div className="mt-4 flex gap-3 rounded-2xl bg-success-soft p-4 text-[14px] text-success">
            <ShieldCheck className="mt-0.5 size-5 shrink-0" />
            <p>
              <span className="font-semibold">Integrity is verified every time the file is opened.</span> The HMAC tag is checked before decryption, then this fingerprint is compared.
            </p>
          </div>
        </Card>
        {isOwner && (
          <Card>
            <div className="flex gap-3 text-[14px] text-ink-soft">
              <Info className="mt-0.5 size-5 shrink-0 text-info" />
              <p>
                Shared with <strong className="text-ink">{file.share_count}</strong> {file.share_count === 1 ? 'person' : 'people'}.{' '}
                <Link to={`/app/files/${file.id}/sharing`} className="font-semibold text-brand hover:underline">
                  Manage access
                </Link>
              </p>
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ sharing */

function SharingTab({ file }: { file: FileItem }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const refresh = useRefreshFiles()
  const defaultExpiry = user?.preferences.default_expiry ?? 'never'
  const [email, setEmail] = useState('')
  const [permission, setPermission] = useState<Permission>('download')
  const [expiry, setExpiry] = useState<string>(defaultExpiry)
  const [custom, setCustom] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Share | null>(null)
  const [revoking, setRevoking] = useState<Share | null>(null)

  const sharesQ = useQuery({ queryKey: ['file-shares', file.id], queryFn: () => filesApi.shares(file.id) })

  const share = useMutation({
    mutationFn: () => filesApi.share(file.id, { recipient_email: email.trim(), permission, expires_at: expiryToIso(expiry, custom) }),
    onSuccess: (s) => {
      const exp = EXPIRY_OPTIONS.find((o) => o.value === expiry)
      toast.success(`Shared with ${s.recipient_email}`, {
        description: `${permission === 'download' ? 'Can download' : 'View only'}${expiry === 'never' ? '' : `, expires ${expiry === 'custom' ? formatDateTime(s.expires_at!) : `in ${exp?.label}`}`}`,
      })
      setEmail('')
      refresh()
    },
    onError: (e) => {
      const err = toApiError(e)
      if (err.status === 404) setEmailError('No registered user with that email')
      else if (err.fields?.expires_at) toast.error(err.fields.expires_at)
      else setEmailError(err.detail)
    },
  })

  const inline = useMutation({
    mutationFn: ({ s, p }: { s: Share; p: Permission }) => sharesApi.update(s.id, { permission: p }),
    onSuccess: () => {
      toast.success('Permission updated')
      void qc.invalidateQueries({ queryKey: ['file-shares', file.id] })
      refresh()
    },
    onError: (e) => toast.error(toApiError(e).detail),
  })

  const submit = () => {
    setEmailError(null)
    const v = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return setEmailError('Enter a valid email address')
    if (v.toLowerCase() === user?.email) return setEmailError('You already own this file')
    if (expiry === 'custom' && (!custom || new Date(custom).getTime() <= Date.now())) return toast.error('Choose an expiry in the future')
    share.mutate()
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <Card title="Share this file" description="Recipients must have a SecureShare account.">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          className="space-y-5"
        >
          <Field label="Recipient email" error={emailError ?? undefined}>
            {(id, d) => (
              <Input
                id={id}
                aria-describedby={d}
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setEmailError(null)
                }}
                invalid={!!emailError}
                placeholder="name@example.com"
                leading={<UserPlus className="size-4" />}
              />
            )}
          </Field>
          <Field label="Permission">
            {(id) => (
              <div id={id} role="radiogroup" aria-label="Permission" className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['download', 'Can download', 'Decrypt & save'],
                    ['view', 'View only', 'Watermarked preview, no saving'],
                  ] as const
                ).map(([v, l, d]) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={permission === v}
                    onClick={() => setPermission(v)}
                    className={cn(
                      'rounded-2xl border-2 px-4 py-3 text-left transition-colors',
                      permission === v ? 'border-brand bg-brand-soft' : 'border-line hover:border-ink/25',
                    )}
                  >
                    <span className={cn('block text-[14.5px] font-semibold', permission === v && 'text-brand')}>{l}</span>
                    <span className="text-[12.5px] text-muted">{d}</span>
                  </button>
                ))}
              </div>
            )}
          </Field>
          <Field label="Expiry">{(id) => <Select id={id} value={expiry} onChange={(e) => setExpiry(e.target.value)} options={EXPIRY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))} />}</Field>
          {expiry === 'custom' && <Field label="Expires at">{(id) => <Input id={id} type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} />}</Field>}
          <Button type="submit" className="w-full" loading={share.isPending} icon={<Share2 className="size-4" />}>
            Share
          </Button>
        </form>
      </Card>

      <Card title="People with access" padded={false}>
        {sharesQ.isLoading ? (
          <SkeletonRows rows={3} />
        ) : sharesQ.isError ? (
          <ErrorState onRetry={() => void sharesQ.refetch()} />
        ) : (
          <ul className="divide-y divide-line">
            <li className="flex items-center gap-3 px-5 py-4 sm:px-6">
              <Avatar name={user?.full_name ?? 'You'} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">You (owner)</p>
                <p className="truncate text-[13px] text-muted">{user?.email}</p>
              </div>
              <Badge tone="success">Owner</Badge>
            </li>
            {sharesQ.data?.map((s) => (
              <li key={s.id} className={cn('flex flex-wrap items-center gap-3 px-5 py-4 sm:px-6', s.status !== 'active' && 'opacity-70')}>
                <Avatar name={s.recipient_name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.recipient_name}</p>
                  <p className="truncate text-[13px] text-muted">
                    {s.recipient_email} · {s.status === 'revoked' ? 'revoked' : `expires ${formatExpiry(s.expires_at).toLowerCase()}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {s.status === 'active' ? (
                    <Select
                      size="sm"
                      aria-label={`Permission for ${s.recipient_email}`}
                      value={s.permission}
                      disabled={inline.isPending}
                      onChange={(e) => inline.mutate({ s, p: e.target.value as Permission })}
                      options={[
                        { value: 'download', label: 'Can download' },
                        { value: 'view', label: 'View only' },
                      ]}
                      className="w-40"
                    />
                  ) : (
                    <StatusBadge status={s.status} />
                  )}
                  {s.status === 'active' ? (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>
                        Edit expiry
                      </Button>
                      <Button size="sm" variant="ghost" className="text-danger hover:bg-danger-soft" onClick={() => setRevoking(s)}>
                        Revoke
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="soft" icon={<RefreshCw className="size-3.5" />} onClick={() => setEditing({ ...s })}>
                      Re-activate
                    </Button>
                  )}
                </div>
              </li>
            ))}
            {!sharesQ.data?.length && <li className="px-6 py-10 text-center text-[14.5px] text-muted">Only you can access this file. Share it using the form.</li>}
          </ul>
        )}
      </Card>

      <EditShareModal share={editing} open={!!editing} reactivate={editing?.status !== 'active'} onClose={() => setEditing(null)} />
      <RevokeShareModal share={revoking} open={!!revoking} onClose={() => setRevoking(null)} />
    </div>
  )
}

/* ------------------------------------------------------------------ encryption */

function EncryptionTab({ file }: { file: FileItem }) {
  const q = useQuery({ queryKey: ['crypto', file.id], queryFn: () => filesApi.cryptoInfo(file.id) })
  if (q.isLoading) return <Skeleton className="h-80 w-full rounded-[20px]" />
  if (q.isError || !q.data) return <Card><ErrorState message={toApiError(q.error).detail} onRetry={() => void q.refetch()} /></Card>
  const c = q.data
  const padding = c.ciphertext_size - c.plaintext_size
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card title="Cryptography details" className="lg:col-span-2">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            ['Cipher suite', c.cipher_suite],
            ['Wrapped key size', `${c.wrapped_key_size} B (RSA-2048)`],
            ['Key ID', c.key_id],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-cream p-4">
              <p className="text-[13px] text-muted">{k}</p>
              <p className="mt-1 break-all font-mono text-[14px] font-semibold">{v}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Initialisation vector (IV)" description="8 random bytes, unique to this file. Not secret.">
        <HexValue value={c.iv_hex} label="Copy IV" />
      </Card>
      <Card title="HMAC tag" description="HMAC-SHA-256 over IV ‖ ciphertext.">
        <HexValue value={c.hmac_tag_hex} label="Copy tag" />
      </Card>
      <Card title="Size on disk">
        <div className="space-y-3">
          {[
            ['Plaintext', c.plaintext_size, 'bg-ink/25'],
            ['Ciphertext', c.ciphertext_size, 'bg-brand'],
          ].map(([l, v, cls]) => (
            <div key={l as string}>
              <div className="mb-1 flex justify-between text-[14px]">
                <span className="text-muted">{l}</span>
                <span className="font-mono font-medium">{(v as number).toLocaleString('en-IN')} B</span>
              </div>
              <div className="h-2 rounded-full bg-ink/[0.06]">
                <div className={cn('h-full rounded-full', cls as string)} style={{ width: `${((v as number) / c.ciphertext_size) * 100}%` }} />
              </div>
            </div>
          ))}
          <p className="pt-1 text-[13.5px] text-muted">
            +{padding} B of PKCS#7 padding rounds the file up to a whole number of 8-byte DES blocks.
          </p>
        </div>
      </Card>
      <Card title="Storage">
        <p className="font-medium">{c.storage}</p>
        <div className="mt-4 flex gap-3 rounded-2xl bg-ink p-4 text-[14px] text-bg">
          <Lock className="mt-0.5 size-5 shrink-0 text-apricot" />
          <p>
            <span className="font-semibold">Keys are never shown.</span> The DES and HMAC keys exist only in wrapped form and are unwrapped in memory during a verified download.
          </p>
        </div>
        <LinkButton to="/how-it-works?tab=upload" variant="link" className="mt-4" iconRight={<ArrowRight className="size-4" />}>
          How does this work?
        </LinkButton>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ activity */

function ActivityTab({ file }: { file: FileItem }) {
  const [pages, setPages] = useState(1)
  const q = useQuery({
    queryKey: ['file-activity', file.id, pages],
    queryFn: async () => {
      const all: AuditEvent[] = []
      let total = 0
      for (let p = 1; p <= pages; p++) {
        const r = await filesApi.activity(file.id, p)
        all.push(...r.items)
        total = r.total
      }
      return { items: all, total }
    },
  })
  const items = q.data?.items ?? []

  return (
    <Card
      title="File activity"
      description="Newest first"
      padded={false}
      action={
        <Button
          size="sm"
          variant="secondary"
          icon={<Download className="size-4" />}
          disabled={!items.length}
          onClick={() =>
            downloadCsv(
              `${file.original_name}-activity.csv`,
              items.map((e) => ({ time: e.created_at, event: e.action, actor: e.actor_email ?? 'deleted user', ip: e.ip, device: e.device, details: e.details })),
            )
          }
        >
          Export CSV
        </Button>
      }
    >
      {q.isLoading ? (
        <SkeletonRows rows={4} />
      ) : q.isError ? (
        <ErrorState onRetry={() => void q.refetch()} />
      ) : !items.length ? (
        <EmptyState icon={<ShieldCheck />} title="No activity yet" />
      ) : (
        <>
          <ol className="relative px-5 py-6 sm:px-8">
            <span className="absolute bottom-8 left-[37px] top-8 w-px bg-line sm:left-[45px]" aria-hidden />
            {items.map((e) => (
              <li key={e.id} className="relative mb-6 flex gap-4 last:mb-0">
                <span className={cn('relative z-10 mt-1 size-[18px] shrink-0 rounded-full border-4 border-surface', e.success ? 'bg-success' : 'bg-danger')} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <EventBadge action={e.action} success={e.success} />
                    <span className="text-[13px] text-muted" title={formatDateTime(e.created_at)}>
                      {formatWhen(e.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-[14.5px]">{eventSentence(e)}</p>
                  <p className="text-[12.5px] text-muted">
                    {e.ip} · {e.device}
                  </p>
                </div>
              </li>
            ))}
          </ol>
          {items.length < (q.data?.total ?? 0) && (
            <div className="border-t border-line p-4 text-center">
              <Button variant="secondary" size="sm" loading={q.isFetching} onClick={() => setPages((p) => p + 1)}>
                Load more
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

