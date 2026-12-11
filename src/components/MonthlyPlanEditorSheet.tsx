import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LayoutGrid,
  List,
  Milk,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getFoodPhotoUrl, getRecipePhotoUrl } from '../data/foodImages';
import { detectRecipeAllergenIds, getRecipeById, mergeRecipes } from '../data/recipes';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { useTodayIso } from '../hooks/useTodayIso';
import { dismissKeyboard, scrollSearchRowIntoView } from '../hooks/useVisualViewport';
import {
  AllergenTracking,
  BabyProfile,
  CalendarEntry,
  FoodItem,
  FoodTrackingRecord,
  PediatricianAdvice,
  RecipeItem,
  TextureOption,
} from '../types';
import {
  addDays,
  formatGermanDate,
  formatMonthYear,
  getMonthDates,
  getMonthGrid,
  getWeekdayShort,
  parseISODate,
  toISODate,
} from '../utils/dateUtils';
import {
  formatCombinedMealTitle,
  getMealSlotLabel,
  getTextureLabel,
  MEAL_SLOT_OPTIONS,
  normalizeMealSlot,
  TEXTURE_LABELS,
} from '../utils/labels';
import {
  getDefaultTextureForProfile,
  getGoalBadgeText,
  sortFoodsForProfile,
  sortRecipesForProfile,
} from '../utils/profileLogic';
import {
  findMatchingRecipeForFoods,
  generateProgressionRecommendations,
} from '../utils/recommendationUtils';
import { FoodIcon } from './FoodIcon';
import { FoodPhoto } from './FoodPhoto';
import { InlineInfoTrigger } from './InfoButton';

interface MonthlyPlanEditorSheetProps {
  profile?: BabyProfile;
  initialDate: string;
  isSetupMode?: boolean;
  calendarEntries: CalendarEntry[];
  allFoods: FoodItem[];
  customRecipes?: RecipeItem[];
  foodTracking: Record<string, FoodTrackingRecord>;
  allergenTracking?: Record<string, AllergenTracking>;
  pediatricianAdvice?: PediatricianAdvice;
  milkOnlyDates?: string[];
  onClose: () => void;
  onSelectDate: (iso: string) => void;
  onAddEntry: (
    entry: Omit<CalendarEntry, 'id'>,
    options?: { autoCombineSameSlot?: boolean }
  ) => void;
  onReplaceEntry: (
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
  ) => void;
  onMoveEntry?: (entryId: string, targetDate: string) => void;
  onCopyEntryToDates?: (entryId: string, targetDates: string[]) => void;
  onDeleteEntry: (entryId: string) => void;
  onClearMonthUncompleted: (yearMonth: string) => void;
  onSetDayMilkOnly?: (date: string, isMilkOnly: boolean) => void;
  onOpenFoodDetail?: (food: FoodItem) => void;
  onOpenRecipeDetail?: (recipe: RecipeItem) => void;
}

type ComposerTab = 'combo' | 'recipes' | 'suggest';
type FoodCategoryChip = 'all' | 'Fruits' | 'Vegetables' | 'Meat' | 'Grains' | 'Other';

const DEFAULT_PED_ADVICE: PediatricianAdvice = {
  clearedToIntroduce: 'pending',
  clinicianName: '',
  discussedDate: '',
  peanutAdviceNotes: '',
};

const SLOT_ORDER: Record<CalendarEntry['mealSlot'], number> = {
  Breakfast: 0,
  Midday: 1,
  Dinner: 2,
  'Snack / Taste': 3,
};

function getDisplaySlot(slot: CalendarEntry['mealSlot']): string {
  return getMealSlotLabel(slot);
}

function getEntryFoodIds(entry: CalendarEntry, customRecipes?: RecipeItem[]): string[] {
  if (entry.foodIds && entry.foodIds.length > 0) return entry.foodIds;
  if (entry.recipeId) {
    const rec = getRecipeById(entry.recipeId, customRecipes);
    if (rec) return rec.foodIds;
  }
  return entry.foodId ? [entry.foodId] : [];
}

function getEntryTitle(
  entry: CalendarEntry,
  allFoods: FoodItem[],
  customRecipes?: RecipeItem[]
): string {
  if (entry.customTitle) return entry.customTitle;
  if (entry.recipeId) {
    const rec = getRecipeById(entry.recipeId, customRecipes);
    if (rec) return rec.titleEn;
  }
  const ids = getEntryFoodIds(entry, customRecipes);
  if (ids.length > 0) {
    if (ids.length > 1) {
      const matched = findMatchingRecipeForFoods(ids, customRecipes);
      if (matched) return matched.titleEn;
      return formatCombinedMealTitle(ids, allFoods, entry.texture);
    }
    const food = allFoods.find((f) => f.id === ids[0]);
    if (food) return food.nameEn;
  }
  return 'Planned meal';
}

function buildComboTitle(
  foodIds: string[],
  allFoods: FoodItem[],
  texture: TextureOption,
  customRecipes?: RecipeItem[]
): string {
  if (foodIds.length === 0) return '';
  if (foodIds.length > 1) {
    const matched = findMatchingRecipeForFoods(foodIds, customRecipes);
    if (matched) return matched.titleEn;
  }
  return formatCombinedMealTitle(foodIds, allFoods, texture);
}

