import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AppErrorBoundary } from './components/common/AppErrorBoundary';
import { triggerSingleChunkReload } from './lib/chunkRecovery';
import './index.css';

// Recover automatically (at most once per cooldown) if a stale tab requests a deleted Vite chunk after deploy.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    if (triggerSingleChunkReload()) {
      event.preventDefault();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);

// Defer Firebase Analytics initialization until idle so it never blocks initial paint or LCP.
const scheduleAnalytics = () => {
  void import('./lib/firebase').then((m) => m.getFirebaseAnalytics()).catch(() => undefined);
};

if (typeof window !== 'undefined') {
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(scheduleAnalytics, { timeout: 4000 });
  } else {
    window.setTimeout(scheduleAnalytics, 3000);
  }
}
