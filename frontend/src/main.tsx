import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import '@fontsource-variable/figtree'
import '@fontsource/besley/400.css'
import '@fontsource/besley/400-italic.css'
import '@fontsource/besley/500.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import './index.css'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import { UIProvider } from './state/ui'
import type { ApiError } from './api/types'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (count, error) => {
        const status = (error as unknown as ApiError)?.status ?? 0
        return status >= 500 || status === 0 ? count < 1 : false
      },
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <UIProvider>
            <App />
            <Toaster
              position="bottom-right"
              closeButton
              toastOptions={{
                classNames: {
                  toast: '!rounded-2xl !border !border-line !bg-surface !text-ink !shadow-lift !font-sans',
                  description: '!text-muted',
                  actionButton: '!bg-ink !text-bg !rounded-full',
                },
              }}
            />
          </UIProvider>
        </AuthProvider>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
)