export const MonthlyPlanEditorSheet: React.FC<MonthlyPlanEditorSheetProps> = ({
  profile,
  initialDate,
  isSetupMode = false,
  calendarEntries,
  allFoods,
  customRecipes,
  foodTracking,
  allergenTracking = {},
  pediatricianAdvice = DEFAULT_PED_ADVICE,
  milkOnlyDates = [],
  onClose,
  onSelectDate,
  onAddEntry,
  onReplaceEntry,
  onDeleteEntry,
  onClearMonthUncompleted,
  onSetDayMilkOnly,
  onOpenFoodDetail,
  onOpenRecipeDetail,
}) => {
  const todayIso = useTodayIso();
  const [monthAnchor, setMonthAnchor] = useState(() => {
    const dt = parseISODate(initialDate);
    return { year: dt.getFullYear(), month: dt.getMonth() };
  });
  const [showInfo, setShowInfo] = useState(false);
  const [confirmClearMonth, setConfirmClearMonth] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Composer state (null = closed; otherwise adding to date or editing entry)
  const [composer, setComposer] = useState<{
    mode: 'add' | 'edit';
    date: string;
    entryId?: string;
    mealSlot: CalendarEntry['mealSlot'];
    texture: TextureOption;
    selectedFoodIds: string[];
    selectedRecipeId?: string;
    selectedSuggestionId?: string;
    planRationale?: string;
    customTitle: string;
    titleManuallyEdited: boolean;
  } | null>(null);
  const [composerTab, setComposerTab] = useState<ComposerTab>('combo');
  const [composerCat, setComposerCat] = useState<FoodCategoryChip>('all');
  const [showFoodFilters, setShowFoodFilters] = useState(false);
  const [editingComposerTitle, setEditingComposerTitle] = useState(false);
  const [foodSearch, setFoodSearch] = useState('');
  const searchRowRef = useRef<HTMLDivElement>(null);

  // Month layout toggle & selected day inspector
  const [monthViewMode, setMonthViewMode] = useState<'grid' | 'list'>('grid');
  const [gridPreviewIso, setGridPreviewIso] = useState<string | null>(initialDate);

  const yearMonthKey = useMemo(
    () => `${monthAnchor.year}-${String(monthAnchor.month + 1).padStart(2, '0')}`,
    [monthAnchor]
  );

  const monthDates = useMemo(
    () => getMonthDates(monthAnchor.year, monthAnchor.month),
    [monthAnchor]
  );

  const monthGrid = useMemo(
    () => getMonthGrid(monthAnchor.year, monthAnchor.month),
    [monthAnchor]
  );

  const entriesByDate = useMemo(() => {
    const map: Record<string, CalendarEntry[]> = {};
    for (const entry of calendarEntries) {
      if (!map[entry.date]) map[entry.date] = [];
      map[entry.date].push(entry);
    }
    for (const k of Object.keys(map)) {
      map[k].sort(
        (a, b) =>
          SLOT_ORDER[normalizeMealSlot(a.mealSlot)] -
          SLOT_ORDER[normalizeMealSlot(b.mealSlot)]
      );
    }
    return map;
  }, [calendarEntries]);

  const monthStats = useMemo(() => {
    let plannedDays = 0;
    for (const iso of monthDates) {
      const list = entriesByDate[iso] || [];
      if (list.length > 0 || milkOnlyDates.includes(iso)) plannedDays += 1;
    }
    return { plannedDays };
  }, [monthDates, entriesByDate, milkOnlyDates]);

  const foodById = useMemo(() => new Map(allFoods.map((f) => [f.id, f])), [allFoods]);

  const filteredFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    const sorted = sortFoodsForProfile(allFoods, foodTracking, profile);
    return sorted.filter((f) => {
      if (composerCat === 'Fruits' && f.category !== 'Fruits') return false;
      if (composerCat === 'Vegetables' && f.category !== 'Vegetables') return false;
      if (composerCat === 'Meat' && f.category !== 'Meat' && f.category !== 'Fish') return false;
      if (composerCat === 'Grains' && f.category !== 'Cereals & Carbohydrates') return false;
      if (
        composerCat === 'Other' &&
        f.category !== 'Dairy' &&
        f.category !== 'Legumes' &&
        f.category !== 'Other Foods & Allergens' &&
        f.category !== 'Oils, Herbs & Ingredients'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        f.nameEn.toLowerCase().includes(q) ||
        f.nameDe.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
  }, [allFoods, composerCat, foodSearch, foodTracking, profile]);

  const allRecipes = useMemo(() => mergeRecipes(customRecipes), [customRecipes]);

  const sortedRecipes = useMemo(
    () => sortRecipesForProfile(allRecipes, profile),
    [allRecipes, profile]
  );

  const composerDaySuggestions = useMemo(() => {
    const targetDate = composer?.date || gridPreviewIso;
    if (!targetDate) return [];
    const effectiveProfile: BabyProfile = profile || {
      name: 'Baby',
      dateOfBirth: todayIso,
      mainMilkSource: 'Breast milk',
      feedingApproach: 'Both purees & baby-led pieces',
      goal: 'Explore variety of foods',
    };
    return generateProgressionRecommendations(
      allFoods,
      foodTracking,
      allergenTracking,
      pediatricianAdvice,
      effectiveProfile,
      todayIso,
      { targetDate, calendarEntries, customRecipes }
    ).recommendations;
  }, [
    allFoods,
    allergenTracking,
    calendarEntries,
    composer?.date,
    customRecipes,
    foodTracking,
    gridPreviewIso,
    pediatricianAdvice,
    profile,
    todayIso,
  ]);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const shiftMonth = (delta: number) => {
    const dt = new Date(monthAnchor.year, monthAnchor.month + delta, 1, 12, 0, 0);
    setMonthAnchor({ year: dt.getFullYear(), month: dt.getMonth() });
    setConfirmClearMonth(false);
    setGridPreviewIso(toISODate(dt));
  };

  const openAddComposer = (date: string, defaultSlot?: CalendarEntry['mealSlot']) => {
    const daySlots = (entriesByDate[date] || [])
      .filter((e) => !e.skipped)
      .map((e) => normalizeMealSlot(e.mealSlot));
    const slotOrder: CalendarEntry['mealSlot'][] = [
      'Midday',
      'Dinner',
      'Breakfast',
      'Snack / Taste',
    ];
    const resolvedSlot =
      defaultSlot ||
      slotOrder.find((s) => !daySlots.includes(s)) ||
      'Snack / Taste';

    setFoodSearch('');
    setComposerCat('all');
    setShowFoodFilters(false);
    setEditingComposerTitle(false);
    setComposerTab('combo');
    setComposer({
      mode: 'add',
      date,
      mealSlot: resolvedSlot,
      texture: getDefaultTextureForProfile(profile),
      selectedFoodIds: [],
      selectedSuggestionId: undefined,
      planRationale: undefined,
      customTitle: '',
      titleManuallyEdited: false,
    });
  };

  const openEditComposer = (entry: CalendarEntry) => {
    setFoodSearch('');
    setComposerCat('all');
    setShowFoodFilters(false);
    setEditingComposerTitle(false);
    setComposerTab(
      entry.recipeId && (!entry.foodIds || entry.foodIds.length <= 1) ? 'recipes' : 'combo'
    );
    const existingIds =
      entry.foodIds && entry.foodIds.length > 0
        ? entry.foodIds
        : entry.foodId
        ? [entry.foodId]
        : [];
    setComposer({
      mode: 'edit',
      date: entry.date,
      entryId: entry.id,
      mealSlot: entry.mealSlot,
      texture: entry.texture,
      selectedFoodIds: existingIds,
      selectedRecipeId: entry.recipeId,
      selectedSuggestionId: undefined,
      planRationale: entry.planRationale,
      customTitle: getEntryTitle(entry, allFoods, customRecipes),
      titleManuallyEdited: false,
    });
  };

  const toggleComposerFood = (food: FoodItem) => {
    dismissKeyboard();
    if (!composer) return;
    const exists = composer.selectedFoodIds.includes(food.id);
    const nextIds = exists
      ? composer.selectedFoodIds.filter((id) => id !== food.id)
      : [...composer.selectedFoodIds, food.id];
    const matched =
      nextIds.length > 1 ? findMatchingRecipeForFoods(nextIds, customRecipes) : undefined;
    const autoTitle = buildComboTitle(nextIds, allFoods, composer.texture, customRecipes);
    setComposer({
      ...composer,
      selectedFoodIds: nextIds,
      selectedRecipeId: matched?.id,
      selectedSuggestionId: undefined,
      planRationale: undefined,
      customTitle: composer.titleManuallyEdited ? composer.customTitle : autoTitle,
    });
  };

  const selectComposerRecipe = (recipeId: string) => {
    dismissKeyboard();
    if (!composer) return;
    const recipe = getRecipeById(recipeId, customRecipes);
    if (!recipe) return;
    setComposer({
      ...composer,
      selectedFoodIds: recipe.foodIds,
      selectedRecipeId: recipe.id,
      selectedSuggestionId: undefined,
      planRationale: undefined,
      mealSlot: recipe.mealTypes?.includes('Breakfast')
        ? 'Breakfast'
        : recipe.mealTypes?.includes('Lunch')
        ? 'Midday'
        : recipe.category === 'Porridge'
        ? 'Dinner'
        : composer.mealSlot,
      texture:
        recipe.category === 'Porridge'
          ? 'puree'
          : getDefaultTextureForProfile(profile, undefined, recipe.defaultTexture),
      customTitle: recipe.titleEn,
      titleManuallyEdited: false,
    });
  };

  const selectComposerSuggestion = (rec: (typeof composerDaySuggestions)[number]) => {
    if (!composer) return;
    setComposer({
      ...composer,
      selectedFoodIds: rec.foodIds,
      selectedRecipeId: rec.recipeId,
      selectedSuggestionId: rec.id,
      planRationale: rec.rationale,
      mealSlot: rec.recommendedSlot,
      texture: rec.recommendedTexture,
      customTitle: rec.title,
      titleManuallyEdited: false,
    });
  };

  const saveComposerEntry = (advanceToNextDay: boolean) => {
    if (!composer) return;
    const cleanTitle = composer.customTitle.trim();
    const ids = composer.selectedFoodIds;
    if (ids.length === 0 && !cleanTitle && !composer.selectedRecipeId) {
      return;
    }

    const matchedFoods = ids
      .map((id) => foodById.get(id))
      .filter((f): f is FoodItem => !!f);
    const allergenFood = matchedFoods.find((f) => f.isCommonAllergen);
    const matchedRecipe =
      composer.selectedRecipeId
        ? getRecipeById(composer.selectedRecipeId, customRecipes)
        : ids.length > 1
        ? findMatchingRecipeForFoods(ids, customRecipes)
        : undefined;
    const recipeAllergens = matchedRecipe
      ? detectRecipeAllergenIds(matchedRecipe, allFoods)
      : [];
    const isMilkPorridge =
      composer.selectedRecipeId === 'recipe_milk_cereal_porridge' ||
      ids.includes('milk_porridge');
    const allergenId =
      allergenFood?.allergenId ||
      recipeAllergens[0] ||
      (isMilkPorridge ? 'milk' : undefined);
    const isAllergen = Boolean(allergenFood || recipeAllergens.length > 0 || isMilkPorridge);
    const finalTitle =
      cleanTitle ||
      buildComboTitle(ids, allFoods, composer.texture, customRecipes) ||
      'Planned meal';

    if (composer.mode === 'add') {
      onAddEntry(
        {
          date: composer.date,
          mealSlot: composer.mealSlot,
          foodId: ids[0],
          foodIds: ids.length > 0 ? ids : undefined,
          recipeId: matchedRecipe?.id,
          customTitle: finalTitle,
          texture: composer.texture,
          isAllergenIntro: isAllergen,
          allergenId,
          completed: false,
          skipped: false,
          outcome: 'not_offered',
          notes: '',
          recommendationType: 'practical_suggestion',
          planRationale: composer.planRationale,
        },
        { autoCombineSameSlot: false }
      );
      showNotice(`Added "${finalTitle}" to ${formatGermanDate(composer.date)}.`);
    } else if (composer.entryId) {
      onReplaceEntry(composer.entryId, {
        mealSlot: composer.mealSlot,
        foodId: ids[0],
        foodIds: ids.length > 0 ? ids : undefined,
        recipeId: matchedRecipe?.id,
        customTitle: finalTitle,
        texture: composer.texture,
        isAllergenIntro: isAllergen,
        allergenId,
        planRationale: composer.planRationale,
      });
      showNotice(`Updated ${formatGermanDate(composer.date)} to "${finalTitle}".`);
    }

    if (advanceToNextDay) {
      const nextDate = addDays(composer.date, 1);
      const nextDt = parseISODate(nextDate);
      setMonthAnchor({ year: nextDt.getFullYear(), month: nextDt.getMonth() });
      setGridPreviewIso(nextDate);
      setFoodSearch('');
      setEditingComposerTitle(false);
      setComposerTab((cur) => (cur === 'suggest' ? 'suggest' : 'combo'));
      setComposer({
        mode: 'add',
        date: nextDate,
        mealSlot: composer.mealSlot,
        texture: composer.texture,
        selectedFoodIds: [],
        selectedSuggestionId: undefined,
        planRationale: undefined,
        customTitle: '',
        titleManuallyEdited: false,
      });
    } else {
      setComposer(null);
    }
  };

  const handleSaveComposer = (e: React.FormEvent) => {
    e.preventDefault();
    saveComposerEntry(false);
  };

  const handleCalendarCellClick = (iso: string) => {
    setGridPreviewIso(iso);
    const list = entriesByDate[iso] || [];
    const isMilkOnly = milkOnlyDates.includes(iso);
    if (list.length === 0 && !isMilkOnly) {
      openAddComposer(iso);
    }
  };

  const resolveEntryDetail = (
    entry: CalendarEntry
  ): { recipe?: RecipeItem; food?: FoodItem } => {
    if (entry.recipeId) {
      const rec = getRecipeById(entry.recipeId, customRecipes);
      if (rec) return { recipe: rec };
    }
    const ids = getEntryFoodIds(entry, customRecipes);
    if (ids.length > 1) {
      const matched = findMatchingRecipeForFoods(ids, customRecipes);
      if (matched) return { recipe: matched };
    }
    if (ids.length > 0) {
      const food = foodById.get(ids[0]);
      if (food) return { food };
    }
    if (entry.customTitle) {
      const titleLower = entry.customTitle.trim().toLowerCase();
      const matchedRec = allRecipes.find(
        (r) => r.titleEn.toLowerCase() === titleLower || r.titleDe.toLowerCase() === titleLower
      );
      if (matchedRec) return { recipe: matchedRec };
      const matchedFood = allFoods.find(
        (f) => f.nameEn.toLowerCase() === titleLower || f.nameDe.toLowerCase() === titleLower
      );
      if (matchedFood) return { food: matchedFood };
    }
    return {};
  };

  const handleOpenEntryMoreInfo = (entry: CalendarEntry) => {
    const resolved = resolveEntryDetail(entry);
    if (resolved.recipe && onOpenRecipeDetail) {
      onOpenRecipeDetail(resolved.recipe);
      return;
    }
    if (resolved.food && onOpenFoodDetail) {
      onOpenFoodDetail(resolved.food);
    }
  };

  useModalBehavior(true, () => {
    if (composer) {
      setComposer(null);
    } else {
      onClose();
    }
  });

  const selectedDayIsMilkOnly = gridPreviewIso ? milkOnlyDates.includes(gridPreviewIso) : false;

  return (
    <div
      className="fixed inset-x-0 top-0 h-[var(--vvh,100dvh)] z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Edit monthly plan"
      onClick={(e) => {
        if (e.target === e.currentTarget && !composer) {
          onClose();
        }
      }}
    >
      <div
        className={
          isSetupMode
            ? 'w-full max-w-4xl h-[var(--vvh,100dvh)] sm:h-[92vh] flex flex-col bg-[#F7F8FA] sm:rounded-3xl shadow-2xl sm:border sm:border-[#E2E8F0] overflow-hidden relative'
            : 'w-full max-w-4xl h-[calc(var(--vvh,100dvh)-0.5rem)] sm:h-[90vh] flex flex-col bg-[#F7F8FA] sm:rounded-3xl rounded-t-3xl shadow-2xl border border-[#E2E8F0] overflow-hidden relative'
        }
      >
        {/* Top Header (Clean — non-clickable (i) icon & counts removed as requested) */}
        <div className="bg-white px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarDays className="w-4 h-4 text-[#161E29] shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-[#161E29] truncate">
              {isSetupMode ? 'Build Your Calendar' : 'Edit Monthly Plan'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F7F8FA]"
            aria-label={isSetupMode ? 'Finish calendar setup' : 'Close monthly plan editor'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Month Switcher + (i) Tip Trigger + Clear Unlogged Meals */}
        <div className="bg-white px-4 sm:px-5 py-2.5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 shrink-0">
          {/* Month Navigator */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] hover:bg-[#F1F5F9] flex items-center justify-center"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-[136px] text-center text-sm font-bold text-[#161E29] px-2">
              {formatMonthYear(monthAnchor.year, monthAnchor.month)}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] hover:bg-[#F1F5F9] flex items-center justify-center"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Right Controls: Grid/List Toggle, (i) Tip icon & Remove Unlogged Planned Meals */}
          <div className="flex items-center gap-1.5">
            <div
              className="inline-flex rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] p-0.5"
              role="group"
              aria-label="Calendar view mode"
            >
              <button
                type="button"
                onClick={() => setMonthViewMode('grid')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                  monthViewMode === 'grid'
                    ? 'bg-[#161E29] text-white'
                    : 'text-[#5B6472] hover:text-[#161E29]'
                }`}
                aria-label="Month grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setMonthViewMode('list')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                  monthViewMode === 'list'
                    ? 'bg-[#161E29] text-white'
                    : 'text-[#5B6472] hover:text-[#161E29]'
                }`}
                aria-label="Month list view"
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>

            <InlineInfoTrigger
              open={showInfo}
              onToggle={() => setShowInfo((v) => !v)}
              ariaLabel="How to use the monthly calendar editor"
            />

            {!confirmClearMonth ? (
              <button
                type="button"
                onClick={() => setConfirmClearMonth(true)}
                className="min-h-[36px] px-2.5 sm:px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#FEF2F2] hover:text-[#B91C1C] text-xs font-medium text-[#5B6472] transition-colors"
                title="Deletes only upcoming planned meals that have not been marked tried or fed yet"
              >
                Clear Planned Meals
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearMonthUncompleted(yearMonthKey);
                    setConfirmClearMonth(false);
                    showNotice(
                      `Removed unlogged planned meals for ${formatMonthYear(
                        monthAnchor.year,
                        monthAnchor.month
                      )}. Food introduction history stays saved.`
                    );
                  }}
                  className="min-h-[36px] px-2.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold"
                >
                  Remove Unlogged
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearMonth(false)}
                  className="min-h-[36px] px-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs text-[#5B6472]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {confirmClearMonth && (
          <div className="bg-[#FEF2F2] border-b border-[#FECACA] px-4 sm:px-5 py-2 text-xs text-[#991B1B]">
            <strong>Clear Planned Meals:</strong> Deletes only unlogged meals in{' '}
            {formatMonthYear(monthAnchor.year, monthAnchor.month)} (meals you have not fed or logged reactions for). All tried food records and completed days stay untouched.
          </div>
        )}

        {/* Scrollable Content (Calendar Grid Only + Selected Day Inspector) */}
        <div className="overflow-y-auto px-4 sm:px-5 py-4 space-y-3 flex-1">
          {isSetupMode && (
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-[#161E29]">
                  Choose foods for each day of your calendar
                </div>
                <p className="text-xs text-[#5B6472]">
                  Tap any empty day to pick a food, or step through day-by-day using Save &amp; Next Day.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAddComposer(gridPreviewIso || todayIso)}
                className="min-h-[44px] px-4 rounded-xl bg-[#161E29] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#243041] shrink-0 whitespace-nowrap"
              >
                <span>Plan Day-by-Day</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </section>
          )}

          {showInfo && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-3 text-xs text-[#5B6472] space-y-1">
              <p>
                Tap any empty day to choose a food or recipe, get a suggestion, or mark Milk only. Tap a planned day to preview meals, open nutrition &amp; prep details, or combine foods. Switch between Grid and List view at the top right.
              </p>
              <p>
                Use <strong>Clear Planned Meals</strong> to delete only unlogged meals for this month so you can replan cleanly without losing any tried food history.
              </p>
            </div>
          )}

          {toast && (
            <div className="rounded-xl bg-[#EEF2F6] border border-[#161E29]/20 px-4 py-2.5 text-xs font-medium text-[#161E29]">
              {toast}
            </div>
          )}

          {/* Month Calendar (Grid or Readable List) */}
          <div className="space-y-3">
            {monthViewMode === 'grid' ? (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-2.5 sm:p-3">
                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[#5B6472] mb-1.5">
                  <span>Mon</span>
                  <span>Tue</span>
                  <span>Wed</span>
                  <span>Thu</span>
                  <span>Fri</span>
                  <span>Sat</span>
                  <span>Sun</span>
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {monthGrid.map(({ iso, inMonth }) => {
                    const dayNum = Number(iso.split('-')[2]);
                    const list = entriesByDate[iso] || [];
                    const isMilkOnly = milkOnlyDates.includes(iso);
                    const isSelected = iso === gridPreviewIso;
                    const isToday = iso === todayIso;
                    const activeList = list.filter((e) => !e.skipped);
                    const allSkipped = list.length > 0 && activeList.length === 0;
                    const firstEntry = activeList[0] || list[0];
                    const firstFoodIds = firstEntry
                      ? getEntryFoodIds(firstEntry, customRecipes)
                      : [];

                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => handleCalendarCellClick(iso)}
                        className={`min-h-[68px] sm:min-h-[82px] p-1 sm:p-1.5 rounded-xl border text-left flex flex-col justify-between transition-colors overflow-hidden ${
                          isSelected
                            ? 'bg-[#EEF2F6] border-[#161E29] ring-1 ring-[#161E29]'
                            : isToday
                            ? 'bg-[#F7F8FA] border-[#161E29]/50'
                            : inMonth
                            ? 'bg-white border-[#E2E8F0] hover:border-[#C7C2B6]'
                            : 'bg-[#F7F8FA]/40 border-transparent opacity-45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-0.5 w-full">
                          <span className="text-[11px] font-mono tabular-nums font-bold text-[#161E29]">
                            {dayNum}
                          </span>
                          {list.length > 1 && (
                            <span className="text-[9px] font-mono tabular-nums font-semibold text-[#5B6472]">
                              +{list.length - 1}
                            </span>
                          )}
                        </div>

                        {firstEntry ? (
                          <div
                            className={`flex items-center gap-0.5 overflow-hidden ${
                              allSkipped ? 'opacity-50' : ''
                            }`}
                          >
                            {firstFoodIds.slice(0, 2).map((id) => (
                              <FoodIcon key={id} foodId={id} size="sm" />
                            ))}
                          </div>
                        ) : isMilkOnly ? (
                          <div className="flex items-center text-[#5B6472]">
                            <Milk className="w-3.5 h-3.5" aria-label="Milk only" />
                          </div>
                        ) : (
                          <div className="text-[10px] text-[#5B6472]/45">—</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] divide-y divide-[#E2E8F0] overflow-hidden">
                {monthDates.map((iso) => {
                  const list = entriesByDate[iso] || [];
                  const isMilkOnly = milkOnlyDates.includes(iso);
                  const isSelected = iso === gridPreviewIso;
                  const isToday = iso === todayIso;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => handleCalendarCellClick(iso)}
                      className={`w-full px-3.5 py-2.5 text-left flex items-start justify-between gap-3 transition-colors ${
                        isSelected
                          ? 'bg-[#EEF2F6]'
                          : isToday
                          ? 'bg-[#F8FAFC]'
                          : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="w-20 shrink-0">
                        <div className="text-[11px] font-bold text-[#161E29]">
                          {getWeekdayShort(iso).en}
                          {isToday ? ' · Today' : ''}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[#5B6472]">
                          {formatGermanDate(iso)}
                        </div>
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        {list.length > 0 ? (
                          list.map((entry) => {
                            const title = getEntryTitle(entry, allFoods, customRecipes);
                            return (
                              <div
                                key={entry.id}
                                className={`text-xs leading-snug ${
                                  entry.skipped ? 'line-through text-[#64748B]' : 'text-[#161E29]'
                                }`}
                              >
                                <span className="font-semibold">{title}</span>
                                <span className="text-[#5B6472]">
                                  {' · '}
                                  {getDisplaySlot(entry.mealSlot)}
                                </span>
                              </div>
                            );
                          })
                        ) : isMilkOnly ? (
                          <div className="text-xs font-medium text-[#5B6472]">
                            Milk only (no solids)
                          </div>
                        ) : (
                          <div className="text-xs text-[#64748B]">Tap to choose food</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Day Inspector */}
            {gridPreviewIso && (
              <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F7F8FA] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#161E29]">
                    Planned Meals
                  </div>

                  <button
                    type="button"
                    onClick={() => openAddComposer(gridPreviewIso)}
                    className="min-h-[36px] px-3 rounded-xl bg-[#161E29] text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Choose food</span>
                  </button>
                </div>

                <div className="divide-y divide-[#E2E8F0]">
                  {(entriesByDate[gridPreviewIso] || []).length === 0 ? (
                    <div className="px-4 py-3 text-xs text-[#5B6472]">
                      {selectedDayIsMilkOnly
                        ? 'Marked as milk-only day (no solid foods planned). Tap Choose food if you decide to offer a meal.'
                        : 'No meals planned on this day yet. Tap Choose food above to pick foods, get a suggestion, or mark Milk only.'}
                    </div>
                  ) : (
                    (entriesByDate[gridPreviewIso] || []).map((entry) => {
                      const foodIds = getEntryFoodIds(entry, customRecipes);
                      const title = getEntryTitle(entry, allFoods, customRecipes);
                      const resolvedDetail = resolveEntryDetail(entry);
                      const canOpenGuide =
                        (!!resolvedDetail.recipe && !!onOpenRecipeDetail) ||
                        (!!resolvedDetail.food && !!onOpenFoodDetail);
                      const primaryFood = foodIds.length > 0 ? foodById.get(foodIds[0]) : undefined;
                      const thumbUrl = resolvedDetail.recipe
                        ? getRecipePhotoUrl(resolvedDetail.recipe, allFoods)
                        : primaryFood
                        ? getFoodPhotoUrl(primaryFood.id, primaryFood.category, primaryFood.nameEn)
                        : null;

                      return (
                        <div
                          key={entry.id}
                          className="px-4 py-2.5 flex items-center justify-between gap-2.5"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            {thumbUrl ? (
                              <FoodPhoto
                                photoUrl={thumbUrl}
                                alt={title}
                                fallbackFoodId={foodIds[0]}
                                fallbackCategory={primaryFood?.category}
                                size="sm"
                              />
                            ) : (
                              <FoodIcon foodId={foodIds[0]} size="sm" />
                            )}
                            <div className="min-w-0">
                              <div className="text-[11px] text-[#5B6472]">
                                {getDisplaySlot(entry.mealSlot)} · {getTextureLabel(entry.texture).short}
                              </div>
                              <div className="text-sm font-semibold text-[#161E29] leading-snug break-words">
                                {title}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {canOpenGuide && (
                              <button
                                type="button"
                                onClick={() => handleOpenEntryMoreInfo(entry)}
                                className="min-h-[36px] min-w-[36px] rounded-xl border border-[#CBD5E1] bg-white flex items-center justify-center text-[#161E29] hover:bg-[#F7F8FA]"
                                aria-label={`Open full guide for ${title}`}
                                title="Open full food & prep guide"
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditComposer(entry)}
                              className="min-h-[36px] px-2.5 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] text-xs font-semibold text-[#161E29] inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteEntry(entry.id)}
                              className="min-h-[36px] min-w-[36px] rounded-xl text-[#5B6472] hover:text-[#B91C1C] flex items-center justify-center"
                              aria-label="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Sub-Modal: Meal Composer (Combo Builder / Recipes / Custom Title) */}
        {composer && (
          <div className="absolute inset-0 z-20 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <form
              onSubmit={handleSaveComposer}
              className="w-full max-w-xl max-h-[calc(var(--vvh,100dvh)-0.5rem)] sm:max-h-[88dvh] flex flex-col bg-white sm:rounded-3xl rounded-t-3xl border border-[#E2E8F0] shadow-2xl overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
                <h3 className="text-base font-bold text-[#161E29]">
                  {composer.mode === 'add' ? 'Add Meal to Day' : 'Change Planned Meal'}
                </h3>
                <button
                  type="button"
                  onClick={() => setComposer(null)}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F7F8FA]"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {(!isSetupMode || onSetDayMilkOnly) && (
                <div className="px-4 sm:px-5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-2 shrink-0">
                  {!isSetupMode && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDate(composer.date);
                        setComposer(null);
                        onClose();
                      }}
                      className="min-h-[36px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-semibold text-[#161E29]"
                    >
                      Open Day
                    </button>
                  )}
                  {onSetDayMilkOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        const isMilk = milkOnlyDates.includes(composer.date);
                        onSetDayMilkOnly(composer.date, !isMilk);
                        showNotice(
                          isMilk
                            ? `Cleared milk-only flag for ${formatGermanDate(composer.date)}.`
                            : `Marked ${formatGermanDate(composer.date)} as Milk only (no solids).`
                        );
                        setComposer(null);
                      }}
                      className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        milkOnlyDates.includes(composer.date)
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-white border-[#CBD5E1] text-[#161E29] hover:bg-[#F1F5F9]'
                      }`}
                      title="Record milk only / no solids for this day"
                    >
                      <Milk className="w-3.5 h-3.5" />
                      <span>
                        {milkOnlyDates.includes(composer.date)
                          ? 'No Food (Milk) ✓'
                          : 'No Food (Milk)'}
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="overflow-y-auto p-4 sm:p-5 space-y-2.5 flex-1">
                {/* Compact Slot & Texture row */}
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Meal Slot"
                    value={composer.mealSlot}
                    onChange={(e) =>
                      setComposer({
                        ...composer,
                        mealSlot: e.target.value as CalendarEntry['mealSlot'],
                      })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-2.5 text-base sm:text-xs font-semibold text-[#161E29]"
                  >
                    {MEAL_SLOT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Texture"
                    value={composer.texture}
                    onChange={(e) => {
                      const newTex = e.target.value as TextureOption;
                      const updatedTitle = composer.titleManuallyEdited
                        ? composer.customTitle
                        : buildComboTitle(composer.selectedFoodIds, allFoods, newTex, customRecipes);
                      setComposer({
                        ...composer,
                        texture: newTex,
                        customTitle: updatedTitle,
                      });
                    }}
                    className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-2.5 text-base sm:text-xs font-semibold text-[#161E29]"
                  >
                    <option value="puree">{TEXTURE_LABELS.puree.short}</option>
                    <option value="mashed">{TEXTURE_LABELS.mashed.short}</option>
                    <option value="finger_food">{TEXTURE_LABELS.finger_food.short}</option>
                  </select>
                </div>

                {/* Mode Tabs: Combo Food Picker vs Recipes vs Suggest */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#F7F8FA] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setComposerTab('combo')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                      composerTab === 'combo'
                        ? 'bg-white text-[#161E29] shadow-xs'
                        : 'text-[#5B6472]'
                    }`}
                  >
                    Pick Foods ({composer.selectedFoodIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerTab('recipes')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                      composerTab === 'recipes'
                        ? 'bg-white text-[#161E29] shadow-xs'
                        : 'text-[#5B6472]'
                    }`}
                  >
                    Recipes
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerTab('suggest')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 ${
                      composerTab === 'suggest'
                        ? 'bg-white text-[#161E29] shadow-xs'
                        : 'text-[#5B6472]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Suggest</span>
                  </button>
                </div>

                {composerTab === 'combo' ? (
                  <div className="space-y-2">
                    <div ref={searchRowRef} className="flex items-center gap-2 scroll-mt-2">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          enterKeyHint="search"
                          value={foodSearch}
                          onChange={(e) => setFoodSearch(e.target.value)}
                          onFocus={() => scrollSearchRowIntoView(searchRowRef.current)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              e.currentTarget.blur();
                            }
                          }}
                          placeholder="Search foods (e.g. Carrot, Pear, Oats)..."
                          className="w-full min-h-[40px] pl-9 pr-9 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] text-base sm:text-sm"
                        />
                        {foodSearch.trim().length > 0 && (
                          <button
                            type="button"
                            onClick={() => setFoodSearch('')}
                            aria-label="Clear search"
                            className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#161E29]"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowFoodFilters((v) => !v)}
                        aria-expanded={showFoodFilters}
                        aria-label="Filter foods by category"
                        title="Filter foods"
                        className={`min-h-[40px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors ${
                          showFoodFilters || composerCat !== 'all'
                            ? 'bg-[#161E29] text-white border-[#161E29]'
                            : 'bg-[#F7F8FA] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        <SlidersHorizontal className="w-4 h-4" />
                        {composerCat !== 'all' && (
                          <span className="text-xs font-mono tabular-nums font-bold">1</span>
                        )}
                      </button>
                    </div>

                    {!showFoodFilters && composerCat !== 'all' && (
                      <div className="flex items-center justify-between gap-2 text-xs text-[#334155] bg-[#F7F8FA] rounded-xl px-3 py-1.5">
                        <span className="truncate">
                          Category:{' '}
                          <strong className="text-[#161E29]">
                            {composerCat === 'Meat'
                              ? 'Meat & Fish'
                              : composerCat === 'Grains'
                              ? 'Grains & Cereals'
                              : composerCat === 'Other'
                              ? 'Dairy & Other'
                              : composerCat}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setComposerCat('all')}
                          className="text-xs font-semibold text-[#161E29] underline shrink-0"
                        >
                          Reset
                        </button>
                      </div>
                    )}

                    {showFoodFilters && (
                      <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'Fruits', label: 'Fruits' },
                            { id: 'Vegetables', label: 'Vegetables' },
                            { id: 'Meat', label: 'Meat & Fish' },
                            { id: 'Grains', label: 'Grains & Cereals' },
                            { id: 'Other', label: 'Dairy & Other' },
                          ] as { id: FoodCategoryChip; label: string }[]
                        ).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setComposerCat(c.id)}
                            className={`min-h-[34px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                              composerCat === c.id
                                ? 'bg-[#161E29] text-white border-[#161E29]'
                                : 'bg-white text-[#5B6472] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div
                      onTouchMove={dismissKeyboard}
                      className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[38dvh] overflow-y-auto pr-0.5"
                    >
                      {filteredFoods.map((food) => {
                        const selected = composer.selectedFoodIds.includes(food.id);
                        const goalCue = getGoalBadgeText(food, foodTracking[food.id], profile);
                        return (
                          <button
                            key={food.id}
                            type="button"
                            onClick={() => toggleComposerFood(food)}
                            className={`min-h-[48px] p-1.5 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                              selected
                                ? 'bg-[#EEF2F6] border-[#161E29] text-[#161E29]'
                                : 'bg-white border-[#E2E8F0] text-[#161E29] hover:bg-[#F7F8FA]'
                            }`}
                          >
                            <FoodIcon foodId={food.id} category={food.category} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold truncate">{food.nameEn}</div>
                              <div className="text-[10px] text-[#5B6472] truncate">
                                {food.category}
                                {goalCue ? ` · ${goalCue}` : ''}
                              </div>
                            </div>
                            {selected && <Check className="w-3.5 h-3.5 text-[#161E29] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : composerTab === 'recipes' ? (
                  <div
                    onTouchMove={dismissKeyboard}
                    className="space-y-1.5 max-h-[42dvh] overflow-y-auto pr-0.5"
                  >
                    {sortedRecipes.map((rec) => {
                      const active = composer.selectedRecipeId === rec.id;
                      return (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => selectComposerRecipe(rec.id)}
                          className={`w-full min-h-[48px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-[#EEF2F6] border-[#161E29]'
                              : 'bg-white border-[#E2E8F0] hover:bg-[#F7F8FA]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FoodIcon foodId={rec.foodIds[0]} size="sm" />
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-semibold text-[#161E29] truncate">
                                {rec.titleEn}
                              </div>
                              <div className="text-[11px] text-[#5B6472] truncate">
                                {rec.titleDe
                                  ? `${rec.titleDe} · ${rec.datasetCategoryLabel || rec.category}`
                                  : rec.datasetCategoryLabel || rec.category}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-[#161E29] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[42dvh] overflow-y-auto pr-0.5">
                    {composerDaySuggestions.length === 0 ? (
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#5B6472]">
                        No automatic suggestions left for this date — pick any food or recipe tab above.
                      </div>
                    ) : (
                      composerDaySuggestions.map((rec) => {
                        const isSelected = composer.selectedSuggestionId === rec.id;
                        return (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => selectComposerSuggestion(rec)}
                            className={`w-full rounded-xl border p-3 space-y-1.5 text-left transition-colors ${
                              isSelected
                                ? 'bg-[#EEF2F6] border-[#161E29]'
                                : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                                    isSelected
                                      ? 'bg-[#161E29] border-[#161E29] text-white'
                                      : 'bg-white border-[#CBD5E1] text-transparent'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </span>
                                <FoodIcon
                                  foodId={rec.foodIds[rec.foodIds.length - 1] || rec.foodIds[0]}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="text-[10px] font-semibold text-[#5B6472] uppercase tracking-wide">
                                    {rec.priorityTag} · {getDisplaySlot(rec.recommendedSlot)}
                                  </div>
                                  <div className="text-sm font-bold text-[#161E29] truncate">
                                    {rec.title}
                                  </div>
                                </div>
                              </div>
                            </div>
                            <p className="text-xs text-[#475569] leading-relaxed">{rec.rationale}</p>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {(composer.selectedFoodIds.length > 0 ||
                !!composer.selectedRecipeId ||
                !!composer.customTitle.trim()) && (
                <div className="px-4 sm:px-5 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] space-y-1 shrink-0">
                  {editingComposerTitle ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={composer.customTitle}
                        onChange={(e) =>
                          setComposer({
                            ...composer,
                            customTitle: e.target.value,
                            titleManuallyEdited: true,
                          })
                        }
                        placeholder="Custom meal name..."
                        className="flex-1 min-h-[38px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-base sm:text-xs font-semibold text-[#161E29]"
                      />
                      <button
                        type="button"
                        onClick={() => setEditingComposerTitle(false)}
                        className="min-h-[38px] px-2.5 rounded-xl bg-[#161E29] text-white text-xs font-semibold"
                      >
                        Done
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#161E29] truncate">
                        {composer.customTitle || 'Selected meal'}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingComposerTitle(true)}
                        aria-label="Edit meal name"
                        title="Edit meal name"
                        className="min-h-[32px] min-w-[32px] rounded-lg text-[#5B6472] hover:bg-white hover:text-[#161E29] flex items-center justify-center shrink-0"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {composer.planRationale && (
                    <p className="text-[11px] text-[#475569] leading-snug">
                      {composer.planRationale}
                    </p>
                  )}
                </div>
              )}

              <div className="px-4 sm:px-5 py-3 bg-[#F7F8FA] border-t border-[#E2E8F0] flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  disabled={
                    composer.selectedFoodIds.length === 0 &&
                    !composer.customTitle.trim() &&
                    !composer.selectedRecipeId
                  }
                  className="flex-1 min-h-[46px] px-3 rounded-xl border border-[#161E29] bg-white text-[#161E29] text-xs sm:text-sm font-semibold hover:bg-[#EEF2F6] disabled:opacity-45 whitespace-nowrap"
                >
                  {composer.mode === 'add' ? 'Save Day' : 'Save Changes'}
                </button>
                <button
                  type="button"
                  onClick={() => saveComposerEntry(true)}
                  disabled={
                    composer.selectedFoodIds.length === 0 &&
                    !composer.customTitle.trim() &&
                    !composer.selectedRecipeId
                  }
                  className="flex-1 min-h-[46px] px-3 rounded-xl bg-[#161E29] text-white text-xs sm:text-sm font-semibold hover:bg-[#243041] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <span>Save &amp; Next Day</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        )}



        {/* Sticky Bottom Done Bar */}
        <div className="bg-white px-4 sm:px-5 py-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#5B6472] font-mono tabular-nums">
            {monthStats.plannedDays} day{monthStats.plannedDays === 1 ? '' : 's'} planned
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-5 rounded-xl bg-[#161E29] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#243041] transition-colors"
          >
            <Check className="w-4 h-4" />
            <span>{isSetupMode ? 'Done · Go to Home Screen' : 'Done'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
