import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { addDays, toISODate } from '../utils/dateUtils';
import { formatCombinedMealTitle, normalizeMealSlot } from '../utils/labels';
import {
  getDefaultTextureForProfile,
  normalizeFeedingApproach,
  normalizeFeedingGoal,
  normalizeMilkSource,
} from '../utils/profileLogic';
import { findMatchingRecipeForFoods } from '../utils/recommendationUtils';

const STORAGE_KEY = 'beikostzeit_leon_v1';

function normalizeCustomFoodList(rawFoods: unknown): FoodItem[] {
  if (!Array.isArray(rawFoods)) return [];
  return rawFoods.filter(
    (f): f is FoodItem =>
      Boolean(f && typeof f === 'object' && typeof (f as FoodItem).id === 'string' && typeof (f as FoodItem).nameEn === 'string')
  );
}

function normalizeCustomRecipeList(rawRecipes: unknown): RecipeItem[] {
  if (!Array.isArray(rawRecipes)) return [];
  return rawRecipes
    .filter(
      (r): r is RecipeItem =>
        Boolean(r && typeof r === 'object' && typeof (r as RecipeItem).id === 'string' && typeof (r as RecipeItem).titleEn === 'string')
    )
    .map((r) => ({
      ...r,
      isCustom: true,
      ingredients: Array.isArray(r.ingredients) ? r.ingredients : [],
      steps: Array.isArray(r.steps) ? r.steps : [],
      foodIds: Array.isArray(r.foodIds) ? r.foodIds : [],
      allergenWarnings: Array.isArray(r.allergenWarnings) ? r.allergenWarnings : [],
      sources: Array.isArray(r.sources) ? r.sources : [],
    }));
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
  const customFoods = normalizeCustomFoodList(parsed.customFoods);
  const customRecipes = normalizeCustomRecipeList(parsed.customRecipes);

  const emptyTracking = createEmptyFoodTracking(customFoods);
  const mergedFoodTracking: Record<string, FoodTrackingRecord> = {
    ...emptyTracking,
  };
  for (const [k, v] of Object.entries(parsed.foodTracking || {})) {
    if (v && typeof v === 'object') {
      mergedFoodTracking[k] = {
        foodId: v.foodId || k,
        introduced: Boolean(v.introduced),
        initialBaselineCount: Number.isFinite(v.initialBaselineCount)
          ? v.initialBaselineCount
          : 0,
        trials: Array.isArray(v.trials) ? v.trials : [],
        customNotes: v.customNotes ?? '',
      };
    }
  }

  const mergedAllergens: Record<string, AllergenTracking> = {
    ...createEmptyAllergenTracking(),
  };
  for (const [k, v] of Object.entries(parsed.allergenTracking || {})) {
    if (v && typeof v === 'object') {
      mergedAllergens[k] = {
        allergenId: v.allergenId || k,
        introduced: Boolean(v.introduced),
        firstIntroducedDate: v.firstIntroducedDate,
        lastOfferedDate: v.lastOfferedDate,
        toleratedRegularly: Boolean(v.toleratedRegularly),
        notes: v.notes ?? '',
      };
    }
  }

  const normalizeEntries = (entries: CalendarEntry[]): CalendarEntry[] =>
    entries
      .filter(
        (e): e is CalendarEntry =>
          Boolean(e && typeof e === 'object' && typeof e.id === 'string' && typeof e.date === 'string')
      )
      .map((e) => ({
        ...e,
        mealSlot: normalizeMealSlot(e.mealSlot),
        notes: e.notes ?? '',
        completed: Boolean(e.completed),
        skipped: Boolean(e.skipped),
        outcome: e.outcome || 'not_offered',
      }));

  const normalizedProfile: BabyProfile = {
    name: parsed.profile?.name?.trim() || 'Baby',
    dateOfBirth: parsed.profile?.dateOfBirth || base.profile.dateOfBirth,
    mainMilkSource: normalizeMilkSource(parsed.profile?.mainMilkSource),
    feedingApproach: normalizeFeedingApproach(parsed.profile?.feedingApproach),
    goal: normalizeFeedingGoal(parsed.profile?.goal),
  };

  const defaultNotificationSettings: DailyNotificationSettings = {
    enabled: parsed.notificationSettings?.enabled ?? false,
    time: parsed.notificationSettings?.time || '11:00',
    lastNotifiedDate: parsed.notificationSettings?.lastNotifiedDate,
  };

  const isLegacyV1 = !parsed.version || parsed.version < 2;
  const calendarEntries =
    isLegacyV1 || !Array.isArray(parsed.calendarEntries)
      ? base.calendarEntries
      : normalizeEntries(parsed.calendarEntries);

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
      peanutAdviceNotes: parsed.pediatricianAdvice?.peanutAdviceNotes ?? '',
      discussedDate: parsed.pediatricianAdvice?.discussedDate ?? '',
      clinicianName: parsed.pediatricianAdvice?.clinicianName ?? '',
      clearedToIntroduce: parsed.pediatricianAdvice?.clearedToIntroduce || 'pending',
    },
    customFoods,
    customRecipes,
    shoppingList: Array.isArray(parsed.shoppingList) ? parsed.shoppingList : [],
    milkOnlyDates: Array.isArray(parsed.milkOnlyDates)
      ? Array.from(new Set(parsed.milkOnlyDates))
      : [],
    favoriteRecipeIds: Array.isArray(parsed.favoriteRecipeIds)
      ? Array.from(new Set(parsed.favoriteRecipeIds))
      : [],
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

  // Custom foods
  const foodById = new Map<string, FoodItem>();
  for (const f of local.customFoods) foodById.set(f.id, f);
  let addedFoods = 0;
  for (const f of incoming.customFoods) {
    if (!foodById.has(f.id)) {
      foodById.set(f.id, f);
      addedFoods += 1;
    }
  }

  // Custom recipes
  const recipeById = new Map<string, RecipeItem>();
  for (const r of local.customRecipes || []) recipeById.set(r.id, r);
  let addedRecipes = 0;
  for (const r of incoming.customRecipes || []) {
    if (!recipeById.has(r.id)) {
      recipeById.set(r.id, { ...r, isCustom: true });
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

  const merged: AppState = {
    ...local,
    calendarEntries: Array.from(mergedEntriesMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    foodTracking: mergedTracking,
    allergenTracking: mergedAllergens,
    customFoods: Array.from(foodById.values()),
    customRecipes: Array.from(recipeById.values()),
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

function loadInitialState(): AppState {
  try {
    if (typeof localStorage === 'undefined') {
      return createFreshAppState();
    }
    if (!localStorage.getItem(RESET_EPOCH_KEY)) {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.setItem(RESET_EPOCH_KEY, '1');
      return createFreshAppState();
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createFreshAppState();
    }
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !parsed.profile || !Array.isArray(parsed.calendarEntries)) {
      return createFreshAppState();
    }
    return normalizeAndMigrateAppState(parsed);
  } catch {
    return createFreshAppState();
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
        entry.completed ||
        entry.outcome === 'loved' ||
        entry.outcome === 'accepted' ||
        entry.outcome === 'mouthed' ||
        entry.outcome === 'disliked' ||
        entry.outcome === 'gagged' ||
        entry.outcome === 'coughed';

      updated[fId] = {
        ...existing,
        introduced: existing.introduced || wasAcceptedOrTried,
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

const SAVE_DEBOUNCE_MS = 250;

function persistAppStateNow(nextState: AppState): string | null {
  try {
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
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const latestStateRef = useRef<AppState>(state);
  const latestShoppingListRef = useRef<ShoppingItem[]>(state.shoppingList || []);
  const isFirstRenderRef = useRef(true);
  const hasPendingSaveRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  latestStateRef.current = state;
  latestShoppingListRef.current = state.shoppingList || [];

  const runPersist = useCallback((target: AppState) => {
    const errMsg = persistAppStateNow(target);
    if (errMsg) {
      setStorageWarning(errMsg);
    } else {
      setStorageWarning((prev) => (prev ? null : prev));
    }
    return errMsg;
  }, []);

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (hasPendingSaveRef.current) {
      hasPendingSaveRef.current = false;
      runPersist(latestStateRef.current);
    }
  }, [runPersist]);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    hasPendingSaveRef.current = true;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (hasPendingSaveRef.current) {
        hasPendingSaveRef.current = false;
        runPersist(latestStateRef.current);
      }
    }, SAVE_DEBOUNCE_MS);
  }, [state, runPersist]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    };
    window.addEventListener('beforeunload', flushPendingSave);
    window.addEventListener('pagehide', flushPendingSave);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', flushPendingSave);
      window.removeEventListener('pagehide', flushPendingSave);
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
      const normalizedProfile: BabyProfile = {
        ...profile,
        name: profile.name.trim() || 'Baby',
        mainMilkSource: normalizeMilkSource(profile.mainMilkSource),
        feedingApproach: normalizeFeedingApproach(profile.feedingApproach),
        goal: normalizeFeedingGoal(profile.goal),
      };

      setState((prev) => {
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
              dateOfBirth: opts.dateOfBirth || prev.profile.dateOfBirth,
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
      let nextTracking = prev.foodTracking;
      let nextAllergenTracking = prev.allergenTracking;
      const foodMap = new Map(
        [...INITIAL_FOODS, ...prev.customFoods].map((f) => [f.id, f])
      );

      const calendarEntries = prev.calendarEntries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const nextCompleted = !entry.completed;
        const nextOutcome: MealReactionOutcome =
          nextCompleted && entry.outcome === 'not_offered'
            ? 'accepted'
            : !nextCompleted && entry.outcome === 'accepted'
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
        if (nextCompleted && nextOutcome !== 'possible_reaction' && nextOutcome !== 'refused') {
          const allergenIds = new Set<string>();
          if (updatedEntry.allergenId) allergenIds.add(updatedEntry.allergenId);
          for (const fId of getTargetFoodIdsForEntry(updatedEntry, prev.customRecipes)) {
            const food = foodMap.get(fId);
            if (food?.isCommonAllergen && food.allergenId) {
              allergenIds.add(food.allergenId);
            }
          }
          for (const allergenId of allergenIds) {
            const cur = nextAllergenTracking[allergenId] || {
              allergenId,
              introduced: false,
              toleratedRegularly: false,
              notes: '',
            };
            const latestOffered =
              !cur.lastOfferedDate || updatedEntry.date > cur.lastOfferedDate
                ? updatedEntry.date
                : cur.lastOfferedDate;
            const earliestIntro =
              !cur.firstIntroducedDate || updatedEntry.date < cur.firstIntroducedDate
                ? updatedEntry.date
                : cur.firstIntroducedDate;
            nextAllergenTracking = {
              ...nextAllergenTracking,
              [allergenId]: {
                ...cur,
                introduced: true,
                firstIntroducedDate: earliestIntro,
                lastOfferedDate: latestOffered,
              },
            };
          }
        }
        return updatedEntry;
      });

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
      let nextTracking = prev.foodTracking;
      let nextAllergenTracking = prev.allergenTracking;
      const foodMap = new Map(
        [...INITIAL_FOODS, ...prev.customFoods].map((f) => [f.id, f])
      );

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

        if (shouldComplete && outcome !== 'possible_reaction' && outcome !== 'refused') {
          const allergenIds = new Set<string>();
          if (updatedEntry.allergenId) allergenIds.add(updatedEntry.allergenId);
          for (const fId of getTargetFoodIdsForEntry(updatedEntry, prev.customRecipes)) {
            const food = foodMap.get(fId);
            if (food?.isCommonAllergen && food.allergenId) {
              allergenIds.add(food.allergenId);
            }
          }
          for (const allergenId of allergenIds) {
            const cur = nextAllergenTracking[allergenId] || {
              allergenId,
              introduced: false,
              toleratedRegularly: false,
              notes: '',
            };
            const latestOffered =
              !cur.lastOfferedDate || updatedEntry.date > cur.lastOfferedDate
                ? updatedEntry.date
                : cur.lastOfferedDate;
            const earliestIntro =
              !cur.firstIntroducedDate || updatedEntry.date < cur.firstIntroducedDate
                ? updatedEntry.date
                : cur.firstIntroducedDate;
            nextAllergenTracking = {
              ...nextAllergenTracking,
              [allergenId]: {
                ...cur,
                introduced: true,
                firstIntroducedDate: earliestIntro,
                lastOfferedDate: latestOffered,
              },
            };
          }
        }
        return updatedEntry;
      });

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
      let nextTracking = prev.foodTracking;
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
        }
        return updated;
      });
      return { ...prev, calendarEntries, foodTracking: nextTracking };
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
        let nextTracking = prev.foodTracking;
        const calendarEntries = prev.calendarEntries.map((entry) => {
          if (entry.id !== entryId) return entry;
          nextTracking = syncTrialForEntry(
            nextTracking,
            entry,
            false,
            prev.customRecipes
          );
          const updated: CalendarEntry = {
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
            completed: false,
            skipped: false,
            outcome: 'not_offered',
          };
          return updated;
        });
        return { ...prev, calendarEntries, foodTracking: nextTracking };
      });
    },
    []
  );

  const moveEntryToDate = useCallback((entryId: string, targetDate: string) => {
    setState((prev) => {
      let nextTracking = prev.foodTracking;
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
        }
        return updated;
      });
      return {
        ...prev,
        calendarEntries,
        foodTracking: nextTracking,
        milkOnlyDates: (prev.milkOnlyDates || []).filter((d) => d !== targetDate),
      };
    });
  }, []);

  const skipEntry = useCallback((entryId: string, shiftLaterEntries: boolean) => {
    setState((prev) => {
      const target = prev.calendarEntries.find((e) => e.id === entryId);
      if (!target) return prev;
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
        if (shiftLaterEntries && entry.date > target.date && !entry.completed) {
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

      return { ...prev, calendarEntries, foodTracking: nextTracking };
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
      const nextTracking = target
        ? syncTrialForEntry(prev.foodTracking, target, false, prev.customRecipes)
        : prev.foodTracking;
      return {
        ...prev,
        calendarEntries: prev.calendarEntries.filter((e) => e.id !== entryId),
        foodTracking: nextTracking,
      };
    });
  }, []);

  const addCalendarEntry = useCallback(
    (
      entry: Omit<CalendarEntry, 'id'>,
      options?: { autoCombineSameSlot?: boolean }
    ) => {
      const normalizedSlot = normalizeMealSlot(entry.mealSlot);
      let createdOrUpdatedId = `cal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      setState((prev) => {
        const combinedFoods = [...INITIAL_FOODS, ...prev.customFoods];
        const nextMilkOnlyDates = (prev.milkOnlyDates || []).filter(
          (d) => d !== entry.date
        );

        const shouldAutoCombine = options?.autoCombineSameSlot !== false;
        const incomingFoodIds = getTargetFoodIdsForEntry(
          {
            ...entry,
            id: createdOrUpdatedId,
            mealSlot: normalizedSlot,
          },
          prev.customRecipes
        );

        const existingIdx = shouldAutoCombine
          ? prev.calendarEntries.findIndex(
              (e) =>
                e.date === entry.date &&
                !e.skipped &&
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
              : existing.texture || entry.texture;

          const mergedTitle = matchedRecipe
            ? matchedRecipe.titleEn
            : mergedIds.length > 1
            ? formatCombinedMealTitle(mergedIds, combinedFoods, mergedTexture)
            : entry.customTitle || existing.customTitle;

          const allergenFood = mergedIds
            .map((id) => combinedFoods.find((f) => f.id === id))
            .find((f) => f?.isCommonAllergen);

          const updatedEntry: CalendarEntry = {
            ...existing,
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
            completed: existing.completed || entry.completed,
            outcome:
              existing.outcome !== 'not_offered' ? existing.outcome : entry.outcome,
            notes: existing.notes || entry.notes || '',
          };

          createdOrUpdatedId = existing.id;

          let nextTracking = prev.foodTracking;
          if (updatedEntry.completed || updatedEntry.outcome !== 'not_offered') {
            nextTracking = syncTrialForEntry(
              nextTracking,
              updatedEntry,
              true,
              prev.customRecipes
            );
          }

          const nextEntries = prev.calendarEntries.map((item, idx) =>
            idx === existingIdx ? updatedEntry : item
          );

          return {
            ...prev,
            calendarEntries: nextEntries,
            foodTracking: nextTracking,
            milkOnlyDates: nextMilkOnlyDates,
          };
        }

        const matchedNewRecipe =
          !entry.recipeId && incomingFoodIds.length > 1
            ? findMatchingRecipeForFoods(incomingFoodIds, prev.customRecipes)
            : undefined;
        const resolvedRecipeId = entry.recipeId || matchedNewRecipe?.id;
        const resolvedTitle =
          entry.customTitle ||
          matchedNewRecipe?.titleEn ||
          (incomingFoodIds.length > 1
            ? formatCombinedMealTitle(incomingFoodIds, combinedFoods, entry.texture)
            : undefined);

        const newEntry: CalendarEntry = {
          ...entry,
          mealSlot: normalizedSlot,
          recipeId: resolvedRecipeId,
          foodId: incomingFoodIds[0] || entry.foodId,
          foodIds: incomingFoodIds.length > 0 ? incomingFoodIds : entry.foodIds,
          customTitle: resolvedTitle,
          id: createdOrUpdatedId,
        };

        const nextTracking = newEntry.completed
          ? syncTrialForEntry(prev.foodTracking, newEntry, true, prev.customRecipes)
          : prev.foodTracking;

        return {
          ...prev,
          calendarEntries: [...prev.calendarEntries, newEntry],
          foodTracking: nextTracking,
          milkOnlyDates: nextMilkOnlyDates,
        };
      });

      return createdOrUpdatedId;
    },
    []
  );

  const setDayMilkOnly = useCallback((date: string, isMilkOnly: boolean) => {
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
    if (targetDates.length === 0) return;
    setState((prev) => {
      const source = prev.calendarEntries.find((e) => e.id === entryId);
      if (!source) return prev;
      const targetSet = new Set(targetDates);
      const clones: CalendarEntry[] = targetDates.map((date, idx) => ({
        ...source,
        id: `cal_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        date,
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
      }));
      return {
        ...prev,
        calendarEntries: [...prev.calendarEntries, ...clones],
        milkOnlyDates: (prev.milkOnlyDates || []).filter((d) => !targetSet.has(d)),
      };
    });
  }, []);

  const clearMonthUncompleted = useCallback((yearMonth: string) => {
    setState((prev) => ({
      ...prev,
      calendarEntries: prev.calendarEntries.filter(
        (e) => !(e.date.startsWith(yearMonth) && !e.completed)
      ),
    }));
  }, []);

  const logManualFoodTrial = useCallback(
    (foodId: string, trial: Omit<FoodTrialEntry, 'id'>) => {
      setState((prev) => {
        const cur = prev.foodTracking[foodId] || {
          foodId,
          introduced: false,
          initialBaselineCount: 0,
          trials: [],
          customNotes: '',
        };
        const newTrial: FoodTrialEntry = {
          ...trial,
          id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        };
        const nextTrials = [...cur.trials, newTrial].sort((a, b) => a.date.localeCompare(b.date));
        const shouldMarkIntro =
          trial.outcome === 'loved' ||
          trial.outcome === 'accepted' ||
          trial.outcome === 'mouthed' ||
          trial.outcome === 'gagged' ||
          trial.outcome === 'coughed';

        let nextAllergenTracking = prev.allergenTracking;
        const food = [...INITIAL_FOODS, ...prev.customFoods].find((f) => f.id === foodId);
        if (food?.isCommonAllergen && food.allergenId && shouldMarkIntro) {
          const curAlg = nextAllergenTracking[food.allergenId] || {
            allergenId: food.allergenId,
            introduced: false,
            toleratedRegularly: false,
            notes: '',
          };
          const earliest =
            !curAlg.firstIntroducedDate || trial.date < curAlg.firstIntroducedDate
              ? trial.date
              : curAlg.firstIntroducedDate;
          const latest =
            !curAlg.lastOfferedDate || trial.date > curAlg.lastOfferedDate
              ? trial.date
              : curAlg.lastOfferedDate;
          nextAllergenTracking = {
            ...nextAllergenTracking,
            [food.allergenId]: {
              ...curAlg,
              introduced: true,
              firstIntroducedDate: earliest,
              lastOfferedDate: latest,
            },
          };
        }

        return {
          ...prev,
          foodTracking: {
            ...prev.foodTracking,
            [foodId]: {
              ...cur,
              introduced: cur.introduced || shouldMarkIntro,
              trials: nextTrials,
            },
          },
          allergenTracking: nextAllergenTracking,
        };
      });
    },
    []
  );

  const toggleFoodIntroduced = useCallback((foodId: string, introduced: boolean) => {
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
            introduced,
          },
        },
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

  const addCustomFood = useCallback((food: FoodItem) => {
    setState((prev) => ({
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
    }));
  }, []);

  const addCustomRecipe = useCallback((recipe: RecipeItem) => {
    const cleanRecipe: RecipeItem = { ...recipe, isCustom: true };
    setState((prev) => ({
      ...prev,
      customRecipes: [cleanRecipe, ...(prev.customRecipes || [])],
    }));
  }, []);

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
        return {
          ...prev,
          allergenTracking: {
            ...prev.allergenTracking,
            [allergenId]: {
              ...cur,
              ...patch,
            },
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
    return JSON.stringify(latestStateRef.current, null, 2);
  }, []);

  const importBackupJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(rawJson) as AppState;
        if (!parsed || !parsed.profile || !Array.isArray(parsed.calendarEntries)) {
          return { ok: false, error: 'Invalid backup file structure.' };
        }
        const migrated = normalizeAndMigrateAppState(parsed);
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        hasPendingSaveRef.current = false;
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
        const parsed = JSON.parse(rawJson) as AppState;
        if (!parsed || !parsed.profile || !Array.isArray(parsed.calendarEntries)) {
          return { ok: false, error: 'Invalid backup file structure.' };
        }
        const res = mergeCaregiverStates(latestStateRef.current, parsed);
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        hasPendingSaveRef.current = false;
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
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      hasPendingSaveRef.current = false;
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
