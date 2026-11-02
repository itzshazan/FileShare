import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

interface IntegrityState {
  fileId: string
  fileName: string
  isOwner: boolean
}

interface UIValue {
  uploadOpen: boolean
  openUpload: () => void
  closeUpload: () => void
  shortcutsOpen: boolean
  setShortcutsOpen: (v: boolean) => void
  integrity: IntegrityState | null
  showIntegrityError: (s: IntegrityState) => void
  closeIntegrity: () => void
  sidebarOpen: boolean
  setSidebarOpen: (v: boolean) => void
}

const UIContext = createContext<UIValue | null>(null)

export function UIProvider({ children }: { children: ReactNode }) {
  const [uploadOpen, setUploadOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [integrity, setIntegrity] = useState<IntegrityState | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const openUpload = useCallback(() => setUploadOpen(true), [])
  const closeUpload = useCallback(() => setUploadOpen(false), [])
  const closeIntegrity = useCallback(() => setIntegrity(null), [])

  const value = useMemo(
    () => ({
      uploadOpen,
      openUpload,
      closeUpload,
      shortcutsOpen,
      setShortcutsOpen,
      integrity,
      showIntegrityError: setIntegrity,
      closeIntegrity,
      sidebarOpen,
      setSidebarOpen,
    }),
    [uploadOpen, openUpload, closeUpload, shortcutsOpen, integrity, closeIntegrity, sidebarOpen],
  )
  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

export function useUI() {
  const ctx = useContext(UIContext)
  if (!ctx) throw new Error('useUI must be used inside <UIProvider>')
  return ctx
}
