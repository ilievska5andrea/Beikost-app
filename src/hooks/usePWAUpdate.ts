import { useCallback, useEffect, useState } from 'react';

type UpdateHandler = (reloadPage?: boolean) => Promise<void>;

let needRefreshFlag = false;
let updateRunner: UpdateHandler | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function setPWARegistration(
  registration: ServiceWorkerRegistration | undefined,
  triggerUpdate: UpdateHandler
) {
  swRegistration = registration ?? null;
  updateRunner = triggerUpdate;
  if (registration?.waiting) {
    needRefreshFlag = true;
    notifyListeners();
  }
}

export function notifyPWAUpdateAvailable(triggerUpdate: UpdateHandler) {
  needRefreshFlag = true;
  updateRunner = triggerUpdate;
  notifyListeners();
}

export function usePWAUpdate() {
  const [updateAvailable, setUpdateAvailable] = useState(needRefreshFlag);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  useEffect(() => {
    const sync = () => setUpdateAvailable(needRefreshFlag);
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    if (!updateRunner) {
      window.location.reload();
      return;
    }
    setIsUpdating(true);
    try {
      await updateRunner(true);
    } finally {
      setIsUpdating(false);
    }
  }, []);

  const checkForUpdates = useCallback(async (): Promise<'update-ready' | 'up-to-date' | 'unavailable'> => {
    if (needRefreshFlag) {
      return 'update-ready';
    }
    setIsChecking(true);
    try {
      const reg =
        swRegistration ??
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration()
          : undefined);
      if (!reg) {
        return 'unavailable';
      }
      swRegistration = reg;
      await reg.update();

      const waitingOrInstalling = reg.waiting || reg.installing;
      if (reg.waiting && updateRunner) {
        notifyPWAUpdateAvailable(updateRunner);
        return 'update-ready';
      }
      if (waitingOrInstalling) {
        const becameWaiting = await new Promise<boolean>((resolve) => {
          const timeout = window.setTimeout(() => resolve(false), 5000);
          const check = () => {
            if (reg.waiting) {
              window.clearTimeout(timeout);
              resolve(true);
            } else if (waitingOrInstalling.state === 'redundant') {
              window.clearTimeout(timeout);
              resolve(false);
            }
          };
          waitingOrInstalling.addEventListener('statechange', check);
        });
        if (becameWaiting && updateRunner) {
          notifyPWAUpdateAvailable(updateRunner);
          return 'update-ready';
        }
      }
      return needRefreshFlag ? 'update-ready' : 'up-to-date';
    } catch {
      return 'unavailable';
    } finally {
      setIsChecking(false);
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    needRefreshFlag = false;
    notifyListeners();
  }, []);

  return {
    updateAvailable,
    isUpdating,
    isChecking,
    applyUpdate,
    checkForUpdates,
    dismissUpdate,
  };
}
