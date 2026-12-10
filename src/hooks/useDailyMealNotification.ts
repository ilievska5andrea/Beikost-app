import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BabyProfile,
  CalendarEntry,
  DailyNotificationSettings,
  FoodItem,
  RecipeItem,
} from '../types';
import { toISODate } from '../utils/dateUtils';
import { useTodayIso } from './useTodayIso';
import {
  buildDailyMealNotificationPayload,
  getNotificationCapability,
  isTimeAtOrPast,
  msUntilNextOccurrence,
  requestNotificationPermissionSafe,
  showLocalMealNotification,
} from '../utils/notifications';

interface UseDailyMealNotificationParams {
  enabled: boolean;
  time: string;
  lastNotifiedDate?: string;
  profile: BabyProfile;
  calendarEntries: CalendarEntry[];
  allFoods: FoodItem[];
  customRecipes?: RecipeItem[];
  onUpdateSettings: (patch: Partial<DailyNotificationSettings>) => void;
}

export function useDailyMealNotification({
  enabled,
  time,
  lastNotifiedDate,
  profile,
  calendarEntries,
  allFoods,
  customRecipes,
  onUpdateSettings,
}: UseDailyMealNotificationParams) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    () => getNotificationCapability().permission
  );
  const [inAppReminder, setInAppReminder] = useState<{
    date: string;
    title: string;
    body: string;
  } | null>(null);
  const [dismissedDate, setDismissedDate] = useState<string | null>(null);

  const todayIso = useTodayIso();

  const todayPayload = useMemo(
    () =>
      buildDailyMealNotificationPayload(
        todayIso,
        profile,
        calendarEntries,
        allFoods,
        customRecipes
      ),
    [todayIso, profile, calendarEntries, allFoods, customRecipes]
  );

  const fireIfDue = useCallback(async () => {
    if (!enabled) return;
    const now = new Date();
    const currentIso = toISODate(now);
    if (!isTimeAtOrPast(now, time)) return;
    if (lastNotifiedDate === currentIso) return;

    const payload = buildDailyMealNotificationPayload(
      currentIso,
      profile,
      calendarEntries,
      allFoods,
      customRecipes
    );

    const cap = getNotificationCapability();
    setPermission(cap.permission);

    if (cap.permission === 'granted') {
      await showLocalMealNotification(payload.title, payload.body);
    }

    if (dismissedDate !== currentIso) {
      setInAppReminder({
        date: currentIso,
        title: payload.title,
        body: payload.body,
      });
    }

    onUpdateSettings({ lastNotifiedDate: currentIso });
  }, [
    allFoods,
    calendarEntries,
    customRecipes,
    dismissedDate,
    enabled,
    lastNotifiedDate,
    onUpdateSettings,
    profile,
    time,
  ]);

  useEffect(() => {
    if (!enabled) return;

    // Immediate check on mount / focus / visibility change
    void fireIfDue();

    const now = new Date();
    const delay = msUntilNextOccurrence(now, time);
    const timeoutId = window.setTimeout(() => {
      void fireIfDue();
    }, Math.min(delay, 2147483647));

    // Also poll every 30s while open so clock transitions to 11:00 trigger reliably
    const intervalId = window.setInterval(() => {
      void fireIfDue();
    }, 30000);

    const handleVisible = () => {
      if (document.visibilityState === 'visible') {
        void fireIfDue();
      }
    };
    window.addEventListener('focus', handleVisible);
    document.addEventListener('visibilitychange', handleVisible);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisible);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [enabled, fireIfDue, time]);

  const toggleNotifications = useCallback(
    async (nextEnabled: boolean) => {
      if (!nextEnabled) {
        onUpdateSettings({ enabled: false });
        setInAppReminder(null);
        return { ok: true, permission };
      }

      const nextPerm = await requestNotificationPermissionSafe();
      setPermission(nextPerm);
      onUpdateSettings({ enabled: true, time: time || '11:00' });
      return { ok: true, permission: nextPerm };
    },
    [onUpdateSettings, permission, time]
  );

  const triggerTestNotification = useCallback(async () => {
    let currentPerm = getNotificationCapability().permission;
    if (currentPerm === 'default') {
      currentPerm = await requestNotificationPermissionSafe();
    }
    setPermission(currentPerm);

    let sentOS = false;
    if (currentPerm === 'granted') {
      sentOS = await showLocalMealNotification(todayPayload.title, todayPayload.body);
    }

    setInAppReminder({
      date: todayIso,
      title: todayPayload.title,
      body: todayPayload.body,
    });

    return { sentOS, permission: currentPerm, payload: todayPayload };
  }, [todayIso, todayPayload]);

  const dismissInAppReminder = useCallback(() => {
    if (inAppReminder) {
      setDismissedDate(inAppReminder.date);
    }
    setInAppReminder(null);
  }, [inAppReminder]);

  return {
    permission,
    capability: getNotificationCapability(),
    todayPayload,
    inAppReminder,
    dismissInAppReminder,
    toggleNotifications,
    triggerTestNotification,
  };
}
