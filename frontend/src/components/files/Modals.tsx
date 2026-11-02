import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { CloudUpload, Pencil, ShieldAlert, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { extOf } from '@/lib/format'
import { EXPIRY_OPTIONS, expiryToIso } from '@/lib/constants'
import { filesApi, sharesApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import type { FileItem, Permission, Share } from '@/api/types'
import { useUI } from '@/state/ui'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog, Modal } from '@/components/ui/Modal'
import { Field, Input, Select } from '@/components/ui/Field'
import { Dropzone, UploadQueueList, useUploadQueue } from './UploadPanel'
import { useRefreshFiles } from './useFileActions'

/* ------------------------------------------------------------------ upload */

export function UploadModal() {
  const { uploadOpen, closeUpload } = useUI()
  const queue = useUploadQueue()
  const [confirmCancel, setConfirmCancel] = useState(false)

  const close = () => {
    if (queue.running) return setConfirmCancel(true)
    queue.clear()
    closeUpload()
  }

  return (
    <>
      <Modal
        open={uploadOpen}
        onClose={close}
        title="Upload files"
        description="Files are encrypted on the server before they are stored."
        icon={<CloudUpload className="size-5" />}
        size="lg"
        footer={
          queue.allDone ? (
            <Button onClick={close}>Done</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button onClick={queue.start} disabled={!queue.canStart} loading={queue.running}>
                Encrypt &amp; upload
              </Button>
            </>
          )
        }
      >
        <Dropzone onFiles={queue.add} compact={queue.items.length > 0} />
        <UploadQueueList
          queue={queue}
          onNavigate={() => {
            queue.clear()
            closeUpload()
          }}
        />
      </Modal>
      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => {
          queue.cancel()
          setConfirmCancel(false)
          queue.clear()
          closeUpload()
        }}
        title="Cancel remaining uploads?"
        description="The file currently uploading will finish; files still waiting will not be uploaded."
        confirmLabel="Cancel uploads"
      />
    </>
  )
}

/* ------------------------------------------------------------------ rename */

export function RenameModal({ file, open, onClose }: { file: Pick<FileItem, 'id' | 'original_name'> | null; open: boolean; onClose: () => void }) {
  const refresh = useRefreshFiles()
  const ext = file ? extOf(file.original_name) : ''
  const base = file ? file.original_name.slice(0, file.original_name.length - ext.length) : ''
  const [name, setName] = useState(base)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setName(base)
      setError(null)
    }
  }, [open, base])

  const m = useMutation({
    mutationFn: () => filesApi.rename(file!.id, `${name.trim()}${ext}`),
    onSuccess: () => {
      toast.success('File renamed')
      refresh()
      onClose()
    },
    onError: (e) => {
      const err = toApiError(e)
      setError(err.fields?.original_name ?? err.detail)
    },
  })

  const submit = () => {
    const n = name.trim()
    if (!n) return setError('Enter a file name')
    if (/[\\/:*?"<>|]/.test(n)) return setError('Remove the characters \\ / : * ? " < > |')
    m.mutate()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Rename file"
      icon={<Pencil className="size-5" />}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={m.isPending} disabled={!name.trim() || `${name.trim()}${ext}` === file?.original_name}>
            Save name
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Field label="New file name" error={error ?? undefined} hint="The extension stays the same.">
          {(id, d) => (
            <div className="flex items-stretch">
              <Input id={id} aria-describedby={d} value={name} onChange={(e) => setName(e.target.value)} invalid={!!error} className="rounded-r-none" maxLength={240} />
              <span className="flex items-center rounded-r-xl border border-l-0 border-line-strong bg-cream px-3.5 font-mono text-[14px] text-muted">{ext}</span>
            </div>
          )}
        </Field>
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------------ delete */

export function DeleteFileModal({
  file,
  open,
  onClose,
  requireName,
  onDeleted,
}: {
  file: Pick<FileItem, 'id' | 'original_name'> | null
  open: boolean
  onClose: () => void
  requireName?: boolean
  onDeleted?: () => void
}) {
  const refresh = useRefreshFiles()
  const [typed, setTyped] = useState('')
  useEffect(() => {
    if (open) setTyped('')
  }, [open])
  const m = useMutation({
    mutationFn: () => filesApi.remove(file!.id),
    onSuccess: () => {
      toast.success('File deleted permanently')
      refresh()
      onClose()
      onDeleted?.()
    },
    onError: (e) => toast.error(toApiError(e).detail),
  })
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => m.mutate()}
      loading={m.isPending}
      icon={<Trash2 className="size-5" />}
      title="Delete file"
      description={
        <>
          This permanently destroys <strong className="text-ink">{file?.original_name}</strong> and its keys. Anyone it was shared with loses access.
        </>
      }
      confirmLabel="Delete file"
      confirmDisabled={requireName && typed !== file?.original_name}
    >
      {requireName && (
        <Field label={<>Type the file name to confirm</>}>
          {(id) => <Input id={id} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={file?.original_name} autoComplete="off" />}
        </Field>
      )}
    </ConfirmDialog>
  )
}

export function BulkDeleteModal({ ids, open, onClose, onDone }: { ids: string[]; open: boolean; onClose: () => void; onDone: () => void }) {
  const refresh = useRefreshFiles()
  const m = useMutation({
    mutationFn: async () => {
      for (const id of ids) await filesApi.remove(id)
    },
    onSuccess: () => {
      toast.success(`${ids.length} file${ids.length === 1 ? '' : 's'} deleted permanently`)
      refresh()
      onDone()
      onClose()
    },
    onError: (e) => {
      toast.error(toApiError(e).detail)
      refresh()
    },
  })
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => m.mutate()}
      loading={m.isPending}
      icon={<Trash2 className="size-5" />}
      title={`Delete ${ids.length} file${ids.length === 1 ? '' : 's'}?`}
      description="This permanently destroys the selected files and their keys. This can’t be undone."
      confirmLabel="Delete selected"
    />
  )
}

