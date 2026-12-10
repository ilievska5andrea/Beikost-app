import { useEffect, useState } from 'react';
import { toISODate } from '../utils/dateUtils';

/**
 * Returns the current local YYYY-MM-DD date and automatically refreshes
 * when the calendar day changes, the tab gains focus, or becomes visible again.
 */
export function useTodayIso(): string {
  const [todayIso, setTodayIso] = useState<string>(() => toISODate(new Date()));

  useEffect(() => {
    const syncDate = () => {
      const next = toISODate(new Date());
      setTodayIso((prev) => (prev === next ? prev : next));
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncDate();
      }
    };

    window.addEventListener('focus', syncDate);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(syncDate, 60_000);

    return () => {
      window.removeEventListener('focus', syncDate);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, []);

  return todayIso;
}
