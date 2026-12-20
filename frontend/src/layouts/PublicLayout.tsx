import { Outlet, useLocation } from 'react-router-dom'
import { PageTransition } from '@/components/nav/PageTransition'
import { Navbar } from '@/components/nav/Navbar'
import { Footer } from '@/components/nav/Footer'
import { useForceLight } from '@/hooks/useTheme'

export function PublicLayout() {
  useForceLight()
  const { pathname } = useLocation()
  if (pathname === '/') return <Outlet />
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-bg">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="flex-1">
        <PageTransition routeKey={pathname}>
          <Outlet />
        </PageTransition>
      </main>
      <Footer />
    </div>
  )
}