/* ------------------------------------------------------------------ edit share */

const EXPIRY_SELECT = EXPIRY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))

export function EditShareModal({ share, open, onClose, reactivate }: { share: Share | null; open: boolean; onClose: () => void; reactivate?: boolean }) {
  const refresh = useRefreshFiles()
  const [permission, setPermission] = useState<Permission>('download')
  const [expiry, setExpiry] = useState('keep')
  const [custom, setCustom] = useState('')

  useEffect(() => {
    if (open && share) {
      setPermission(share.permission)
      setExpiry(reactivate || share.status === 'expired' ? '7d' : 'keep')
      setCustom('')
    }
  }, [open, share, reactivate])

  const m = useMutation({
    mutationFn: () => {
      const body: { permission: Permission; expires_at?: string | null; revoked?: boolean } = { permission }
      if (expiry !== 'keep') body.expires_at = expiryToIso(expiry, custom)
      if (reactivate) body.revoked = false
      return sharesApi.update(share!.id, body)
    },
    onSuccess: () => {
      toast.success(reactivate ? 'Access re-activated' : 'Sharing updated')
      refresh()
      onClose()
    },
    onError: (e) => toast.error(toApiError(e).detail),
  })

  const options = [...(share?.expires_at && share.status === 'active' && !reactivate ? [{ value: 'keep', label: 'Keep current expiry' }] : []), ...EXPIRY_SELECT]
  const customInvalid = expiry === 'custom' && (!custom || new Date(custom).getTime() <= Date.now())

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={reactivate ? 'Re-activate access' : 'Edit sharing'}
      description={share ? `${share.file_name} · ${share.recipient_email}` : undefined}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => m.mutate()} loading={m.isPending} disabled={customInvalid}>
            {reactivate ? 'Re-activate' : 'Save changes'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Field label="Permission">
          {(id) => (
            <Select
              id={id}
              value={permission}
              onChange={(e) => setPermission(e.target.value as Permission)}
              options={[
                { value: 'download', label: 'Can download' },
                { value: 'view', label: 'View only' },
              ]}
            />
          )}
        </Field>
        <Field label="Expiry">{(id) => <Select id={id} value={options.some((o) => o.value === expiry) ? expiry : options[0]!.value} onChange={(e) => setExpiry(e.target.value)} options={options} />}</Field>
        {expiry === 'custom' && (
          <Field label="Expires at" error={custom && customInvalid ? 'Choose a time in the future' : undefined}>
            {(id) => <Input id={id} type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} invalid={!!custom && customInvalid} />}
          </Field>
        )}
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ revoke */

export function useRevokeShare() {
  const refresh = useRefreshFiles()
  return useMutation({
    mutationFn: (share: Share) => sharesApi.remove(share.id),
    onSuccess: (_d, share) => {
      refresh()
      toast.success('Access revoked', {
        description: `${share.recipient_email} can no longer open ${share.file_name}.`,
        duration: 5000,
        action: {
          label: 'Undo',
          onClick: () => {
            void sharesApi.update(share.id, { revoked: false }).then(() => {
              refresh()
              toast.success('Access restored')
            })
          },
        },
      })
    },
    onError: (e) => toast.error(toApiError(e).detail),
  })
}

export function RevokeShareModal({ share, open, onClose }: { share: Share | null; open: boolean; onClose: () => void }) {
  const revoke = useRevokeShare()
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => share && revoke.mutate(share, { onSuccess: onClose })}
      loading={revoke.isPending}
      title="Revoke access"
      description={
        <>
          <strong className="text-ink">{share?.recipient_email}</strong> will no longer be able to access <strong className="text-ink">{share?.file_name}</strong>.
        </>
      }
      confirmLabel="Revoke access"
    />
  )
}

/* ------------------------------------------------------------------ integrity failure */

export function IntegrityErrorModal() {
  const { integrity, closeIntegrity } = useUI()
  const navigate = useNavigate()
  return (
    <Modal
      open={!!integrity}
      onClose={closeIntegrity}
      tone="danger"
      icon={<ShieldAlert className="size-5" />}
      title="Integrity check failed"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={closeIntegrity}>
            Close
          </Button>
          {integrity?.isOwner && (
            <Button
              variant="danger"
              onClick={() => {
                const id = integrity.fileId
                closeIntegrity()
                navigate(`/app/files/${id}/activity`)
              }}
            >
              View activity
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3 text-[15px] text-ink-soft">
        <p>
          The stored copy of <strong className="text-ink">{integrity?.fileName}</strong> may have been modified. Its HMAC-SHA-256 tag no longer matches.
        </p>
        <ul className="space-y-1.5 rounded-2xl bg-danger-soft p-4 text-[14px] text-danger">
          <li>• The download was blocked; nothing was decrypted.</li>
          <li>• The event was logged as INTEGRITY_FAILURE.</li>
          <li>• The owner has been notified.</li>
        </ul>
      </div>
    </Modal>
  )
}
