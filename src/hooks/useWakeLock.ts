import { useCallback, useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Wraps the Screen Wake Lock API (supported on Android Chrome) so parents can
 * keep their screen awake while preparing recipes or checking food safety steps.
 */
export function useWakeLock() {
  const isSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof (navigator as unknown as NavigatorWithWakeLock).wakeLock?.request === 'function';

  const [isActive, setIsActive] = useState(false);
  const wantActiveRef = useRef(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  const requestLock = useCallback(async () => {
    if (!isSupported) return false;
    try {
      const sentinel = await (
        navigator as unknown as NavigatorWithWakeLock
      ).wakeLock!.request('screen');
      sentinelRef.current = sentinel;
      setIsActive(true);
      sentinel.addEventListener?.('release', () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setIsActive(false);
        }
      });
      return true;
    } catch {
      setIsActive(false);
      return false;
    }
  }, [isSupported]);

  const releaseLock = useCallback(async () => {
    wantActiveRef.current = false;
    const current = sentinelRef.current;
    sentinelRef.current = null;
    setIsActive(false);
    if (current && !current.released) {
      try {
        await current.release();
      } catch {
        // Ignore release errors when document is already backgrounded
      }
    }
  }, []);

  const toggle = useCallback(async () => {
    if (wantActiveRef.current) {
      await releaseLock();
    } else {
      wantActiveRef.current = true;
      await requestLock();
    }
  }, [releaseLock, requestLock]);

  useEffect(() => {
    if (!isSupported) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && wantActiveRef.current && !sentinelRef.current) {
        void requestLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      wantActiveRef.current = false;
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        void current.release().catch(() => {});
      }
    };
  }, [isSupported, requestLock]);

  return {
    isSupported,
    isActive,
    toggle,
    releaseLock,
  };
}
