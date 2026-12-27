import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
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
