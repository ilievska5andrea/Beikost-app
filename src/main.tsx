import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { notifyPWAUpdateAvailable, setPWARegistration } from './hooks/usePWAUpdate';
import './index.css';

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    notifyPWAUpdateAvailable(updateSW);
  },
  onRegisteredSW(_swUrl, registration) {
    setPWARegistration(registration, updateSW);
    if (!registration) return;

    const triggerCheck = () => {
      if (!navigator.onLine) return;
      void registration.update().catch(() => {});
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerCheck();
      }
    });
    window.addEventListener('focus', triggerCheck);
    window.setInterval(triggerCheck, 30 * 60 * 1000);
  },
});

createRoot(document.getElementById('root')!).render(<App />);
