import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALLERGEN_GUIDES } from '../data/allergens';
import { INITIAL_FOODS } from '../data/foods';
import {
  buildUpcomingScheduleForProfile,
  createCleanOnboardingState,
  createEmptyAllergenTracking,
  createEmptyFoodTracking,
  createFreshAppState,
  createInitialAppState,
} from '../data/initialPlan';
import { getRecipeById, mergeRecipes } from '../data/recipes';
import {
  AllergenTracking,
  AppState,
  BabyProfile,
  CalendarEntry,
  CookingMethodGuide,
  DailyNotificationSettings,
  FoodItem,
  FoodTrackingRecord,
  FoodTrialEntry,
  MealReactionOutcome,
  PediatricianAdvice,
  RecipeItem,
  ShoppingCategory,
  ShoppingItem,
  SymptomTag,
  TextureOption,
} from '../types';
import { addDays, isValidISODate, sanitizeISODate, toISODate } from '../utils/dateUtils';
import {
  formatCombinedMealTitle,
  normalizeMealSlot,
  normalizeOutcome,
  normalizeSymptomTags,
  normalizeTexture,
} from '../utils/labels';
import {
  getDefaultTextureForProfile,
  normalizeFeedingApproach,
  normalizeFeedingGoal,
  normalizeMilkSource,
} from '../utils/profileLogic';
import { findMatchingRecipeForFoods } from '../utils/recommendationUtils';

const STORAGE_KEY = 'beikostzeit_leon_v1';
const CORRUPT_BACKUP_KEY = 'beikostzeit_leon_v1_corrupt_backup';

const VALID_FOOD_CATEGORIES = new Set<FoodItem['category']>([
  'Vegetables',
  'Fruits',
  'Meat',
  'Fish',
  'Legumes',
  'Cereals & Carbohydrates',
  'Dairy',
  'Other Foods & Allergens',
  'Oils, Herbs & Ingredients',
]);

const VALID_RECIPE_CATEGORIES = new Set<RecipeItem['category']>([
  'Vegetable',
  'Fruit',
  'Iron-Rich',
  'Porridge',
]);

const VALID_SHOPPING_CATEGORIES = new Set<ShoppingCategory>([
  'Produce',
  'Meat & Fish',
  'Grains & Pantry',
  'Dairy & Chilled',
  'Other',
]);

const VALID_COOKING_METHODS = new Set<CookingMethodGuide['method']>([
  'Boiling',
  'Steaming',
  'Baking',
  'Roasting',
  'Slow cooking',
  'No-cook / Fresh',
  'Pan / Stovetop',
]);

function normalizeFoodNameKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function getFoodNameKeys(food: Pick<FoodItem, 'nameEn' | 'nameDe'>): string[] {
  const keys = [normalizeFoodNameKey(food.nameEn)];
  const deKey = normalizeFoodNameKey(food.nameDe || '');
  if (deKey && !keys.includes(deKey)) {
    keys.push(deKey);
  }
  return keys.filter(Boolean);
}

function getRecipeTitleKeys(recipe: Pick<RecipeItem, 'titleEn' | 'titleDe'>): string[] {
  const keys = [normalizeFoodNameKey(recipe.titleEn)];
  const deKey = normalizeFoodNameKey(recipe.titleDe || '');
  if (deKey && !keys.includes(deKey)) {
    keys.push(deKey);
  }
  return keys.filter(Boolean);
}

function normalizeCustomFoodList(rawFoods: unknown): FoodItem[] {
  if (!Array.isArray(rawFoods)) return [];
  const seenIds = new Set<string>();
  const result: FoodItem[] = [];

  for (const raw of rawFoods) {
    if (!raw || typeof raw !== 'object') continue;
    const f = raw as FoodItem;
    if (typeof f.id !== 'string' || !f.id.trim() || typeof f.nameEn !== 'string' || !f.nameEn.trim()) {
      continue;
    }
    if (seenIds.has(f.id)) continue;
    seenIds.add(f.id);

    const suitableTextures = Array.isArray(f.suitableTextures) && f.suitableTextures.length > 0
      ? Array.from(new Set(f.suitableTextures.map((t) => normalizeTexture(t))))
      : (['puree', 'mashed', 'finger_food'] as TextureOption[]);
    const defaultTexture = normalizeTexture(f.defaultTexture, suitableTextures[0] || 'puree');

    const filteredMethods: CookingMethodGuide[] = Array.isArray(f.cookingMethods)
      ? f.cookingMethods
          .filter((cm): cm is CookingMethodGuide => Boolean(cm && typeof cm === 'object'))
          .map((cm) => ({
            method: VALID_COOKING_METHODS.has(cm.method) ? cm.method : 'Steaming',
            approximateTime:
              typeof cm.approximateTime === 'string' && cm.approximateTime.trim()
                ? cm.approximateTime
                : '10–15 min',
            pieceSizeOrForm:
              typeof cm.pieceSizeOrForm === 'string'
                ? cm.pieceSizeOrForm
                : 'Soft baby-safe pieces',
            steps: typeof cm.steps === 'string' ? cm.steps : 'Cook until very soft.',
          }))
      : [];

    const safeCookingMethods: CookingMethodGuide[] =
      filteredMethods.length > 0
        ? filteredMethods
        : [
            {
              method: 'Steaming',
              approximateTime: '10–15 min',
              pieceSizeOrForm: 'Soft baby-safe pieces',
              steps: 'Cook until effortlessly squishable.',
            },
          ];

    result.push({
      ...f,
      id: f.id.trim(),
      nameEn: f.nameEn.trim(),
      nameDe: typeof f.nameDe === 'string' && f.nameDe.trim() ? f.nameDe.trim() : f.nameEn.trim(),
      category: VALID_FOOD_CATEGORIES.has(f.category) ? f.category : 'Vegetables',
      fromMonth: typeof f.fromMonth === 'string' ? f.fromMonth : 'From 5–7 months',
      fromMonthNote: typeof f.fromMonthNote === 'string' ? f.fromMonthNote : '',
      nutritionalBenefits: typeof f.nutritionalBenefits === 'string' ? f.nutritionalBenefits : '',
      ironInfo: typeof f.ironInfo === 'string' ? f.ironInfo : '',
      isGoodIronSource: Boolean(f.isGoodIronSource),
      allergenStatus: typeof f.allergenStatus === 'string' ? f.allergenStatus : '',
      isCommonAllergen: Boolean(f.isCommonAllergen),
      suitableTextures,
      defaultTexture,
      preparationSummary: typeof f.preparationSummary === 'string' ? f.preparationSummary : '',
      cookingMethods: safeCookingMethods,
      softnessCheck: typeof f.softnessCheck === 'string' ? f.softnessCheck : '',
      serveAsPuree: typeof f.serveAsPuree === 'string' ? f.serveAsPuree : '',
      serveShreddedOrMinced:
        typeof f.serveShreddedOrMinced === 'string' ? f.serveShreddedOrMinced : '',
      serveAsFingerFood: typeof f.serveAsFingerFood === 'string' ? f.serveAsFingerFood : '',
      chokingHazards: typeof f.chokingHazards === 'string' ? f.chokingHazards : '',
      recommendationNote: typeof f.recommendationNote === 'string' ? f.recommendationNote : '',
      recommendationType:
        f.recommendationType === 'official_german' ||
        f.recommendationType === 'practical_suggestion' ||
        f.recommendationType === 'optional_idea'
          ? f.recommendationType
          : 'optional_idea',
      sources: Array.isArray(f.sources) ? f.sources : [],
      isCustom: true,
    });
  }

  return result;
}

function normalizeCustomRecipeList(rawRecipes: unknown): RecipeItem[] {
  if (!Array.isArray(rawRecipes)) return [];
  const seenIds = new Set<string>();
  const result: RecipeItem[] = [];

  for (const raw of rawRecipes) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as RecipeItem;
    if (typeof r.id !== 'string' || !r.id.trim() || typeof r.titleEn !== 'string' || !r.titleEn.trim()) {
      continue;
    }
    if (seenIds.has(r.id)) continue;
    seenIds.add(r.id);

    result.push({
      ...r,
      id: r.id.trim(),
      isCustom: true,
      titleEn: r.titleEn.trim(),
      titleDe: typeof r.titleDe === 'string' && r.titleDe.trim() ? r.titleDe.trim() : r.titleEn.trim(),
      category: VALID_RECIPE_CATEGORIES.has(r.category) ? r.category : 'Vegetable',
      defaultTexture: normalizeTexture(r.defaultTexture, 'puree'),
      ingredients: Array.isArray(r.ingredients) ? r.ingredients.filter((x) => typeof x === 'string') : [],
      steps: Array.isArray(r.steps) ? r.steps.filter((x) => typeof x === 'string') : [],
      foodIds: Array.isArray(r.foodIds)
        ? Array.from(new Set(r.foodIds.filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))))
        : [],
      allergenWarnings: Array.isArray(r.allergenWarnings)
        ? r.allergenWarnings.filter((x) => typeof x === 'string')
        : [],
      sources: Array.isArray(r.sources) ? r.sources : [],
    });
  }

  return result;
}

