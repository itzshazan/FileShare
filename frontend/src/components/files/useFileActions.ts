import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { filesApi } from '@/api/endpoints'
import { toApiError } from '@/api/client'
import { saveBlob } from '@/lib/csv'
import { useUI } from '@/state/ui'
import type { FileItem } from '@/api/types'

/** Download with the "Decrypting & verifying…" state and the integrity-failure modal on 422. */
export function useDownload() {
  const { showIntegrityError } = useUI()
  const qc = useQueryClient()
  const [busyId, setBusyId] = useState<string | null>(null)

  const download = useCallback(
    async (file: Pick<FileItem, 'id' | 'original_name' | 'permission'>) => {
      setBusyId(file.id)
      try {
        const blob = await filesApi.download(file.id)
        saveBlob(blob, file.original_name)
        toast.success(`${file.original_name} decrypted & verified`, { description: 'HMAC and SHA-256 checks passed.' })
        return true
      } catch (e) {
        const err = toApiError(e)
        if (err.status === 422) {
          showIntegrityError({ fileId: file.id, fileName: file.original_name, isOwner: file.permission === 'owner' })
        } else {
          toast.error(err.detail)
        }
        return false
      } finally {
        setBusyId(null)
        void qc.invalidateQueries({ queryKey: ['notifications'] })
        void qc.invalidateQueries({ queryKey: ['file-activity', file.id] })
      }
    },
    [showIntegrityError, qc],
  )

  return { download, busyId }
}

/** Invalidate every list that can show files or shares. */
export function useRefreshFiles() {
  const qc = useQueryClient()
  return useCallback(() => {
    for (const key of ['files', 'shared-with-me', 'outgoing', 'dashboard', 'file', 'file-shares', 'file-activity', 'audit', 'notifications']) {
      void qc.invalidateQueries({ queryKey: [key] })
    }
  }, [qc])
}
