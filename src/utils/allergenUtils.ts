import { ALLERGEN_GUIDES } from '../data/allergens';
import { getRecipeById } from '../data/recipes';
import {
  AllergenTracking,
  CalendarEntry,
  FoodItem,
  FoodTrackingRecord,
  MealReactionOutcome,
  RecipeItem,
  SymptomTag,
  TextureOption,
} from '../types';
import { isValidISODate, parseISODate } from './dateUtils';
import { normalizeOutcome, normalizeTexture } from './labels';

export interface ScheduledAllergenOnDate {
  allergenId: string;
  labelEn: string;
  entryTitle: string;
}

const ALLERGEN_LABEL_BY_ID = new Map(ALLERGEN_GUIDES.map((a) => [a.id, a.nameEn]));

function getAllergenLabel(allergenId: string): string {
  return ALLERGEN_LABEL_BY_ID.get(allergenId) || allergenId;
}

export function getEntryFoodIds(
  entry: CalendarEntry,
  customRecipes?: RecipeItem[]
): string[] {
  if (entry.foodIds && entry.foodIds.length > 0) return entry.foodIds;
  if (entry.recipeId) {
    const rec = getRecipeById(entry.recipeId, customRecipes);
    if (rec) return rec.foodIds;
  }
  return entry.foodId ? [entry.foodId] : [];
}

export function getEntryAllergenIds(
  entry: CalendarEntry,
  allFoods: FoodItem[],
  foodById?: ReadonlyMap<string, FoodItem>,
  customRecipes?: RecipeItem[]
): string[] {
  const found = new Set<string>();
  if (entry.allergenId) {
    found.add(entry.allergenId);
  }
  const foodMap = foodById ?? new Map(allFoods.map((f) => [f.id, f]));
  const ids = getEntryFoodIds(entry, customRecipes);
  for (const id of ids) {
    const food = foodMap.get(id);
    if (food?.isCommonAllergen && food.allergenId) {
      found.add(food.allergenId);
    }
  }
  return Array.from(found);
}

export function getAllergensOnDate(
  date: string,
  calendarEntries: CalendarEntry[],
  allFoods: FoodItem[],
  customRecipes?: RecipeItem[]
): ScheduledAllergenOnDate[] {
  const entries = calendarEntries.filter((e) => e.date === date && !e.skipped);
  if (entries.length === 0) return [];
  const foodMap = new Map(allFoods.map((f) => [f.id, f]));
  const byAllergen = new Map<string, ScheduledAllergenOnDate>();

  for (const entry of entries) {
    const ids = getEntryAllergenIds(entry, allFoods, foodMap, customRecipes);
    if (ids.length === 0) continue;
    const rec = getRecipeById(entry.recipeId, customRecipes);
    const primary = entry.foodId ? foodMap.get(entry.foodId) : undefined;
    const entryTitle =
      entry.customTitle || rec?.titleEn || primary?.nameEn || 'Scheduled meal';

    for (const allergenId of ids) {
      if (!byAllergen.has(allergenId)) {
        byAllergen.set(allergenId, {
          allergenId,
          labelEn: getAllergenLabel(allergenId),
          entryTitle,
        });
      }
    }
  }

  return Array.from(byAllergen.values());
}

export function checkAllergenStackingWarning(
  date: string,
  incomingAllergenIds: string[],
  calendarEntries: CalendarEntry[],
  allFoods: FoodItem[],
  allergenTracking: Record<string, AllergenTracking>,
  customRecipes?: RecipeItem[]
): { hasConflict: boolean; existingLabels: string[]; message: string } | null {
  if (!date || incomingAllergenIds.length === 0) return null;

  const existingOnDate = getAllergensOnDate(date, calendarEntries, allFoods, customRecipes);
  const conflicting = existingOnDate.filter(
    (item) => !incomingAllergenIds.includes(item.allergenId)
  );

  if (conflicting.length === 0) return null;

  const anyUnintroduced =
    incomingAllergenIds.some((id) => !allergenTracking[id]?.introduced) ||
    conflicting.some((c) => !allergenTracking[c.allergenId]?.introduced);

  const labels = conflicting.map((c) => c.labelEn);
  const existingStr = labels.join(' & ');

  if (anyUnintroduced) {
    return {
      hasConflict: true,
      existingLabels: labels,
      message: `${existingStr} is already scheduled on this date. Consider introducing new common allergens on separate days so any reaction is easier to trace.`,
    };
  }

  return {
    hasConflict: true,
    existingLabels: labels,
    message: `${existingStr} is also scheduled on this date (both marked introduced).`,
  };
}

