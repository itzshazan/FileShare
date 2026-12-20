import { useState } from 'react'
import { ArrowUpRight, Clock, Eye, Download, RotateCcw, Undo2 } from 'lucide-react'
import { EXPIRY_OPTIONS } from '@/lib/constants'

export function Sharing() {
  const [access, setAccess] = useState('View only')
  const [expiry, setExpiry] = useState('7 days')
  const [status, setStatus] = useState<'ready' | 'sent' | 'revoked'>('ready')
  const shared = status === 'sent'
  const revoked = status === 'revoked'

  function advance() {
    if (revoked) {
      setAccess('View only')
      setExpiry('7 days')
      setStatus('ready')
    } else {
      setStatus(shared ? 'revoked' : 'sent')
    }
  }

  return (
    <form
      className="ss-demo"
      aria-label="Sharing preview"
      onSubmit={(event) => {
        event.preventDefault()
        advance()
      }}
    >
      <div>
        <img src="/home/arch.webp" alt="" />
        <b>
          Arch.jpg<small>2.4 MB</small>
        </b>
        <span>Preview</span>
      </div>
      <div>
        Share with{' '}
        <span>
          <i aria-hidden>AM</i>Aditi Mehra
        </span>
      </div>
      <label>
        Permission{' '}
        <span>
          {access === 'View only' ? <Eye /> : <Download />}
          <select value={access} disabled={status !== 'ready'} onChange={(e) => setAccess(e.target.value)}>
            <option>View only</option>
            <option>Can download</option>
          </select>
        </span>
      </label>
      <label>
        Expires in{' '}
        <span>
          <Clock />
          <select value={expiry} disabled={status !== 'ready'} onChange={(e) => setExpiry(e.target.value)}>
            {EXPIRY_OPTIONS.filter((o) => o.value !== 'custom').map((o) => (
              <option key={o.value}>{o.label}</option>
            ))}
          </select>
        </span>
      </label>
      <p role="status">{shared ? 'Access granted in this preview. No file was sent.' : revoked ? 'Access revoked in this preview.' : ''}</p>
      <button className="ss-button" type="submit">
        {shared ? (
          <>
            Revoke access <Undo2 />
          </>
        ) : revoked ? (
          <>
            Reset preview <RotateCcw />
          </>
        ) : (
          <>
            Share file <ArrowUpRight />
          </>
        )}
      </button>
    </form>
  )
}
