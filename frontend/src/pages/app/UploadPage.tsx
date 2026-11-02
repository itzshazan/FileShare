import { useNavigate } from 'react-router-dom'
import { Fingerprint, KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { MAX_UPLOAD_MB } from '@/lib/constants'
import { useDocumentTitle } from '@/hooks'
import { PageHeader } from '@/components/nav/PageHeader'
import { Button } from '@/components/ui/Button'
import { Dropzone, UploadQueueList, useUploadQueue } from '@/components/files/UploadPanel'

export function UploadPage() {
  useDocumentTitle('Upload')
  const navigate = useNavigate()
  const queue = useUploadQueue()

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Files', to: '/app/files/mine' }, { label: 'Upload' }]}
        title="Upload files"
        subtitle={`Encrypt and upload files securely. Max ${MAX_UPLOAD_MB} MB per file.`}
      />
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <section className="card p-5 shadow-card sm:p-6">
          <Dropzone onFiles={queue.add} />
          <UploadQueueList queue={queue} />
          {queue.items.length > 0 && (
            <div className="mt-5 flex justify-end gap-2">
              {queue.allDone ? (
                <Button onClick={() => navigate('/app/files/mine')}>Done</Button>
              ) : (
                <>
                  <Button variant="secondary" onClick={queue.clear} disabled={queue.running}>
                    Clear
                  </Button>
                  <Button onClick={queue.start} disabled={!queue.canStart} loading={queue.running}>
                    Encrypt &amp; upload
                  </Button>
                </>
              )}
            </div>
          )}
        </section>
        <aside className="card h-fit p-6 shadow-card">
          <h2 className="font-semibold">What happens to your file</h2>
          <ol className="mt-5 space-y-4">
            {[
              { icon: Fingerprint, t: 'Fingerprinted', d: 'A SHA-256 hash of the original is recorded.' },
              { icon: Lock, t: 'Encrypted', d: 'DES-CBC with a fresh random key and IV.' },
              { icon: ShieldCheck, t: 'Tagged', d: 'HMAC-SHA-256 over IV and ciphertext.' },
              { icon: KeyRound, t: 'Key wrapped', d: 'RSA-2048 protects the file keys.' },
            ].map((s, i) => (
              <li key={s.t} className="flex gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <s.icon className="size-[18px]" />
                </span>
                <div>
                  <p className="text-[14.5px] font-semibold">
                    {i + 1}. {s.t}
                  </p>
                  <p className="text-[13.5px] text-muted">{s.d}</p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </>
  )
}