export function getDaysBetween(fromIso: string, toIso: string): number {
  if (!isValidISODate(fromIso) || !isValidISODate(toIso)) return 0;
  const from = parseISODate(fromIso);
  const to = parseISODate(toIso);
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}

export interface AllergenRotationStatus {
  introduced: boolean;
  firstIntroducedDate?: string;
  lastOfferedDate?: string;
  daysSinceLastOffered: number | null;
  status: 'not_introduced' | 'in_rotation' | 'due_soon' | 'overdue';
  statusLabel: string;
}

export function getAllergenRotationStatus(
  allergenId: string,
  linkedFoodId: string,
  allergenTracking: Record<string, AllergenTracking>,
  calendarEntries: CalendarEntry[],
  foodTracking: Record<string, FoodTrackingRecord>,
  todayIso: string,
  allFoods?: FoodItem[],
  customRecipes?: RecipeItem[]
): AllergenRotationStatus {
  const track = allergenTracking[allergenId];
  const dates: string[] = [];

  if (track?.firstIntroducedDate) dates.push(track.firstIntroducedDate);
  if (track?.lastOfferedDate) dates.push(track.lastOfferedDate);

  const matchingFoodIds = new Set<string>([linkedFoodId]);
  if (allFoods) {
    for (const f of allFoods) {
      if (f.allergenId === allergenId) {
        matchingFoodIds.add(f.id);
      }
    }
  }

  for (const fId of matchingFoodIds) {
    const rec = foodTracking[fId];
    if (!rec || !Array.isArray(rec.trials)) continue;
    for (const t of rec.trials) {
      if (
        t &&
        t.outcome !== 'not_offered' &&
        t.outcome !== 'possible_reaction' &&
        t.outcome !== 'refused'
      ) {
        dates.push(t.date);
      }
    }
  }

  for (const e of calendarEntries) {
    if (!e || !e.completed || e.skipped || e.outcome === 'possible_reaction' || e.outcome === 'refused') {
      continue;
    }
    if (e.allergenId === allergenId) {
      dates.push(e.date);
      continue;
    }
    const ids = getEntryFoodIds(e, customRecipes);
    if (ids.some((id) => matchingFoodIds.has(id))) {
      dates.push(e.date);
    }
  }

  const validDates = Array.from(new Set(dates.filter((d) => isValidISODate(d)))).sort();
  const introduced = Boolean(track?.introduced || validDates.length > 0);
  const firstIntroducedDate =
    validDates[0] || (isValidISODate(track?.firstIntroducedDate) ? track?.firstIntroducedDate : undefined);
  const lastOfferedDate =
    validDates[validDates.length - 1] ||
    (isValidISODate(track?.lastOfferedDate) ? track?.lastOfferedDate : undefined);

  if (!introduced) {
    return {
      introduced: false,
      firstIntroducedDate: undefined,
      lastOfferedDate: undefined,
      daysSinceLastOffered: null,
      status: 'not_introduced',
      statusLabel: 'Not introduced yet',
    };
  }

  if (!lastOfferedDate) {
    return {
      introduced: true,
      firstIntroducedDate,
      lastOfferedDate: undefined,
      daysSinceLastOffered: null,
      status: 'due_soon',
      statusLabel: 'Introduced · log next offer to track rotation',
    };
  }

  const daysSince = getDaysBetween(lastOfferedDate, todayIso);
  if (daysSince <= 5) {
    return {
      introduced: true,
      firstIntroducedDate,
      lastOfferedDate,
      daysSinceLastOffered: Math.max(0, daysSince),
      status: 'in_rotation',
      statusLabel:
        daysSince <= 0
          ? 'Offered today · in rotation'
          : `Offered ${daysSince}d ago · in rotation`,
    };
  }

  if (daysSince <= 10) {
    return {
      introduced: true,
      firstIntroducedDate,
      lastOfferedDate,
      daysSinceLastOffered: daysSince,
      status: 'due_soon',
      statusLabel: `Last offered ${daysSince}d ago · offer again soon`,
    };
  }

  return {
    introduced: true,
    firstIntroducedDate,
    lastOfferedDate,
    daysSinceLastOffered: daysSince,
    status: 'overdue',
    statusLabel: `Last offered ${daysSince}d ago · keep in rotation`,
  };
}