function sanitizeTrialsList(rawTrials: unknown, fallbackDate: string): FoodTrialEntry[] {
  if (!Array.isArray(rawTrials)) return [];
  const seenIds = new Set<string>();
  const clean: FoodTrialEntry[] = [];

  for (let i = 0; i < rawTrials.length; i += 1) {
    const raw = rawTrials[i];
    if (!raw || typeof raw !== 'object') continue;
    const t = raw as FoodTrialEntry;
    const id = typeof t.id === 'string' && t.id.trim() ? t.id.trim() : `trial_migrated_${i}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const symptoms = normalizeSymptomTags(t.symptoms);
    clean.push({
      id,
      date: sanitizeISODate(t.date, fallbackDate),
      outcome: normalizeOutcome(t.outcome, 'accepted'),
      texture: normalizeTexture(t.texture, 'puree'),
      notes: typeof t.notes === 'string' ? t.notes : '',
      symptoms: symptoms.length > 0 ? symptoms : undefined,
      fromCalendarEntryId:
        typeof t.fromCalendarEntryId === 'string' && t.fromCalendarEntryId.trim()
          ? t.fromCalendarEntryId.trim()
          : undefined,
    });
  }

  return clean.sort((a, b) => a.date.localeCompare(b.date));
}

function getAllergensForEntry(
  entry: CalendarEntry,
  foodMap: ReadonlyMap<string, FoodItem>,
  customRecipes?: RecipeItem[]
): Set<string> {
  const result = new Set<string>();
  if (entry.allergenId) {
    result.add(entry.allergenId);
  }
  for (const fId of getTargetFoodIdsForEntry(entry, customRecipes)) {
    const food = foodMap.get(fId);
    if (food?.isCommonAllergen && food.allergenId) {
      result.add(food.allergenId);
    }
  }
  return result;
}

/**
 * Reconciles allergenTracking against current tolerated trials and completed calendar
 * exposures so editing/undoing/deleting/changing an entry's outcome or food keeps
 * allergen badges & rotation dates accurate without losing parent notes.
 */
export function reconcileAllergenTracking(
  allergenTracking: Record<string, AllergenTracking>,
  foodTracking: Record<string, FoodTrackingRecord>,
  calendarEntries: CalendarEntry[],
  allFoods: FoodItem[],
  customRecipes?: RecipeItem[],
  affectedAllergenIds?: Iterable<string>
): Record<string, AllergenTracking> {
  const affectedSet = affectedAllergenIds ? new Set(affectedAllergenIds) : null;
  const foodById = new Map(allFoods.map((f) => [f.id, f]));
  const datesByAllergen = new Map<string, Set<string>>();

  const addDate = (allergenId: string, date: string) => {
    if (!isValidISODate(date)) return;
    let set = datesByAllergen.get(allergenId);
    if (!set) {
      set = new Set<string>();
      datesByAllergen.set(allergenId, set);
    }
    set.add(date);
  };

  for (const food of allFoods) {
    if (!food.isCommonAllergen || !food.allergenId) continue;
    const rec = foodTracking[food.id];
    if (!rec || !Array.isArray(rec.trials)) continue;
    for (const trial of rec.trials) {
      if (
        trial &&
        trial.outcome !== 'not_offered' &&
        trial.outcome !== 'possible_reaction' &&
        trial.outcome !== 'refused'
      ) {
        addDate(food.allergenId, trial.date);
      }
    }
  }

  for (const entry of calendarEntries) {
    if (
      !entry ||
      entry.skipped ||
      !entry.completed ||
      entry.outcome === 'possible_reaction' ||
      entry.outcome === 'refused'
    ) {
      continue;
    }
    for (const aId of getAllergensForEntry(entry, foodById, customRecipes)) {
      addDate(aId, entry.date);
    }
  }

  const next: Record<string, AllergenTracking> = { ...allergenTracking };
  const allKeys = new Set<string>([
    ...Object.keys(next),
    ...datesByAllergen.keys(),
    ...(affectedSet ?? []),
  ]);

  for (const aId of allKeys) {
    const cur: AllergenTracking = next[aId] || {
      allergenId: aId,
      introduced: false,
      toleratedRegularly: false,
      notes: '',
    };
    const dates = Array.from(datesByAllergen.get(aId) || []).sort();

    if (dates.length > 0) {
      const earliest = dates[0];
      const latest = dates[dates.length - 1];
      next[aId] = {
        ...cur,
        allergenId: aId,
        introduced: true,
        firstIntroducedDate:
          affectedSet && affectedSet.has(aId)
            ? earliest
            : cur.firstIntroducedDate && isValidISODate(cur.firstIntroducedDate) && cur.firstIntroducedDate < earliest
            ? cur.firstIntroducedDate
            : earliest,
        lastOfferedDate:
          affectedSet && affectedSet.has(aId)
            ? latest
            : cur.lastOfferedDate && isValidISODate(cur.lastOfferedDate) && cur.lastOfferedDate > latest
            ? cur.lastOfferedDate
            : latest,
      };
    } else if (affectedSet && affectedSet.has(aId)) {
      // Last tolerated calendar/food exposure for this allergen was undone, deleted, or marked reaction/refused
      next[aId] = {
        ...cur,
        allergenId: aId,
        introduced: false,
        firstIntroducedDate: undefined,
        lastOfferedDate: undefined,
        toleratedRegularly: false,
      };
    }
  }

  return next;
}

/**
 * Normalizes and migrates any persisted or imported AppState JSON so schema
 * upgrades and backup restores share the exact same safe coercion path.
 */
export function normalizeAndMigrateAppState(
  parsed: AppState,
  fallbackBase?: AppState
): AppState {
  const base = fallbackBase ?? createFreshAppState();
  const todayIso = toISODate(new Date());
  const customFoods = normalizeCustomFoodList(parsed.customFoods);
  const customRecipes = normalizeCustomRecipeList(parsed.customRecipes);
  const combinedFoods = [...INITIAL_FOODS, ...customFoods];
  const foodMap = new Map(combinedFoods.map((f) => [f.id, f]));

  const emptyTracking = createEmptyFoodTracking(customFoods);
  let mergedFoodTracking: Record<string, FoodTrackingRecord> = {
    ...emptyTracking,
  };
  for (const [k, v] of Object.entries(parsed.foodTracking || {})) {
    if (v && typeof v === 'object') {
      mergedFoodTracking[k] = {
        foodId: typeof v.foodId === 'string' && v.foodId.trim() ? v.foodId.trim() : k,
        introduced: Boolean(v.introduced),
        initialBaselineCount: Number.isFinite(v.initialBaselineCount)
          ? Math.max(0, v.initialBaselineCount)
          : 0,
        trials: sanitizeTrialsList(v.trials, todayIso),
        customNotes: typeof v.customNotes === 'string' ? v.customNotes : '',
      };
    }
  }

  let mergedAllergens: Record<string, AllergenTracking> = {
    ...createEmptyAllergenTracking(),
  };
  for (const [k, v] of Object.entries(parsed.allergenTracking || {})) {
    if (v && typeof v === 'object') {
      const firstDate = isValidISODate(v.firstIntroducedDate)
        ? v.firstIntroducedDate
        : undefined;
      const lastDate = isValidISODate(v.lastOfferedDate)
        ? v.lastOfferedDate
        : undefined;
      const normalizedLast =
        firstDate && lastDate && lastDate < firstDate ? firstDate : lastDate;
      mergedAllergens[k] = {
        allergenId: typeof v.allergenId === 'string' && v.allergenId.trim() ? v.allergenId.trim() : k,
        introduced: Boolean(v.introduced),
        firstIntroducedDate: firstDate,
        lastOfferedDate: normalizedLast,
        toleratedRegularly: Boolean(v.toleratedRegularly),
        notes: typeof v.notes === 'string' ? v.notes : '',
      };
    }
  }

  const normalizeEntries = (entries: CalendarEntry[]): CalendarEntry[] => {
    const seenIds = new Set<string>();
    const clean: CalendarEntry[] = [];
    for (const raw of entries) {
      if (!raw || typeof raw !== 'object') continue;
      if (typeof raw.id !== 'string' || !raw.id.trim() || typeof raw.date !== 'string') continue;
      if (seenIds.has(raw.id)) continue;
      seenIds.add(raw.id);

      const cleanFoodIds = Array.isArray(raw.foodIds)
        ? Array.from(
            new Set(
              raw.foodIds.filter((id): id is string => typeof id === 'string' && Boolean(id.trim()))
            )
          )
        : undefined;
      const primaryFoodId =
        typeof raw.foodId === 'string' && raw.foodId.trim()
          ? raw.foodId.trim()
          : cleanFoodIds?.[0];
      const normalizedOutcome = normalizeOutcome(raw.outcome, 'not_offered');
      const normalizedSymptoms = normalizeSymptomTags(raw.symptoms);

      clean.push({
        ...raw,
        id: raw.id.trim(),
        date: sanitizeISODate(raw.date, todayIso),
        mealSlot: normalizeMealSlot(raw.mealSlot),
        foodId: primaryFoodId,
        foodIds: cleanFoodIds && cleanFoodIds.length > 0 ? cleanFoodIds : primaryFoodId ? [primaryFoodId] : undefined,
        texture: normalizeTexture(raw.texture, 'puree'),
        notes: typeof raw.notes === 'string' ? raw.notes : '',
        completed:
          typeof raw.completed === 'boolean'
            ? raw.completed
            : Boolean(!raw.skipped && normalizedOutcome !== 'not_offered'),
        skipped: Boolean(raw.skipped),
        outcome: normalizedOutcome,
        symptoms: normalizedSymptoms.length > 0 ? normalizedSymptoms : undefined,
        recommendationType:
          raw.recommendationType === 'official_german' ||
          raw.recommendationType === 'practical_suggestion' ||
          raw.recommendationType === 'optional_idea'
            ? raw.recommendationType
            : 'practical_suggestion',
      });
    }
    return clean;
  };

  const rawDob = parsed.profile?.dateOfBirth;
  const normalizedProfile: BabyProfile = {
    name: typeof parsed.profile?.name === 'string' && parsed.profile.name.trim()
      ? parsed.profile.name.trim()
      : 'Baby',
    dateOfBirth: isValidISODate(rawDob) ? rawDob : base.profile.dateOfBirth,
    mainMilkSource: normalizeMilkSource(parsed.profile?.mainMilkSource),
    feedingApproach: normalizeFeedingApproach(parsed.profile?.feedingApproach),
    goal: normalizeFeedingGoal(parsed.profile?.goal),
  };

  const defaultNotificationSettings: DailyNotificationSettings = {
    enabled: Boolean(parsed.notificationSettings?.enabled),
    time:
      typeof parsed.notificationSettings?.time === 'string' &&
      /^\d{2}:\d{2}$/.test(parsed.notificationSettings.time)
        ? parsed.notificationSettings.time
        : '11:00',
    lastNotifiedDate: isValidISODate(parsed.notificationSettings?.lastNotifiedDate)
      ? parsed.notificationSettings?.lastNotifiedDate
      : undefined,
  };

  const isLegacyV1 = !parsed.version || parsed.version < 2;
  const calendarEntries =
    isLegacyV1 || !Array.isArray(parsed.calendarEntries)
      ? base.calendarEntries
      : normalizeEntries(parsed.calendarEntries);

  // Repair any missing foodTracking trials for completed/logged calendar entries
  for (const entry of calendarEntries) {
    if (!entry.skipped && (entry.completed || entry.outcome !== 'not_offered')) {
      mergedFoodTracking = syncTrialForEntry(
        mergedFoodTracking,
        entry,
        true,
        customRecipes
      );
    }
  }

  // Reconcile allergen dates across completed calendar meals & food trials without wiping manual marks
  mergedAllergens = reconcileAllergenTracking(
    mergedAllergens,
    mergedFoodTracking,
    calendarEntries,
    combinedFoods,
    customRecipes
  );

  // Guard shopping list items safely
  const rawShopping = Array.isArray(parsed.shoppingList) ? parsed.shoppingList : [];
  const seenShopIds = new Set<string>();
  const cleanShopping: ShoppingItem[] = [];
  for (let i = 0; i < rawShopping.length; i += 1) {
    const raw = rawShopping[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as ShoppingItem;
    if (typeof item.name !== 'string' || !item.name.trim()) continue;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `shop_mig_${i}`;
    if (seenShopIds.has(id)) continue;
    seenShopIds.add(id);
    cleanShopping.push({
      id,
      name: item.name.trim(),
      quantity: typeof item.quantity === 'string' && item.quantity.trim() ? item.quantity.trim() : undefined,
      category: VALID_SHOPPING_CATEGORIES.has(item.category) ? item.category : 'Other',
      foodId: typeof item.foodId === 'string' && item.foodId.trim() ? item.foodId.trim() : undefined,
      checked: Boolean(item.checked),
      addedAt: sanitizeISODate(item.addedAt, todayIso),
    });
  }

  const rawMilkDates = Array.isArray(parsed.milkOnlyDates) ? parsed.milkOnlyDates : [];
  const cleanMilkDates = Array.from(new Set(rawMilkDates.filter((d) => isValidISODate(d))));

  const rawFavIds = Array.isArray(parsed.favoriteRecipeIds) ? parsed.favoriteRecipeIds : [];
  const cleanFavIds = Array.from(
    new Set(rawFavIds.filter((id): id is string => typeof id === 'string' && Boolean(id.trim())))
  );

  const clearedRaw = parsed.pediatricianAdvice?.clearedToIntroduce;
  const clearedToIntroduce: PediatricianAdvice['clearedToIntroduce'] =
    clearedRaw === 'pending' ||
    clearedRaw === 'yes_at_home' ||
    clearedRaw === 'yes_supervised' ||
    clearedRaw === 'deferred'
      ? clearedRaw
      : 'pending';

  return {
    ...base,
    ...parsed,
    version: 4,
    onboardingCompleted:
      typeof parsed.onboardingCompleted === 'boolean'
        ? parsed.onboardingCompleted
        : !isLegacyV1,
    profile: normalizedProfile,
    calendarEntries,
    foodTracking: mergedFoodTracking,
    allergenTracking: mergedAllergens,
    pediatricianAdvice: {
      peanutAdviceNotes:
        typeof parsed.pediatricianAdvice?.peanutAdviceNotes === 'string'
          ? parsed.pediatricianAdvice.peanutAdviceNotes
          : '',
      discussedDate:
        typeof parsed.pediatricianAdvice?.discussedDate === 'string'
          ? parsed.pediatricianAdvice.discussedDate
          : '',
      clinicianName:
        typeof parsed.pediatricianAdvice?.clinicianName === 'string'
          ? parsed.pediatricianAdvice.clinicianName
          : '',
      clearedToIntroduce,
    },
    customFoods,
    customRecipes,
    shoppingList: cleanShopping,
    milkOnlyDates: cleanMilkDates,
    favoriteRecipeIds: cleanFavIds,
    notificationSettings: defaultNotificationSettings,
  };
}

export interface CaregiverMergeResult {
  merged: AppState;
  addedMeals: number;
  addedTrials: number;
  addedShopping: number;
  addedRecipes: number;
  addedFoods: number;
}

/**
 * Merges a second caregiver's backup into the current household state without
 * blindly overwriting already logged entries, trials, allergens, or recipes.
 */
export function mergeCaregiverStates(
  localRaw: AppState,
  incomingRaw: AppState
): CaregiverMergeResult {
  const local = normalizeAndMigrateAppState(localRaw);
  const incoming = normalizeAndMigrateAppState(incomingRaw);

  // Custom foods (deduplicate by ID or normalized English/German name)
  const foodById = new Map<string, FoodItem>();
  const existingFoodNames = new Set<string>();
  for (const f of INITIAL_FOODS) {
    for (const k of getFoodNameKeys(f)) existingFoodNames.add(k);
  }
  for (const f of local.customFoods) {
    foodById.set(f.id, f);
    for (const k of getFoodNameKeys(f)) existingFoodNames.add(k);
  }
  let addedFoods = 0;
  for (const f of incoming.customFoods) {
    const nameKeys = getFoodNameKeys(f);
    if (!foodById.has(f.id) && !nameKeys.some((k) => existingFoodNames.has(k))) {
      foodById.set(f.id, f);
      for (const k of nameKeys) existingFoodNames.add(k);
      addedFoods += 1;
    }
  }

  // Custom recipes (deduplicate by ID or normalized English/German title)
  const recipeById = new Map<string, RecipeItem>();
  const existingRecipeTitles = new Set<string>();
  for (const r of local.customRecipes || []) {
    recipeById.set(r.id, r);
    for (const k of getRecipeTitleKeys(r)) existingRecipeTitles.add(k);
  }
  let addedRecipes = 0;
  for (const r of incoming.customRecipes || []) {
    const titleKeys = getRecipeTitleKeys(r);
    if (!recipeById.has(r.id) && !titleKeys.some((k) => existingRecipeTitles.has(k))) {
      recipeById.set(r.id, { ...r, isCustom: true });
      for (const k of titleKeys) existingRecipeTitles.add(k);
      addedRecipes += 1;
    }
  }

  // Calendar entries
  const entrySignature = (e: CalendarEntry) => {
    const labelKey = (
      e.customTitle ||
      e.recipeId ||
      (e.foodIds && e.foodIds.join(',')) ||
      e.foodId ||
      ''
    )
      .trim()
      .toLowerCase();
    return `${e.date}__${normalizeMealSlot(e.mealSlot)}__${labelKey}`;
  };

  const mergedEntriesMap = new Map<string, CalendarEntry>();
  const seenSignatures = new Set<string>();
  for (const e of local.calendarEntries) {
    mergedEntriesMap.set(e.id, e);
    seenSignatures.add(entrySignature(e));
  }

  let addedMeals = 0;
  for (const e of incoming.calendarEntries) {
    const existingById = mergedEntriesMap.get(e.id);
    if (existingById) {
      // Upgrade unlogged local entry if partner already logged outcome/notes
      const localHasLog =
        existingById.completed || existingById.outcome !== 'not_offered';
      const incomingHasLog = e.completed || e.outcome !== 'not_offered';
      if (!localHasLog && incomingHasLog) {
        mergedEntriesMap.set(e.id, e);
      }
      continue;
    }
    const sig = entrySignature(e);
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);
    mergedEntriesMap.set(e.id, e);
    addedMeals += 1;
  }

  // Food tracking trials
  const mergedTracking: Record<string, FoodTrackingRecord> = {
    ...local.foodTracking,
  };
  let addedTrials = 0;
  for (const [fId, incRec] of Object.entries(incoming.foodTracking)) {
    const curRec = mergedTracking[fId] || {
      foodId: fId,
      introduced: false,
      initialBaselineCount: 0,
      trials: [],
      customNotes: '',
    };
    const seenTrialKeys = new Set(
      curRec.trials.map(
        (t) => `${t.date}__${t.outcome}__${t.texture}__${t.fromCalendarEntryId || t.id}`
      )
    );
    const seenTrialIds = new Set(curRec.trials.map((t) => t.id));
    const mergedTrials = [...curRec.trials];

    for (const t of incRec.trials) {
      const key = `${t.date}__${t.outcome}__${t.texture}__${t.fromCalendarEntryId || t.id}`;
      if (seenTrialIds.has(t.id) || seenTrialKeys.has(key)) continue;
      seenTrialIds.add(t.id);
      seenTrialKeys.add(key);
      mergedTrials.push(t);
      addedTrials += 1;
    }
    mergedTrials.sort((a, b) => a.date.localeCompare(b.date));

    const combinedNotes =
      curRec.customNotes && incRec.customNotes && curRec.customNotes !== incRec.customNotes
        ? `${curRec.customNotes}\n${incRec.customNotes}`
        : curRec.customNotes || incRec.customNotes || '';

    mergedTracking[fId] = {
      foodId: fId,
      introduced: curRec.introduced || incRec.introduced,
      initialBaselineCount: Math.max(
        curRec.initialBaselineCount || 0,
        incRec.initialBaselineCount || 0
      ),
      trials: mergedTrials,
      customNotes: combinedNotes,
    };
  }

  // Allergen tracking
  const mergedAllergens: Record<string, AllergenTracking> = {
    ...local.allergenTracking,
  };
  for (const [aId, incAlg] of Object.entries(incoming.allergenTracking)) {
    const curAlg = mergedAllergens[aId] || {
      allergenId: aId,
      introduced: false,
      toleratedRegularly: false,
      notes: '',
    };
    const firstDates = [curAlg.firstIntroducedDate, incAlg.firstIntroducedDate].filter(
      (d): d is string => Boolean(d)
    );
    const lastDates = [curAlg.lastOfferedDate, incAlg.lastOfferedDate].filter(
      (d): d is string => Boolean(d)
    );
    firstDates.sort();
    lastDates.sort();
    const combinedNotes =
      curAlg.notes && incAlg.notes && curAlg.notes !== incAlg.notes
        ? `${curAlg.notes}\n${incAlg.notes}`
        : curAlg.notes || incAlg.notes || '';

    mergedAllergens[aId] = {
      allergenId: aId,
      introduced: curAlg.introduced || incAlg.introduced,
      toleratedRegularly: curAlg.toleratedRegularly || incAlg.toleratedRegularly,
      firstIntroducedDate: firstDates[0],
      lastOfferedDate: lastDates[lastDates.length - 1],
      notes: combinedNotes,
    };
  }

  // Shopping list
  const mergedShopping = [...local.shoppingList];
  const existingShopKeys = new Set(
    mergedShopping.map((s) => `${s.foodId || ''}__${s.name.trim().toLowerCase()}`)
  );
  let addedShopping = 0;
  for (const s of incoming.shoppingList) {
    const key = `${s.foodId || ''}__${s.name.trim().toLowerCase()}`;
    if (existingShopKeys.has(key)) continue;
    existingShopKeys.add(key);
    mergedShopping.push(s);
    addedShopping += 1;
  }

  const mergedCustomFoods = Array.from(foodById.values());
  const mergedCustomRecipes = Array.from(recipeById.values());
  const mergedEntries = Array.from(mergedEntriesMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const reconciledTracking = mergedEntries.reduce(
    (acc, entry) =>
      !entry.skipped && (entry.completed || entry.outcome !== 'not_offered')
        ? syncTrialForEntry(acc, entry, true, mergedCustomRecipes)
        : acc,
    mergedTracking
  );
  const reconciledAllergens = reconcileAllergenTracking(
    mergedAllergens,
    reconciledTracking,
    mergedEntries,
    [...INITIAL_FOODS, ...mergedCustomFoods],
    mergedCustomRecipes
  );

  const merged: AppState = {
    ...local,
    calendarEntries: mergedEntries,
    foodTracking: reconciledTracking,
    allergenTracking: reconciledAllergens,
    customFoods: mergedCustomFoods,
    customRecipes: mergedCustomRecipes,
    shoppingList: mergedShopping,
    milkOnlyDates: Array.from(
      new Set([...(local.milkOnlyDates || []), ...(incoming.milkOnlyDates || [])])
    ),
    favoriteRecipeIds: Array.from(
      new Set([
        ...(local.favoriteRecipeIds || []),
        ...(incoming.favoriteRecipeIds || []),
      ])
    ),
    pediatricianAdvice:
      local.pediatricianAdvice.clearedToIntroduce === 'pending' &&
      incoming.pediatricianAdvice.clearedToIntroduce !== 'pending'
        ? incoming.pediatricianAdvice
        : {
            ...local.pediatricianAdvice,
            peanutAdviceNotes:
              local.pediatricianAdvice.peanutAdviceNotes ||
              incoming.pediatricianAdvice.peanutAdviceNotes,
          },
  };

  return {
    merged,
    addedMeals,
    addedTrials,
    addedShopping,
    addedRecipes,
    addedFoods,
  };
}

const RESET_EPOCH_KEY = 'beikostzeit_reset_epoch_20261202';

function hasRecognizableAppStateShape(parsed: unknown): parsed is AppState {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  const obj = parsed as Record<string, unknown>;
  return Boolean(
    (obj.profile && typeof obj.profile === 'object') ||
      Array.isArray(obj.calendarEntries) ||
      (obj.foodTracking && typeof obj.foodTracking === 'object') ||
      (obj.allergenTracking && typeof obj.allergenTracking === 'object') ||
      Array.isArray(obj.customFoods) ||
      Array.isArray(obj.customRecipes) ||
      Array.isArray(obj.shoppingList)
  );
}

function loadInitialState(): { state: AppState; warning: string | null } {
  try {
    if (typeof localStorage === 'undefined') {
      return { state: createFreshAppState(), warning: null };
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!localStorage.getItem(RESET_EPOCH_KEY)) {
      // Only clear legacy pre-release demo payload; preserve already-onboarded v4 user data
      let preserveUserV4 = false;
      if (raw) {
        try {
          const candidate = JSON.parse(raw) as Partial<AppState>;
          if (candidate && Number(candidate.version) >= 4 && candidate.onboardingCompleted === true) {
            preserveUserV4 = true;
          }
        } catch {
          preserveUserV4 = false;
        }
      }
      localStorage.setItem(RESET_EPOCH_KEY, '1');
      if (!preserveUserV4) {
        localStorage.removeItem(STORAGE_KEY);
        return { state: createFreshAppState(), warning: null };
      }
    }
    if (!raw) {
      return { state: createFreshAppState(), warning: null };
    }
    const parsed = JSON.parse(raw);
    if (!hasRecognizableAppStateShape(parsed)) {
      try {
        localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
      } catch {
        // Ignore storage errors while quarantining
      }
      return {
        state: createFreshAppState(),
        warning:
          'Saved browser data had an unexpected format and was quarantined. Import a JSON backup in Profile & History if needed.',
      };
    }
    return { state: normalizeAndMigrateAppState(parsed), warning: null };
  } catch {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
      }
    } catch {
      // Ignore storage errors while quarantining
    }
    return {
      state: createFreshAppState(),
      warning:
        'Saved browser data could not be read and was backed up internally before starting clean. Import a JSON backup in Profile & History to restore records.',
    };
  }
}

function getTargetFoodIdsForEntry(
  entry: CalendarEntry,
  customRecipes?: RecipeItem[]
): string[] {
  if (entry.foodIds && entry.foodIds.length > 0) {
    return entry.foodIds;
  }
  if (entry.recipeId) {
    const recipe = getRecipeById(entry.recipeId, customRecipes);
    if (recipe) return recipe.foodIds;
  }
  return entry.foodId ? [entry.foodId] : [];
}

function isQualifyingIntroOutcome(outcome: MealReactionOutcome): boolean {
  return (
    outcome === 'loved' ||
    outcome === 'accepted' ||
    outcome === 'mouthed' ||
    outcome === 'disliked' ||
    outcome === 'gagged' ||
    outcome === 'coughed'
  );
}

export function syncTrialForEntry(
  foodTracking: Record<string, FoodTrackingRecord>,
  entry: CalendarEntry,
  shouldExist: boolean,
  customRecipes?: RecipeItem[]
): Record<string, FoodTrackingRecord> {
  const targetFoodIds = getTargetFoodIdsForEntry(entry, customRecipes);
  if (targetFoodIds.length === 0) return foodTracking;

  const updated = { ...foodTracking };

  for (const fId of targetFoodIds) {
    const existing: FoodTrackingRecord = updated[fId] || {
      foodId: fId,
      introduced: false,
      initialBaselineCount: 0,
      trials: [],
      customNotes: '',
    };

    const filteredTrials = existing.trials.filter((t) => t.fromCalendarEntryId !== entry.id);
    const hadTrialForEntry = filteredTrials.length < existing.trials.length;
    const hasRemainingQualifyingTrial = filteredTrials.some((t) =>
      isQualifyingIntroOutcome(t.outcome)
    );
    const baseIntroduced =
      hadTrialForEntry && (existing.initialBaselineCount || 0) === 0
        ? hasRemainingQualifyingTrial
        : existing.introduced;

    if (shouldExist && !entry.skipped && entry.outcome !== 'not_offered') {
      const newTrial: FoodTrialEntry = {
        id: `trial_${entry.id}_${fId}`,
        date: entry.date,
        outcome: entry.outcome,
        texture: entry.texture,
        notes: entry.notes,
        symptoms: entry.symptoms && entry.symptoms.length > 0 ? entry.symptoms : undefined,
        fromCalendarEntryId: entry.id,
      };
      const nextTrials = [...filteredTrials, newTrial].sort((a, b) => a.date.localeCompare(b.date));
      const wasAcceptedOrTried =
        (entry.completed && entry.outcome !== 'possible_reaction' && entry.outcome !== 'refused') ||
        isQualifyingIntroOutcome(entry.outcome);

      updated[fId] = {
        ...existing,
        introduced: baseIntroduced || wasAcceptedOrTried,
        trials: nextTrials,
      };
    } else if (shouldExist && entry.completed && !entry.skipped) {
      const newTrial: FoodTrialEntry = {
        id: `trial_${entry.id}_${fId}`,
        date: entry.date,
        outcome: entry.outcome === 'not_offered' ? 'accepted' : entry.outcome,
        texture: entry.texture,
        notes: entry.notes,
        symptoms: entry.symptoms && entry.symptoms.length > 0 ? entry.symptoms : undefined,
        fromCalendarEntryId: entry.id,
      };
      const nextTrials = [...filteredTrials, newTrial].sort((a, b) => a.date.localeCompare(b.date));
      updated[fId] = {
        ...existing,
        introduced: true,
        trials: nextTrials,
      };
    } else {
      updated[fId] = {
        ...existing,
        introduced: baseIntroduced,
        trials: filteredTrials,
      };
    }
  }

  return updated;
}

function autoCheckShoppingListForEntry(
  shoppingList: ShoppingItem[],
  entry: CalendarEntry,
  foodMap: ReadonlyMap<string, FoodItem>,
  customRecipes?: RecipeItem[]
): ShoppingItem[] {
  if (!shoppingList || shoppingList.length === 0) return shoppingList || [];
  const targetIds = new Set(getTargetFoodIdsForEntry(entry, customRecipes));
  if (targetIds.size === 0) return shoppingList;

  const targetNames = new Set<string>();
  for (const id of targetIds) {
    const food = foodMap.get(id);
    if (food) {
      targetNames.add(food.nameEn.toLowerCase());
      targetNames.add(food.nameDe.toLowerCase());
    }
  }

  let changed = false;
  const next = shoppingList.map((item) => {
    if (item.checked) return item;
    const matchesId = !!item.foodId && targetIds.has(item.foodId);
    const matchesName = targetNames.has(item.name.trim().toLowerCase());
    if (matchesId || matchesName) {
      changed = true;
      return { ...item, checked: true };
    }
    return item;
  });

  return changed ? next : shoppingList;
}

function persistAppStateNow(nextState: AppState): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    return null;
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22);
    return isQuota
      ? 'Browser storage is full. Export a JSON backup in Profile & History so recent changes are not lost.'
      : 'Changes could not be saved to browser storage (private mode or storage disabled). Export a backup to keep your data.';
  }
}

export function useAppState() {
  const initialBoot = useMemo(() => loadInitialState(), []);
  const [state, setState] = useState<AppState>(() => initialBoot.state);
  const [storageWarning, setStorageWarning] = useState<string | null>(initialBoot.warning);
  const latestStateRef = useRef<AppState>(state);
  const latestShoppingListRef = useRef<ShoppingItem[]>(state.shoppingList || []);
  const latestFoodsRef = useRef<FoodItem[]>([...INITIAL_FOODS, ...state.customFoods]);
  const latestRecipesRef = useRef<RecipeItem[]>(mergeRecipes(state.customRecipes));
  const isFirstRenderRef = useRef(true);
  const lastPersistedJsonRef = useRef<string | null>(null);

  latestStateRef.current = state;
  latestShoppingListRef.current = state.shoppingList || [];
  latestFoodsRef.current = [...INITIAL_FOODS, ...state.customFoods];
  latestRecipesRef.current = mergeRecipes(state.customRecipes);

  const runPersist = useCallback((target: AppState) => {
    const serialized = JSON.stringify(target);
    if (serialized === lastPersistedJsonRef.current) {
      return null;
    }
    const errMsg = persistAppStateNow(target);
    if (errMsg) {
      setStorageWarning(errMsg);
    } else {
      lastPersistedJsonRef.current = serialized;
      setStorageWarning((prev) =>
        prev && prev.includes('quarantined') ? prev : null
      );
    }
    return errMsg;
  }, []);

  const flushPendingSave = useCallback(() => {
    runPersist(latestStateRef.current);
  }, [runPersist]);

  // Persist every committed state change immediately so swiping/closing PWA never loses a 250ms debounce
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    runPersist(state);
  }, [state, runPersist]);

  // Flush on background/unload AND sync updates across multiple open tabs/windows
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    };
    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      if (e.newValue === lastPersistedJsonRef.current) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (!hasRecognizableAppStateShape(parsed)) return;
        const migrated = normalizeAndMigrateAppState(parsed);
        lastPersistedJsonRef.current = e.newValue;
        setState(migrated);
      } catch {
        // Ignore invalid cross-tab storage writes
      }
    };
    window.addEventListener('beforeunload', flushPendingSave);
    window.addEventListener('pagehide', flushPendingSave);
    window.addEventListener('storage', handleStorageEvent);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', flushPendingSave);
      window.removeEventListener('pagehide', flushPendingSave);
      window.removeEventListener('storage', handleStorageEvent);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushPendingSave();
    };
  }, [flushPendingSave]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
    void navigator.storage
      .persisted?.()
      .then((already) => {
        if (!already) return navigator.storage.persist();
        return already;
      })
      .catch(() => {});
  }, []);

  const dismissStorageWarning = useCallback(() => {
    setStorageWarning(null);
  }, []);

  const allFoods: FoodItem[] = useMemo(
    () => [...INITIAL_FOODS, ...state.customFoods],
    [state.customFoods]
  );

  const customRecipes: RecipeItem[] = useMemo(
    () => state.customRecipes || [],
    [state.customRecipes]
  );

  const allRecipes: RecipeItem[] = useMemo(
    () => mergeRecipes(state.customRecipes),
    [state.customRecipes]
  );

  const updateProfile = useCallback(
    (
      profile: BabyProfile,
      options?: {
        syncUpcomingTextures?: boolean;
        regenerateUpcomingPlan?: boolean;
      }
    ) => {
      const todayIso = toISODate(new Date());

      setState((prev) => {
        const normalizedProfile: BabyProfile = {
          ...profile,
          name: profile.name.trim() || 'Baby',
          dateOfBirth: isValidISODate(profile.dateOfBirth)
            ? profile.dateOfBirth
            : prev.profile.dateOfBirth,
          mainMilkSource: normalizeMilkSource(profile.mainMilkSource),
          feedingApproach: normalizeFeedingApproach(profile.feedingApproach),
          goal: normalizeFeedingGoal(profile.goal),
        };
        const approachChanged =
          normalizeFeedingApproach(prev.profile.feedingApproach) !==
          normalizedProfile.feedingApproach;
        const shouldRegenerate = Boolean(options?.regenerateUpcomingPlan);
        const shouldSyncTextures =
          !shouldRegenerate &&
          (options?.syncUpcomingTextures ?? approachChanged);

        let nextEntries = prev.calendarEntries;
        const foodMap = new Map(
          [...INITIAL_FOODS, ...prev.customFoods].map((f) => [f.id, f])
        );

        if (shouldRegenerate) {
          const preserved = prev.calendarEntries.filter(
            (e) =>
              e.date < todayIso ||
              e.completed ||
              e.skipped ||
              e.outcome !== 'not_offered'
          );
          const preservedKeys = new Set(
            preserved.map((e) => `${e.date}__${e.mealSlot}`)
          );
          const regenerated = buildUpcomingScheduleForProfile(
            normalizedProfile,
            todayIso
          ).filter((e) => !preservedKeys.has(`${e.date}__${e.mealSlot}`));
          nextEntries = [...preserved, ...regenerated];
        } else if (shouldSyncTextures) {
          nextEntries = prev.calendarEntries.map((entry, idx) => {
            if (
              entry.date < todayIso ||
              entry.completed ||
              entry.skipped ||
              entry.outcome !== 'not_offered'
            ) {
              return entry;
            }
            const recipe = getRecipeById(entry.recipeId, prev.customRecipes);
            if (recipe?.category === 'Porridge') {
              return { ...entry, texture: 'puree' as TextureOption };
            }
            const primaryId = entry.foodIds?.[0] || entry.foodId;
            const primaryFood = primaryId ? foodMap.get(primaryId) : undefined;
            return {
              ...entry,
              texture: getDefaultTextureForProfile(
                normalizedProfile,
                primaryFood?.suitableTextures,
                entry.texture,
                idx
              ),
            };
          });
        }

        return {
          ...prev,
          profile: normalizedProfile,
          calendarEntries: nextEntries,
        };
      });
    },
    []
  );

  const completeOnboarding = useCallback(
    (opts: {
      hasProfile: boolean;
      nickname?: string;
      dateOfBirth?: string;
      mainMilkSource?: string;
      feedingApproach?: string;
      goal?: string;
      autoPopulateCalendar: boolean;
    }) => {
      setState((prev) => {
        const nextProfile: BabyProfile = opts.hasProfile
          ? {
              name: opts.nickname?.trim() || 'Baby',
              dateOfBirth: isValidISODate(opts.dateOfBirth)
                ? opts.dateOfBirth
                : prev.profile.dateOfBirth,
              mainMilkSource: normalizeMilkSource(
                opts.mainMilkSource || prev.profile.mainMilkSource
              ),
              feedingApproach: normalizeFeedingApproach(
                opts.feedingApproach || prev.profile.feedingApproach
              ),
              goal: normalizeFeedingGoal(opts.goal || prev.profile.goal),
            }
          : {
              ...prev.profile,
              name: 'Baby',
              mainMilkSource: normalizeMilkSource(
                opts.mainMilkSource || prev.profile.mainMilkSource
              ),
              feedingApproach: normalizeFeedingApproach(
                opts.feedingApproach || prev.profile.feedingApproach
              ),
              goal: normalizeFeedingGoal(opts.goal || prev.profile.goal),
            };

        const cleanState = createCleanOnboardingState(
          nextProfile,
          opts.autoPopulateCalendar
        );

        const nextCustomTracking: Record<string, FoodTrackingRecord> = {};
        for (const cf of prev.customFoods) {
          nextCustomTracking[cf.id] = prev.foodTracking[cf.id] || {
            foodId: cf.id,
            introduced: false,
            initialBaselineCount: 0,
            trials: [],
            customNotes: '',
          };
        }

        return {
          ...prev,
          ...cleanState,
          customFoods: prev.customFoods,
          customRecipes: prev.customRecipes || [],
          foodTracking: { ...cleanState.foodTracking, ...nextCustomTracking },
        };
      });
    },
    []
  );

  const toggleEntryCompleted = useCallback((entryId: string) => {
    setState((prev) => {
      const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
      const foodMap = new Map(combinedFoods.map((f) => [f.id, f]));
      let nextTracking = prev.foodTracking;
      const touchedAllergens = new Set<string>();

      const calendarEntries = prev.calendarEntries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const nextCompleted = !entry.completed;
        const nextOutcome: MealReactionOutcome =
          nextCompleted && entry.outcome === 'not_offered'
            ? 'accepted'
            : !nextCompleted
            ? 'not_offered'
            : entry.outcome;
        const updatedEntry: CalendarEntry = {
          ...entry,
          completed: nextCompleted,
          skipped: nextCompleted ? false : entry.skipped,
          outcome: nextOutcome,
        };
        nextTracking = syncTrialForEntry(
          nextTracking,
          updatedEntry,
          nextCompleted,
          prev.customRecipes
        );
        for (const aId of getAllergensForEntry(updatedEntry, foodMap, prev.customRecipes)) {
          touchedAllergens.add(aId);
        }
        return updatedEntry;
      });

      const nextAllergenTracking =
        touchedAllergens.size > 0
          ? reconcileAllergenTracking(
              prev.allergenTracking,
              nextTracking,
              calendarEntries,
              combinedFoods,
              prev.customRecipes,
              touchedAllergens
            )
          : prev.allergenTracking;

      const toggledTarget = calendarEntries.find((e) => e.id === entryId);
      const nextShoppingList =
        toggledTarget && toggledTarget.completed
          ? autoCheckShoppingListForEntry(
              prev.shoppingList,
              toggledTarget,
              foodMap,
              prev.customRecipes
            )
          : prev.shoppingList;

      return {
        ...prev,
        calendarEntries,
        foodTracking: nextTracking,
        allergenTracking: nextAllergenTracking,
        shoppingList: nextShoppingList,
      };
    });
  }, []);

  const updateEntryOutcome = useCallback((entryId: string, outcome: MealReactionOutcome) => {
    setState((prev) => {
      const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
      const foodMap = new Map(combinedFoods.map((f) => [f.id, f]));
      let nextTracking = prev.foodTracking;
      const touchedAllergens = new Set<string>();

      const calendarEntries = prev.calendarEntries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const shouldComplete = outcome !== 'not_offered';
        const updatedEntry: CalendarEntry = {
          ...entry,
          outcome,
          completed: shouldComplete,
          skipped: false,
        };
        nextTracking = syncTrialForEntry(
          nextTracking,
          updatedEntry,
          shouldComplete,
          prev.customRecipes
        );
        for (const aId of getAllergensForEntry(updatedEntry, foodMap, prev.customRecipes)) {
          touchedAllergens.add(aId);
        }
        return updatedEntry;
      });

      const nextAllergenTracking =
        touchedAllergens.size > 0
          ? reconcileAllergenTracking(
              prev.allergenTracking,
              nextTracking,
              calendarEntries,
              combinedFoods,
              prev.customRecipes,
              touchedAllergens
            )
          : prev.allergenTracking;

      const updatedTarget = calendarEntries.find((e) => e.id === entryId);
      const nextShoppingList =
        updatedTarget && updatedTarget.completed
          ? autoCheckShoppingListForEntry(
              prev.shoppingList,
              updatedTarget,
              foodMap,
              prev.customRecipes
            )
          : prev.shoppingList;

      return {
        ...prev,
        calendarEntries,
        foodTracking: nextTracking,
        allergenTracking: nextAllergenTracking,
        shoppingList: nextShoppingList,
      };
    });
  }, []);

  const updateEntryTexture = useCallback((entryId: string, texture: TextureOption) => {
    setState((prev) => {
      let nextTracking = prev.foodTracking;
      const calendarEntries = prev.calendarEntries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const updated = { ...entry, texture };
        if (updated.completed) {
          nextTracking = syncTrialForEntry(
            nextTracking,
            updated,
            true,
            prev.customRecipes
          );
        }
        return updated;
      });
      return { ...prev, calendarEntries, foodTracking: nextTracking };
    });
  }, []);

  const updateEntryMealSlot = useCallback(
    (entryId: string, mealSlot: CalendarEntry['mealSlot']) => {
      setState((prev) => ({
        ...prev,
        calendarEntries: prev.calendarEntries.map((entry) =>
          entry.id === entryId ? { ...entry, mealSlot } : entry
        ),
      }));
    },
    []
  );

  const updateEntryNotes = useCallback((entryId: string, notes: string) => {
    setState((prev) => {
      let nextTracking = prev.foodTracking;
      const calendarEntries = prev.calendarEntries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const updated = { ...entry, notes };
        if (updated.completed || updated.outcome !== 'not_offered') {
          nextTracking = syncTrialForEntry(
            nextTracking,
            updated,
            true,
            prev.customRecipes
          );
        }
        return updated;
      });
      return { ...prev, calendarEntries, foodTracking: nextTracking };
    });
  }, []);

  const updateEntrySymptoms = useCallback((entryId: string, symptoms: SymptomTag[]) => {
    setState((prev) => {
      const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
      const foodMap = new Map(combinedFoods.map((f) => [f.id, f]));
      let nextTracking = prev.foodTracking;
      const touchedAllergens = new Set<string>();

      const calendarEntries = prev.calendarEntries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const nextOutcome: MealReactionOutcome =
          entry.outcome === 'not_offered' && symptoms.length > 0 ? 'accepted' : entry.outcome;
        const shouldSync = entry.completed || nextOutcome !== 'not_offered';
        const updated: CalendarEntry = {
          ...entry,
          outcome: nextOutcome,
          completed: shouldSync ? true : entry.completed,
          skipped: shouldSync ? false : entry.skipped,
          symptoms: symptoms.length > 0 ? symptoms : undefined,
        };
        if (shouldSync) {
          nextTracking = syncTrialForEntry(
            nextTracking,
            updated,
            true,
            prev.customRecipes
          );
          for (const aId of getAllergensForEntry(updated, foodMap, prev.customRecipes)) {
            touchedAllergens.add(aId);
          }
        }
        return updated;
      });

      const nextAllergenTracking =
        touchedAllergens.size > 0
          ? reconcileAllergenTracking(
              prev.allergenTracking,
              nextTracking,
              calendarEntries,
              combinedFoods,
              prev.customRecipes,
              touchedAllergens
            )
          : prev.allergenTracking;

      return {
        ...prev,
        calendarEntries,
        foodTracking: nextTracking,
        allergenTracking: nextAllergenTracking,
      };
    });
  }, []);

  const replaceEntryFood = useCallback(
    (
      entryId: string,
      opts: {
        mealSlot?: CalendarEntry['mealSlot'];
        foodId?: string;
        foodIds?: string[];
        recipeId?: string;
        customTitle?: string;
        texture?: TextureOption;
        isAllergenIntro?: boolean;
        allergenId?: string;
        planRationale?: string;
      }
    ) => {
      setState((prev) => {
        const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
        const foodMap = new Map(combinedFoods.map((f) => [f.id, f]));
        let nextTracking = prev.foodTracking;
        const touchedAllergens = new Set<string>();

        const calendarEntries = prev.calendarEntries.map((entry) => {
          if (entry.id !== entryId) return entry;
          const oldIds = [...getTargetFoodIdsForEntry(entry, prev.customRecipes)].sort();
          const candidateEntry: CalendarEntry = {
            ...entry,
            mealSlot: opts.mealSlot ?? entry.mealSlot,
            foodId: opts.foodId,
            foodIds: opts.foodIds,
            recipeId: opts.recipeId,
            customTitle: opts.customTitle,
            texture: opts.texture ?? entry.texture,
            isAllergenIntro: opts.isAllergenIntro ?? entry.isAllergenIntro,
            allergenId: opts.allergenId,
            planRationale: opts.planRationale,
          };
          const newIds = [...getTargetFoodIdsForEntry(candidateEntry, prev.customRecipes)].sort();
          const foodsChanged =
            oldIds.length !== newIds.length ||
            oldIds.some((id, idx) => id !== newIds[idx]);

          for (const aId of getAllergensForEntry(entry, foodMap, prev.customRecipes)) {
            touchedAllergens.add(aId);
          }
          for (const aId of getAllergensForEntry(candidateEntry, foodMap, prev.customRecipes)) {
            touchedAllergens.add(aId);
          }

          if (!foodsChanged) {
            const updatedSameFoods: CalendarEntry = {
              ...candidateEntry,
            };
            if (updatedSameFoods.completed || updatedSameFoods.outcome !== 'not_offered') {
              nextTracking = syncTrialForEntry(
                nextTracking,
                updatedSameFoods,
                true,
                prev.customRecipes
              );
            }
            return updatedSameFoods;
          }

          nextTracking = syncTrialForEntry(
            nextTracking,
            entry,
            false,
            prev.customRecipes
          );
          const updatedNewFoods: CalendarEntry = {
            ...candidateEntry,
            completed: false,
            skipped: false,
            outcome: 'not_offered',
            symptoms: undefined,
          };
          return updatedNewFoods;
        });

        const nextAllergenTracking =
          touchedAllergens.size > 0
            ? reconcileAllergenTracking(
                prev.allergenTracking,
                nextTracking,
                calendarEntries,
                combinedFoods,
                prev.customRecipes,
                touchedAllergens
              )
            : prev.allergenTracking;

        return {
          ...prev,
          calendarEntries,
          foodTracking: nextTracking,
          allergenTracking: nextAllergenTracking,
        };
      });
    },
    []
  );

  const moveEntryToDate = useCallback((entryId: string, targetDate: string) => {
    if (!isValidISODate(targetDate)) return;
    setState((prev) => {
      const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
      const foodMap = new Map(combinedFoods.map((f) => [f.id, f]));
      let nextTracking = prev.foodTracking;
      const touchedAllergens = new Set<string>();

      const calendarEntries = prev.calendarEntries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const updated: CalendarEntry = {
          ...entry,
          date: targetDate,
          skipped: false,
        };
        if (updated.completed || updated.outcome !== 'not_offered') {
          nextTracking = syncTrialForEntry(
            nextTracking,
            updated,
            true,
            prev.customRecipes
          );
          for (const aId of getAllergensForEntry(updated, foodMap, prev.customRecipes)) {
            touchedAllergens.add(aId);
          }
        }
        return updated;
      });

      const nextAllergenTracking =
        touchedAllergens.size > 0
          ? reconcileAllergenTracking(
              prev.allergenTracking,
              nextTracking,
              calendarEntries,
              combinedFoods,
              prev.customRecipes,
              touchedAllergens
            )
          : prev.allergenTracking;

      return {
        ...prev,
        calendarEntries,
        foodTracking: nextTracking,
        allergenTracking: nextAllergenTracking,
        milkOnlyDates: (prev.milkOnlyDates || []).filter((d) => d !== targetDate),
      };
    });
  }, []);

  const skipEntry = useCallback((entryId: string, shiftLaterEntries: boolean) => {
    setState((prev) => {
      const target = prev.calendarEntries.find((e) => e.id === entryId);
      if (!target) return prev;
      const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
      const foodMap = new Map(combinedFoods.map((f) => [f.id, f]));
      const touchedAllergens = getAllergensForEntry(target, foodMap, prev.customRecipes);

      let nextTracking = syncTrialForEntry(
        prev.foodTracking,
        target,
        false,
        prev.customRecipes
      );

      const calendarEntries = prev.calendarEntries.map((entry) => {
        if (entry.id === entryId) {
          return {
            ...entry,
            skipped: true,
            completed: false,
            outcome: 'not_offered' as MealReactionOutcome,
          };
        }
        if (shiftLaterEntries && entry.date > target.date && !entry.completed && entry.outcome === 'not_offered') {
          const shifted = { ...entry, date: addDays(entry.date, 1) };
          nextTracking = syncTrialForEntry(
            nextTracking,
            shifted,
            shifted.completed,
            prev.customRecipes
          );
          return shifted;
        }
        return entry;
      });

      const nextAllergenTracking =
        touchedAllergens.size > 0
          ? reconcileAllergenTracking(
              prev.allergenTracking,
              nextTracking,
              calendarEntries,
              combinedFoods,
              prev.customRecipes,
              touchedAllergens
            )
          : prev.allergenTracking;

      return {
        ...prev,
        calendarEntries,
        foodTracking: nextTracking,
        allergenTracking: nextAllergenTracking,
      };
    });
  }, []);

  const unskipEntry = useCallback((entryId: string) => {
    setState((prev) => ({
      ...prev,
      calendarEntries: prev.calendarEntries.map((e) =>
        e.id === entryId ? { ...e, skipped: false } : e
      ),
    }));
  }, []);

  const deleteEntry = useCallback((entryId: string) => {
    setState((prev) => {
      const target = prev.calendarEntries.find((e) => e.id === entryId);
      if (!target) return prev;
      const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
      const foodMap = new Map(combinedFoods.map((f) => [f.id, f]));
      const touchedAllergens = getAllergensForEntry(target, foodMap, prev.customRecipes);
      const nextTracking = syncTrialForEntry(
        prev.foodTracking,
        target,
        false,
        prev.customRecipes
      );
      const calendarEntries = prev.calendarEntries.filter((e) => e.id !== entryId);
      const nextAllergenTracking =
        touchedAllergens.size > 0
          ? reconcileAllergenTracking(
              prev.allergenTracking,
              nextTracking,
              calendarEntries,
              combinedFoods,
              prev.customRecipes,
              touchedAllergens
            )
          : prev.allergenTracking;
      return {
        ...prev,
        calendarEntries,
        foodTracking: nextTracking,
        allergenTracking: nextAllergenTracking,
      };
    });
  }, []);

  const addCalendarEntry = useCallback(
    (
      entry: Omit<CalendarEntry, 'id'>,
      options?: { autoCombineSameSlot?: boolean }
    ) => {
      const normalizedSlot = normalizeMealSlot(entry.mealSlot);
      const safeDate = sanitizeISODate(entry.date, toISODate(new Date()));
      let createdOrUpdatedId = `cal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      setState((prev) => {
        const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
        const foodMap = new Map(combinedFoods.map((f) => [f.id, f]));
        const nextMilkOnlyDates = (prev.milkOnlyDates || []).filter(
          (d) => d !== safeDate
        );

        const shouldAutoCombine = options?.autoCombineSameSlot !== false;
        const incomingFoodIds = Array.from(
          new Set(
            getTargetFoodIdsForEntry(
              {
                ...entry,
                date: safeDate,
                id: createdOrUpdatedId,
                mealSlot: normalizedSlot,
              },
              prev.customRecipes
            )
          )
        );

        // Only auto-combine with an unlogged planned entry; NEVER overwrite or auto-complete an already logged meal
        const existingIdx = shouldAutoCombine
          ? prev.calendarEntries.findIndex(
              (e) =>
                e.date === safeDate &&
                !e.skipped &&
                !e.completed &&
                e.outcome === 'not_offered' &&
                normalizeMealSlot(e.mealSlot) === normalizedSlot
            )
          : -1;

        if (existingIdx >= 0 && incomingFoodIds.length > 0) {
          const existing = prev.calendarEntries[existingIdx];
          const existingIds = getTargetFoodIdsForEntry(existing, prev.customRecipes);
          const mergedIds = Array.from(new Set([...existingIds, ...incomingFoodIds]));
          const matchedRecipe = findMatchingRecipeForFoods(mergedIds, prev.customRecipes);
          const mergedTexture: TextureOption =
            matchedRecipe?.category === 'Porridge'
              ? 'puree'
              : normalizeTexture(existing.texture, normalizeTexture(entry.texture, 'puree'));

          const mergedTitle = matchedRecipe
            ? matchedRecipe.titleEn
            : mergedIds.length > 1
            ? formatCombinedMealTitle(mergedIds, combinedFoods, mergedTexture)
            : entry.customTitle || existing.customTitle;

          const allergenFood = mergedIds
            .map((id) => foodMap.get(id))
            .find((f) => f?.isCommonAllergen);

          const nextOutcome = normalizeOutcome(
            existing.outcome !== 'not_offered' ? existing.outcome : entry.outcome,
            'not_offered'
          );
          const nextCompleted = Boolean(existing.completed || entry.completed || nextOutcome !== 'not_offered');

          const existingNoteTrimmed = (existing.notes || '').trim();
          const incomingNoteTrimmed = (entry.notes || '').trim();
          const combinedNotes =
            existingNoteTrimmed && incomingNoteTrimmed && existingNoteTrimmed !== incomingNoteTrimmed
              ? `${existingNoteTrimmed}\n${incomingNoteTrimmed}`
              : existingNoteTrimmed || incomingNoteTrimmed;
          const combinedSymptoms = normalizeSymptomTags([
            ...(existing.symptoms || []),
            ...(entry.symptoms || []),
          ]);

          const updatedEntry: CalendarEntry = {
            ...existing,
            date: safeDate,
            mealSlot: normalizedSlot,
            foodId: mergedIds[0],
            foodIds: mergedIds,
            recipeId:
              matchedRecipe?.id ??
              (mergedIds.length === existingIds.length ? existing.recipeId : undefined),
            customTitle: mergedTitle,
            texture: mergedTexture,
            isAllergenIntro:
              existing.isAllergenIntro ||
              entry.isAllergenIntro ||
              Boolean(allergenFood),
            allergenId:
              existing.allergenId || entry.allergenId || allergenFood?.allergenId,
            completed: nextCompleted,
            outcome: nextOutcome,
            symptoms: combinedSymptoms.length > 0 ? combinedSymptoms : undefined,
            notes: combinedNotes,
          };

          createdOrUpdatedId = existing.id;

          let nextTracking = prev.foodTracking;
          let nextAllergenTracking = prev.allergenTracking;
          const nextEntries = prev.calendarEntries.map((item, idx) =>
            idx === existingIdx ? updatedEntry : item
          );

          if (updatedEntry.completed || updatedEntry.outcome !== 'not_offered') {
            nextTracking = syncTrialForEntry(
              nextTracking,
              updatedEntry,
              true,
              prev.customRecipes
            );
            const touched = getAllergensForEntry(updatedEntry, foodMap, prev.customRecipes);
            if (touched.size > 0) {
              nextAllergenTracking = reconcileAllergenTracking(
                nextAllergenTracking,
                nextTracking,
                nextEntries,
                combinedFoods,
                prev.customRecipes,
                touched
              );
            }
          }

          return {
            ...prev,
            calendarEntries: nextEntries,
            foodTracking: nextTracking,
            allergenTracking: nextAllergenTracking,
            milkOnlyDates: nextMilkOnlyDates,
          };
        }

        // Prevent duplicate identical unlogged entry on double-tap/repeat save in the exact same slot
        const incomingSig = `${safeDate}__${normalizedSlot}__${incomingFoodIds.slice().sort().join(',')}__${(entry.customTitle || '').trim().toLowerCase()}`;
        const exactUnloggedDup = prev.calendarEntries.find((e) => {
          if (e.skipped || e.completed || e.outcome !== 'not_offered') return false;
          const eIds = getTargetFoodIdsForEntry(e, prev.customRecipes).slice().sort().join(',');
          const eSig = `${e.date}__${normalizeMealSlot(e.mealSlot)}__${eIds}__${(e.customTitle || '').trim().toLowerCase()}`;
          return eSig === incomingSig;
        });
        if (exactUnloggedDup && !entry.completed && entry.outcome === 'not_offered') {
          createdOrUpdatedId = exactUnloggedDup.id;
          return {
            ...prev,
            milkOnlyDates: nextMilkOnlyDates,
          };
        }

        const matchedNewRecipe =
          !entry.recipeId && incomingFoodIds.length > 1
            ? findMatchingRecipeForFoods(incomingFoodIds, prev.customRecipes)
            : undefined;
        const resolvedRecipeId = entry.recipeId || matchedNewRecipe?.id;
        const safeTexture = normalizeTexture(entry.texture, 'puree');
        const resolvedTitle =
          entry.customTitle ||
          matchedNewRecipe?.titleEn ||
          (incomingFoodIds.length > 1
            ? formatCombinedMealTitle(incomingFoodIds, combinedFoods, safeTexture)
            : undefined);

        const safeOutcome = normalizeOutcome(entry.outcome, 'not_offered');
        const safeCompleted = Boolean(entry.completed || safeOutcome !== 'not_offered');

        const newEntry: CalendarEntry = {
          ...entry,
          date: safeDate,
          mealSlot: normalizedSlot,
          recipeId: resolvedRecipeId,
          foodId: incomingFoodIds[0] || entry.foodId,
          foodIds: incomingFoodIds.length > 0 ? incomingFoodIds : entry.foodIds,
          customTitle: resolvedTitle,
          texture: safeTexture,
          outcome: safeOutcome,
          completed: safeCompleted,
          id: createdOrUpdatedId,
        };

        const nextEntries = [...prev.calendarEntries, newEntry];
        const nextTracking = safeCompleted
          ? syncTrialForEntry(prev.foodTracking, newEntry, true, prev.customRecipes)
          : prev.foodTracking;

        let nextAllergenTracking = prev.allergenTracking;
        if (safeCompleted) {
          const touched = getAllergensForEntry(newEntry, foodMap, prev.customRecipes);
          if (touched.size > 0) {
            nextAllergenTracking = reconcileAllergenTracking(
              nextAllergenTracking,
              nextTracking,
              nextEntries,
              combinedFoods,
              prev.customRecipes,
              touched
            );
          }
        }

        return {
          ...prev,
          calendarEntries: nextEntries,
          foodTracking: nextTracking,
          allergenTracking: nextAllergenTracking,
          milkOnlyDates: nextMilkOnlyDates,
        };
      });

      return createdOrUpdatedId;
    },
    []
  );

  const setDayMilkOnly = useCallback((date: string, isMilkOnly: boolean) => {
    if (!isValidISODate(date)) return;
    setState((prev) => {
      const currentDates = prev.milkOnlyDates || [];
      if (!isMilkOnly) {
        return {
          ...prev,
          milkOnlyDates: currentDates.filter((d) => d !== date),
        };
      }
      const nextDates = currentDates.includes(date)
        ? currentDates
        : [...currentDates, date];
      const remainingEntries = prev.calendarEntries.filter(
        (e) => !(e.date === date && !e.completed && e.outcome === 'not_offered')
      );
      return {
        ...prev,
        milkOnlyDates: nextDates,
        calendarEntries: remainingEntries,
      };
    });
  }, []);

  const copyEntryToDates = useCallback((entryId: string, targetDates: string[]) => {
    const validTargets = Array.from(new Set(targetDates.filter((d) => isValidISODate(d))));
    if (validTargets.length === 0) return;
    setState((prev) => {
      const source = prev.calendarEntries.find((e) => e.id === entryId);
      if (!source) return prev;
      const sourceSlot = normalizeMealSlot(source.mealSlot);
      const sourceFoodKey = getTargetFoodIdsForEntry(source, prev.customRecipes).slice().sort().join(',');
      const sourceSig = `${sourceSlot}__${source.recipeId || ''}__${sourceFoodKey}__${(source.customTitle || '').trim().toLowerCase()}`;

      const existingSigs = new Set(
        prev.calendarEntries
          .filter((e) => !e.skipped)
          .map((e) => {
            const fKey = getTargetFoodIdsForEntry(e, prev.customRecipes).slice().sort().join(',');
            return `${e.date}__${normalizeMealSlot(e.mealSlot)}__${e.recipeId || ''}__${fKey}__${(e.customTitle || '').trim().toLowerCase()}`;
          })
      );

      const clones: CalendarEntry[] = [];
      const copiedDates = new Set<string>();
      validTargets.forEach((date, idx) => {
        if (existingSigs.has(`${date}__${sourceSig}`)) return;
        existingSigs.add(`${date}__${sourceSig}`);
        copiedDates.add(date);
        clones.push({
          ...source,
          id: `cal_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
          date,
          completed: false,
          skipped: false,
          outcome: 'not_offered',
          symptoms: undefined,
          notes: '',
        });
      });

      if (clones.length === 0) return prev;
      return {
        ...prev,
        calendarEntries: [...prev.calendarEntries, ...clones],
        milkOnlyDates: (prev.milkOnlyDates || []).filter((d) => !copiedDates.has(d)),
      };
    });
  }, []);

  const clearMonthUncompleted = useCallback((yearMonth: string) => {
    setState((prev) => ({
      ...prev,
      calendarEntries: prev.calendarEntries.filter(
        (e) => !(e.date.startsWith(yearMonth) && !e.completed && e.outcome === 'not_offered')
      ),
    }));
  }, []);

  const logManualFoodTrial = useCallback(
    (foodId: string, trial: Omit<FoodTrialEntry, 'id'>) => {
      setState((prev) => {
        const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
        const cur = prev.foodTracking[foodId] || {
          foodId,
          introduced: false,
          initialBaselineCount: 0,
          trials: [],
          customNotes: '',
        };
        const safeDate = sanitizeISODate(trial.date, toISODate(new Date()));
        const safeOutcome = normalizeOutcome(trial.outcome, 'accepted');
        const safeTexture = normalizeTexture(trial.texture, 'puree');
        const safeSymptoms = normalizeSymptomTags(trial.symptoms);

        const newTrial: FoodTrialEntry = {
          ...trial,
          date: safeDate,
          outcome: safeOutcome,
          texture: safeTexture,
          symptoms: safeSymptoms.length > 0 ? safeSymptoms : undefined,
          notes: typeof trial.notes === 'string' ? trial.notes : '',
          id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        };
        const nextTrials = [...cur.trials, newTrial].sort((a, b) => a.date.localeCompare(b.date));
        const shouldMarkIntro =
          safeOutcome === 'loved' ||
          safeOutcome === 'accepted' ||
          safeOutcome === 'mouthed' ||
          safeOutcome === 'disliked' ||
          safeOutcome === 'gagged' ||
          safeOutcome === 'coughed';

        const nextFoodTracking = {
          ...prev.foodTracking,
          [foodId]: {
            ...cur,
            introduced: cur.introduced || shouldMarkIntro,
            trials: nextTrials,
          },
        };

        const food = combinedFoods.find((f) => f.id === foodId);
        const nextAllergenTracking =
          food?.isCommonAllergen && food.allergenId
            ? reconcileAllergenTracking(
                prev.allergenTracking,
                nextFoodTracking,
                prev.calendarEntries,
                combinedFoods,
                prev.customRecipes,
                [food.allergenId]
              )
            : prev.allergenTracking;

        return {
          ...prev,
          foodTracking: nextFoodTracking,
          allergenTracking: nextAllergenTracking,
        };
      });
    },
    []
  );

  const toggleFoodIntroduced = useCallback((foodId: string, introduced: boolean) => {
    setState((prev) => {
      const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
      const cur = prev.foodTracking[foodId] || {
        foodId,
        introduced: false,
        initialBaselineCount: 0,
        trials: [],
        customNotes: '',
      };
      const nextFoodTracking = {
        ...prev.foodTracking,
        [foodId]: {
          ...cur,
          introduced,
        },
      };
      const food = combinedFoods.find((f) => f.id === foodId);
      let nextAllergenTracking = prev.allergenTracking;
      if (food?.isCommonAllergen && food.allergenId) {
        const aId = food.allergenId;
        if (introduced) {
          const curAlg = prev.allergenTracking[aId] || {
            allergenId: aId,
            introduced: false,
            toleratedRegularly: false,
            notes: '',
          };
          if (!curAlg.introduced) {
            nextAllergenTracking = {
              ...prev.allergenTracking,
              [aId]: {
                ...curAlg,
                introduced: true,
              },
            };
          }
        } else if (cur.trials.length === 0) {
          const anyOtherFoodWithAllergenIntroduced = combinedFoods.some(
            (other) =>
              other.id !== foodId &&
              other.isCommonAllergen &&
              other.allergenId === aId &&
              nextFoodTracking[other.id]?.introduced
          );
          if (!anyOtherFoodWithAllergenIntroduced) {
            nextAllergenTracking = reconcileAllergenTracking(
              prev.allergenTracking,
              nextFoodTracking,
              prev.calendarEntries,
              combinedFoods,
              prev.customRecipes,
              [aId]
            );
          }
        }
      }
      return {
        ...prev,
        foodTracking: nextFoodTracking,
        allergenTracking: nextAllergenTracking,
      };
    });
  }, []);

  const updateFoodCustomNotes = useCallback((foodId: string, customNotes: string) => {
    setState((prev) => {
      const cur = prev.foodTracking[foodId] || {
        foodId,
        introduced: false,
        initialBaselineCount: 0,
        trials: [],
        customNotes: '',
      };
      return {
        ...prev,
        foodTracking: {
          ...prev.foodTracking,
          [foodId]: {
            ...cur,
            customNotes,
          },
        },
      };
    });
  }, []);

  const addCustomFood = useCallback(
    (food: FoodItem): { ok: boolean; food: FoodItem; duplicate?: boolean } => {
      const incomingKeys = getFoodNameKeys(food);
      const existing = latestFoodsRef.current.find(
        (f) =>
          f.id === food.id ||
          getFoodNameKeys(f).some((k) => incomingKeys.includes(k))
      );
      if (existing) {
        return { ok: false, food: existing, duplicate: true };
      }

      setState((prev) => {
        const currentAll = [...INITIAL_FOODS, ...prev.customFoods];
        const dup = currentAll.find(
          (f) =>
            f.id === food.id ||
            getFoodNameKeys(f).some((k) => incomingKeys.includes(k))
        );
        if (dup) return prev;
        return {
          ...prev,
          customFoods: [...prev.customFoods, food],
          foodTracking: {
            ...prev.foodTracking,
            [food.id]: {
              foodId: food.id,
              introduced: false,
              initialBaselineCount: 0,
              trials: [],
              customNotes: '',
            },
          },
        };
      });
      return { ok: true, food };
    },
    []
  );

  const addCustomRecipe = useCallback(
    (recipe: RecipeItem): { ok: boolean; recipe: RecipeItem; duplicate?: boolean } => {
      const incomingKeys = getRecipeTitleKeys(recipe);
      const existing = latestRecipesRef.current.find(
        (r) =>
          r.id === recipe.id ||
          getRecipeTitleKeys(r).some((k) => incomingKeys.includes(k))
      );
      if (existing) {
        return { ok: false, recipe: existing, duplicate: true };
      }

      const cleanRecipe: RecipeItem = { ...recipe, isCustom: true };
      setState((prev) => {
        const currentCustom = prev.customRecipes || [];
        const dup = mergeRecipes(currentCustom).find(
          (r) =>
            r.id === cleanRecipe.id ||
            getRecipeTitleKeys(r).some((k) => incomingKeys.includes(k))
        );
        if (dup) return prev;
        return {
          ...prev,
          customRecipes: [cleanRecipe, ...currentCustom],
        };
      });
      return { ok: true, recipe: cleanRecipe };
    },
    []
  );

  const deleteCustomRecipe = useCallback((recipeId: string) => {
    setState((prev) => {
      const target = (prev.customRecipes || []).find((r) => r.id === recipeId);
      const nextCustom = (prev.customRecipes || []).filter((r) => r.id !== recipeId);
      const nextFavs = (prev.favoriteRecipeIds || []).filter((id) => id !== recipeId);
      const nextEntries = prev.calendarEntries.map((entry) => {
        if (entry.recipeId !== recipeId) return entry;
        return {
          ...entry,
          recipeId: undefined,
          customTitle: entry.customTitle || target?.titleEn || 'Custom recipe',
        };
      });
      return {
        ...prev,
        customRecipes: nextCustom,
        favoriteRecipeIds: nextFavs,
        calendarEntries: nextEntries,
      };
    });
  }, []);

  const updateAllergenTracking = useCallback(
    (allergenId: string, patch: Partial<AllergenTracking>) => {
      setState((prev) => {
        const cur = prev.allergenTracking[allergenId] || {
          allergenId,
          introduced: false,
          toleratedRegularly: false,
          notes: '',
        };
        const mergedFirst =
          patch.firstIntroducedDate !== undefined
            ? isValidISODate(patch.firstIntroducedDate)
              ? patch.firstIntroducedDate
              : undefined
            : cur.firstIntroducedDate;
        const rawLast =
          patch.lastOfferedDate !== undefined
            ? isValidISODate(patch.lastOfferedDate)
              ? patch.lastOfferedDate
              : undefined
            : cur.lastOfferedDate;
        const mergedLast =
          mergedFirst && rawLast && rawLast < mergedFirst ? mergedFirst : rawLast;

        const nextAllergen: AllergenTracking = {
          ...cur,
          ...patch,
          allergenId,
          firstIntroducedDate: mergedFirst,
          lastOfferedDate: mergedLast,
        };

        let nextFoodTracking = prev.foodTracking;
        if (patch.introduced !== undefined) {
          const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
          const allergenFoods = combinedFoods.filter(
            (f) => f.isCommonAllergen && f.allergenId === allergenId
          );

          if (patch.introduced) {
            const anyAlreadyIntroduced = allergenFoods.some(
              (f) => prev.foodTracking[f.id]?.introduced
            );
            if (!anyAlreadyIntroduced) {
              const guideLinkedId = ALLERGEN_GUIDES.find((g) => g.id === allergenId)?.linkedFoodId;
              const primaryFoodId =
                (guideLinkedId && combinedFoods.some((f) => f.id === guideLinkedId)
                  ? guideLinkedId
                  : allergenFoods[0]?.id) || guideLinkedId;
              if (primaryFoodId) {
                const existingRec = prev.foodTracking[primaryFoodId] || {
                  foodId: primaryFoodId,
                  introduced: false,
                  initialBaselineCount: 0,
                  trials: [],
                  customNotes: '',
                };
                nextFoodTracking = {
                  ...prev.foodTracking,
                  [primaryFoodId]: {
                    ...existingRec,
                    introduced: true,
                  },
                };
              }
            }
          } else {
            const updatedFoods: Record<string, FoodTrackingRecord> = { ...prev.foodTracking };
            let changed = false;
            for (const f of allergenFoods) {
              const rec = updatedFoods[f.id];
              if (rec && rec.introduced && rec.trials.length === 0 && (rec.initialBaselineCount || 0) === 0) {
                updatedFoods[f.id] = {
                  ...rec,
                  introduced: false,
                };
                changed = true;
              }
            }
            if (changed) {
              nextFoodTracking = updatedFoods;
            }
          }
        }

        return {
          ...prev,
          foodTracking: nextFoodTracking,
          allergenTracking: {
            ...prev.allergenTracking,
            [allergenId]: nextAllergen,
          },
        };
      });
    },
    []
  );

  const updatePediatricianAdvice = useCallback((advice: PediatricianAdvice) => {
    setState((prev) => ({
      ...prev,
      pediatricianAdvice: advice,
    }));
  }, []);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        ...latestStateRef.current,
        exportedAt: new Date().toISOString(),
      },
      null,
      2
    );
  }, []);

  const importBackupJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string } => {
      try {
        if (!rawJson || !rawJson.trim()) {
          return { ok: false, error: 'Backup file is empty.' };
        }
        const parsed = JSON.parse(rawJson);
        if (!hasRecognizableAppStateShape(parsed)) {
          return { ok: false, error: 'Invalid backup file structure.' };
        }
        const migrated = normalizeAndMigrateAppState(parsed);
        runPersist(migrated);
        setState(migrated);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not read JSON file.' };
      }
    },
    [runPersist]
  );

  const mergeBackupJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string; summary?: string } => {
      try {
        if (!rawJson || !rawJson.trim()) {
          return { ok: false, error: 'Backup file is empty.' };
        }
        const parsed = JSON.parse(rawJson);
        if (!hasRecognizableAppStateShape(parsed)) {
          return { ok: false, error: 'Invalid backup file structure.' };
        }
        const res = mergeCaregiverStates(latestStateRef.current, parsed);
        runPersist(res.merged);
        setState(res.merged);

        const parts = [
          res.addedMeals > 0 ? `${res.addedMeals} meal${res.addedMeals === 1 ? '' : 's'}` : null,
          res.addedTrials > 0 ? `${res.addedTrials} trial${res.addedTrials === 1 ? '' : 's'}` : null,
          res.addedRecipes > 0 ? `${res.addedRecipes} recipe${res.addedRecipes === 1 ? '' : 's'}` : null,
          res.addedFoods > 0 ? `${res.addedFoods} food${res.addedFoods === 1 ? '' : 's'}` : null,
          res.addedShopping > 0 ? `${res.addedShopping} shopping item${res.addedShopping === 1 ? '' : 's'}` : null,
        ].filter(Boolean);

        return {
          ok: true,
          summary:
            parts.length > 0
              ? `Merged ${parts.join(', ')} into your household log.`
              : 'Already up to date — no new partner entries were missing.',
        };
      } catch {
        return { ok: false, error: 'Could not read JSON file.' };
      }
    },
    [runPersist]
  );

  const addShoppingItem = useCallback(
    (item: {
      name: string;
      quantity?: string;
      category?: ShoppingCategory;
      foodId?: string;
    }): boolean => {
      const cleanName = item.name.trim();
      if (!cleanName) return false;
      const currentList = latestShoppingListRef.current;
      const existsUnchecked = currentList.some(
        (existing) =>
          !existing.checked &&
          ((item.foodId && existing.foodId === item.foodId) ||
            existing.name.toLowerCase() === cleanName.toLowerCase())
      );
      if (existsUnchecked) return false;

      const newItem: ShoppingItem = {
        id: `shop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: cleanName,
        quantity: item.quantity?.trim() || undefined,
        category: item.category || 'Other',
        foodId: item.foodId,
        checked: false,
        addedAt: toISODate(new Date()),
      };
      setState((prev) => {
        const list = prev.shoppingList || [];
        const dup = list.some(
          (existing) =>
            !existing.checked &&
            ((item.foodId && existing.foodId === item.foodId) ||
              existing.name.toLowerCase() === cleanName.toLowerCase())
        );
        if (dup) return prev;
        return {
          ...prev,
          shoppingList: [newItem, ...list],
        };
      });
      return true;
    },
    []
  );

  const populateShoppingItems = useCallback(
    (
      items: {
        name: string;
        quantity?: string;
        category?: ShoppingCategory;
        foodId?: string;
      }[]
    ): number => {
      const existingSnapshot = latestShoppingListRef.current;
      const isMealCountQty = (q?: string) => !q || /^\d+\s+meals?$/i.test(q.trim());

      const previewAdds: ShoppingItem[] = [];
      let updatedCount = 0;

      for (const item of items) {
        const cleanName = item.name.trim();
        if (!cleanName) continue;
        const matchExisting = existingSnapshot.find(
          (existing) =>
            !existing.checked &&
            ((item.foodId && existing.foodId === item.foodId) ||
              existing.name.toLowerCase() === cleanName.toLowerCase())
        );
        if (matchExisting) {
          if (
            item.quantity &&
            isMealCountQty(matchExisting.quantity) &&
            matchExisting.quantity !== item.quantity
          ) {
            updatedCount += 1;
          }
          continue;
        }
        const alreadyInBatch = previewAdds.some(
          (existing) =>
            (item.foodId && existing.foodId === item.foodId) ||
            existing.name.toLowerCase() === cleanName.toLowerCase()
        );
        if (alreadyInBatch) continue;
        previewAdds.push({
          id: `shop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${previewAdds.length}`,
          name: cleanName,
          quantity: item.quantity?.trim() || undefined,
          category: item.category || 'Other',
          foodId: item.foodId,
          checked: false,
          addedAt: toISODate(new Date()),
        });
      }

      if (previewAdds.length > 0 || updatedCount > 0) {
        setState((prev) => {
          let changed = false;
          const existingList = (prev.shoppingList || []).map((existing) => {
            if (existing.checked) return existing;
            const incoming = items.find(
              (it) =>
                (it.foodId && existing.foodId === it.foodId) ||
                existing.name.toLowerCase() === it.name.trim().toLowerCase()
            );
            if (
              incoming?.quantity &&
              isMealCountQty(existing.quantity) &&
              existing.quantity !== incoming.quantity.trim()
            ) {
              changed = true;
              return { ...existing, quantity: incoming.quantity.trim() };
            }
            return existing;
          });

          const toAdd: ShoppingItem[] = [];
          for (const item of items) {
            const cleanName = item.name.trim();
            if (!cleanName) continue;
            const alreadyPresent = [...existingList, ...toAdd].some(
              (existing) =>
                !existing.checked &&
                ((item.foodId && existing.foodId === item.foodId) ||
                  existing.name.toLowerCase() === cleanName.toLowerCase())
            );
            if (alreadyPresent) continue;
            toAdd.push({
              id: `shop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${toAdd.length}`,
              name: cleanName,
              quantity: item.quantity?.trim() || undefined,
              category: item.category || 'Other',
              foodId: item.foodId,
              checked: false,
              addedAt: toISODate(new Date()),
            });
          }
          if (toAdd.length === 0 && !changed) return prev;
          return {
            ...prev,
            shoppingList: [...toAdd, ...existingList],
          };
        });
      }

      return previewAdds.length + updatedCount;
    },
    []
  );

  const toggleShoppingItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      shoppingList: (prev.shoppingList || []).map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item
      ),
    }));
  }, []);

  const updateShoppingItem = useCallback(
    (id: string, patch: Partial<Pick<ShoppingItem, 'name' | 'quantity' | 'category'>>) => {
      setState((prev) => ({
        ...prev,
        shoppingList: (prev.shoppingList || []).map((item) =>
          item.id === id ? { ...item, ...patch } : item
        ),
      }));
    },
    []
  );

  const deleteShoppingItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      shoppingList: (prev.shoppingList || []).filter((item) => item.id !== id),
    }));
  }, []);

  const clearCheckedShoppingItems = useCallback(() => {
    setState((prev) => ({
      ...prev,
      shoppingList: (prev.shoppingList || []).filter((item) => !item.checked),
    }));
  }, []);

  const clearAllShoppingItems = useCallback(() => {
    setState((prev) => ({
      ...prev,
      shoppingList: [],
    }));
  }, []);

  const updateNotificationSettings = useCallback(
    (patch: Partial<DailyNotificationSettings>) => {
      setState((prev) => ({
        ...prev,
        notificationSettings: {
          enabled: prev.notificationSettings?.enabled ?? false,
          time: prev.notificationSettings?.time || '11:00',
          lastNotifiedDate: prev.notificationSettings?.lastNotifiedDate,
          ...patch,
        },
      }));
    },
    []
  );

  const toggleFavoriteRecipe = useCallback((recipeId: string) => {
    setState((prev) => {
      const current = prev.favoriteRecipeIds || [];
      const exists = current.includes(recipeId);
      return {
        ...prev,
        favoriteRecipeIds: exists
          ? current.filter((id) => id !== recipeId)
          : [...current, recipeId],
      };
    });
  }, []);

  const resetToInitialPlan = useCallback(
    (mode: 'clean' | 'sample' | 'factory' = 'clean') => {
      const fresh: AppState =
        mode === 'factory'
          ? createFreshAppState()
          : mode === 'sample'
          ? { ...createInitialAppState(), onboardingCompleted: true }
          : createCleanOnboardingState(latestStateRef.current.profile, true);
      runPersist(fresh);
      setState(fresh);
    },
    [runPersist]
  );

  return {
    state,
    storageWarning,
    dismissStorageWarning,
    allFoods,
    customRecipes,
    allRecipes,
    updateProfile,
    completeOnboarding,
    toggleEntryCompleted,
    updateEntryOutcome,
    updateEntryTexture,
    updateEntryMealSlot,
    updateEntryNotes,
    updateEntrySymptoms,
    replaceEntryFood,
    moveEntryToDate,
    skipEntry,
    unskipEntry,
    deleteEntry,
    addCalendarEntry,
    setDayMilkOnly,
    copyEntryToDates,
    clearMonthUncompleted,
    logManualFoodTrial,
    toggleFoodIntroduced,
    updateFoodCustomNotes,
    addCustomFood,
    addCustomRecipe,
    deleteCustomRecipe,
    updateAllergenTracking,
    updatePediatricianAdvice,
    exportBackupJson,
    importBackupJson,
    mergeBackupJson,
    addShoppingItem,
    populateShoppingItems,
    toggleShoppingItem,
    updateShoppingItem,
    deleteShoppingItem,
    clearCheckedShoppingItems,
    clearAllShoppingItems,
    updateNotificationSettings,
    toggleFavoriteRecipe,
    resetToInitialPlan,
  };
}
