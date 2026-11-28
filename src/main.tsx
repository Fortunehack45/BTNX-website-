import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import './index.css';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ErrorBoundary from './components/ErrorBoundary';
import { initAdaptiveFavicon } from './utils/faviconController';

initAdaptiveFavicon();

const SupportPortalApp = lazy(() => import('../support/src/App.tsx'));
const AdminApp = lazy(() => import('../admin/src/App.tsx'));

// Suppress unhandled rejections/errors caused by browser extensions (e.g. MetaMask, Wallet injected scripts)
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason?.message || String(event.reason || '');
  if (
    reason.toLowerCase().includes('metamask') ||
    reason.toLowerCase().includes('ethereum') ||
    reason.toLowerCase().includes('wallet') ||
    reason.toLowerCase().includes('provider')
  ) {
    event.preventDefault();
  }
});

window.addEventListener('error', (event) => {
  const msg = event.message || '';
  if (
    msg.toLowerCase().includes('metamask') ||
    msg.toLowerCase().includes('ethereum') ||
    msg.toLowerCase().includes('wallet')
  ) {
    event.preventDefault();
  }
});

// Restore active route on reload if preview container resets pathname to "/"
try {
  const currentFull = window.location.pathname + window.location.search + window.location.hash;
  if (window.location.pathname === '/' && !window.location.search && !window.location.hash) {
    const savedRoute =
      sessionStorage.getItem('btnx_last_route') ||
      localStorage.getItem('btnx_last_route');
    if (
      savedRoute &&
      savedRoute !== '/' &&
      savedRoute.startsWith('/') &&
      !savedRoute.startsWith('/admin') &&
      !savedRoute.startsWith('/support-staff')
    ) {
      window.history.replaceState(null, '', savedRoute);
    }
  } else if (
    !window.location.pathname.startsWith('/admin') &&
    !window.location.pathname.startsWith('/support-staff')
  ) {
    sessionStorage.setItem('btnx_last_route', currentFull);
    localStorage.setItem('btnx_last_route', currentFull);
  }
} catch {
  // Ignore storage access errors in restricted modes
}

const currentPathname = window.location.pathname;
const isSupportStaffRoot =
  currentPathname === '/support-staff' ||
  currentPathname.startsWith('/support-staff/') ||
  currentPathname === '/support/staff' ||
  currentPathname.startsWith('/support/staff/');
const isAdminRoot = currentPathname === '/admin' || currentPathname.startsWith('/admin/');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={<div className="min-h-screen bg-[#F3F2EE] dark:bg-[#0B0B0C]" />}>
        {isAdminRoot ? (
          <AdminApp />
        ) : (
          <ThemeProvider>
            <AuthProvider>
              <BrowserRouter>
                {isSupportStaffRoot ? <SupportPortalApp /> : <App />}
              </BrowserRouter>
            </AuthProvider>
          </ThemeProvider>
        )}
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
);