export interface AllergenExposureEvent {
  id: string;
  date: string;
  foodId: string;
  foodName: string;
  texture: TextureOption;
  outcome: MealReactionOutcome;
  symptoms?: SymptomTag[];
  notes?: string;
}

export interface AllergenExposureHistorySummary {
  events: AllergenExposureEvent[];
  toleratedCount: number;
  reactionCount: number;
  refusedCount: number;
  repeatedlyTolerated: boolean;
  toleranceBadgeText: string;
}

export function getAllergenExposureHistory(
  allergenId: string,
  linkedFoodId: string,
  allFoods: FoodItem[],
  foodTracking: Record<string, FoodTrackingRecord>,
  calendarEntries: CalendarEntry[],
  customRecipes?: RecipeItem[]
): AllergenExposureHistorySummary {
  const foodById = new Map(allFoods.map((f) => [f.id, f]));
  const matchingFoods = allFoods.filter(
    (f) => f.id === linkedFoodId || f.allergenId === allergenId
  );
  const matchingIds = new Set(matchingFoods.map((f) => f.id));
  const seenKey = new Set<string>();
  const events: AllergenExposureEvent[] = [];

  for (const food of matchingFoods) {
    const rec = foodTracking[food.id];
    if (!rec || !Array.isArray(rec.trials)) continue;
    for (const trial of rec.trials) {
      if (!trial || typeof trial !== 'object') continue;
      const dedupeKey = trial.fromCalendarEntryId
        ? `cal:${trial.fromCalendarEntryId}:${food.id}`
        : `trial:${trial.id}`;
      if (seenKey.has(dedupeKey)) continue;
      seenKey.add(dedupeKey);
      events.push({
        id: trial.id,
        date: String(trial.date || ''),
        foodId: food.id,
        foodName: food.nameEn,
        texture: normalizeTexture(trial.texture, food.defaultTexture),
        outcome: normalizeOutcome(trial.outcome, 'accepted'),
        symptoms: Array.isArray(trial.symptoms) ? trial.symptoms : undefined,
        notes: trial.notes,
      });
    }
  }

  for (const entry of calendarEntries) {
    if (!entry || entry.skipped) continue;
    if (!entry.completed && entry.outcome === 'not_offered') continue;
    const ids = getEntryFoodIds(entry, customRecipes);
    const matchedId = ids.find((id) => matchingIds.has(id));
    const matchesAllergen = entry.allergenId === allergenId || Boolean(matchedId);
    if (!matchesAllergen) continue;

    const targetFoodId = matchedId || linkedFoodId;
    const dedupeKey = `cal:${entry.id}:${targetFoodId}`;
    if (seenKey.has(dedupeKey)) continue;
    seenKey.add(dedupeKey);

    const foodObj = foodById.get(targetFoodId);
    events.push({
      id: entry.id,
      date: String(entry.date || ''),
      foodId: targetFoodId,
      foodName: entry.customTitle || foodObj?.nameEn || getAllergenLabel(allergenId),
      texture: normalizeTexture(entry.texture, foodObj?.defaultTexture || 'puree'),
      outcome: entry.outcome === 'not_offered' ? 'accepted' : normalizeOutcome(entry.outcome, 'accepted'),
      symptoms: Array.isArray(entry.symptoms) ? entry.symptoms : undefined,
      notes: entry.notes,
    });
  }

  events.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const toleratedCount = events.filter(
    (e) => e.outcome === 'loved' || e.outcome === 'accepted'
  ).length;
  const reactionCount = events.filter((e) => e.outcome === 'possible_reaction').length;
  const refusedCount = events.filter((e) => e.outcome === 'refused').length;
  const repeatedlyTolerated = toleratedCount >= 3 && reactionCount === 0;

  let toleranceBadgeText = 'Not exposed yet';
  if (reactionCount > 0) {
    toleranceBadgeText = `Caution · ${reactionCount} reaction${reactionCount === 1 ? '' : 's'} logged`;
  } else if (repeatedlyTolerated) {
    toleranceBadgeText = `Repeatedly tolerated (${toleratedCount}×)`;
  } else if (toleratedCount > 0) {
    toleranceBadgeText = `Tried ${toleratedCount}× (repeat to confirm tolerance)`;
  } else if (events.length > 0) {
    toleranceBadgeText = `${events.length} attempt${events.length === 1 ? '' : 's'} logged`;
  }

  return {
    events,
    toleratedCount,
    reactionCount,
    refusedCount,
    repeatedlyTolerated,
    toleranceBadgeText,
  };
}
