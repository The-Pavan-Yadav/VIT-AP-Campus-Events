import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { getFirebaseAnalytics, verifyFirebaseConnectivity } from './lib/firebase';

void getFirebaseAnalytics();

if (import.meta.env.DEV) {
  void verifyFirebaseConnectivity().then((report) => {
    console.info('[Firebase]', report);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
