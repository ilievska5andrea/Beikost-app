import { getRecipeById } from '../data/recipes';
import { BabyProfile, CalendarEntry, FoodItem, RecipeItem } from '../types';
import { getMealSlotLabel, normalizeMealSlot, TEXTURE_LABELS } from './labels';

export interface DailyMealNotificationPayload {
  title: string;
  body: string;
  mealsCount: number;
}

const SLOT_ORDER: Record<CalendarEntry['mealSlot'], number> = {
  Breakfast: 0,
  Midday: 1,
  Dinner: 2,
  'Snack / Taste': 3,
};

export function buildDailyMealNotificationPayload(
  dateIso: string,
  profile: BabyProfile,
  calendarEntries: CalendarEntry[],
  allFoods: FoodItem[],
  customRecipes?: RecipeItem[]
): DailyMealNotificationPayload {
  const babyName = profile.name?.trim() || 'your baby';
  const todayEntries = calendarEntries
    .filter((e) => e.date === dateIso && !e.skipped)
    .sort(
      (a, b) =>
        SLOT_ORDER[normalizeMealSlot(a.mealSlot)] -
        SLOT_ORDER[normalizeMealSlot(b.mealSlot)]
    );

  if (todayEntries.length === 0) {
    return {
      title: `Beikostzeit · Today’s food for ${babyName}`,
      body: 'No meal is scheduled yet for today. Tap to pick a food or recipe.',
      mealsCount: 0,
    };
  }

  const foodById = new Map(allFoods.map((f) => [f.id, f]));
  const summaries = todayEntries.map((entry) => {
    const slot = getMealSlotLabel(entry.mealSlot);
    const recipe = getRecipeById(entry.recipeId, customRecipes);
    const primary = entry.foodId ? foodById.get(entry.foodId) : undefined;
    const foodTitle =
      entry.customTitle || recipe?.titleEn || primary?.nameEn || 'Planned meal';
    const tex = TEXTURE_LABELS[entry.texture]?.short || entry.texture;
    return `${slot}: ${foodTitle} (${tex})`;
  });

  return {
    title: `Beikostzeit · 11:00 menu for ${babyName}`,
    body: summaries.join(' · '),
    mealsCount: todayEntries.length,
  };
}

export function getNotificationCapability() {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const permission: NotificationPermission | 'unsupported' = supported
    ? window.Notification.permission
    : 'unsupported';
  let inIframe = false;
  try {
    inIframe = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    inIframe = true;
  }
  return { supported, permission, inIframe };
}

export async function requestNotificationPermissionSafe(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (window.Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const result = await window.Notification.requestPermission();
    return result;
  } catch {
    return window.Notification.permission;
  }
}

export async function showLocalMealNotification(
  title: string,
  body: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (window.Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'beikostzeit-daily-meal',
          data: { url: '/?tab=today' },
        });
        return true;
      }
    }
  } catch {
    // Fall back to standard Notification API below
  }

  try {
    const n = new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: 'beikostzeit-daily-meal',
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function parseTimeHHMM(timeStr: string | undefined): {
  hours: number;
  minutes: number;
} {
  const match = /^(\d{1,2}):(\d{2})$/.exec((timeStr || '11:00').trim());
  const hours = match ? Math.min(23, Math.max(0, Number(match[1]))) : 11;
  const minutes = match ? Math.min(59, Math.max(0, Number(match[2]))) : 0;
  return { hours, minutes };
}

export function isTimeAtOrPast(now: Date, timeStr: string | undefined): boolean {
  const { hours, minutes } = parseTimeHHMM(timeStr);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = hours * 60 + minutes;
  return nowMinutes >= targetMinutes;
}

export function msUntilNextOccurrence(
  now: Date,
  timeStr: string | undefined
): number {
  const { hours, minutes } = parseTimeHHMM(timeStr);
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hours,
    minutes,
    0,
    0
  );
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return Math.max(1000, target.getTime() - now.getTime());
}
