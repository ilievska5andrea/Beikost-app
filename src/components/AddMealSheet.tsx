import React, { useMemo, useRef, useState } from 'react';
import { Check, Info, Milk, Plus, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { ALLERGEN_GUIDES } from '../data/allergens';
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
import { getAllergensOnDate } from '../utils/allergenUtils';
import { formatGermanDate } from '../utils/dateUtils';
import {
  formatCombinedMealTitle,
  MEAL_SLOT_OPTIONS,
  normalizeMealSlot,
  summarizeFoodRecord,
  TEXTURE_LABELS,
} from '../utils/labels';
import {
  getDefaultTextureForProfile,
  getGoalBadgeText,
  isRecipeGoalMatch,
  sortFoodsForProfile,
  sortRecipesForProfile,
} from '../utils/profileLogic';
import {
  findMatchingRecipeForFoods,
  generateProgressionRecommendations,
} from '../utils/recommendationUtils';
import { FoodIcon } from './FoodIcon';
import { FoodPhoto } from './FoodPhoto';

interface AddMealSheetProps {
  profile?: BabyProfile;
  date: string;
  existingSlots?: CalendarEntry['mealSlot'][];
  calendarEntries?: CalendarEntry[];
  allergenTracking?: Record<string, AllergenTracking>;
  pediatricianAdvice?: PediatricianAdvice;
  isMilkOnlyDay?: boolean;
  allFoods: FoodItem[];
  customRecipes?: RecipeItem[];
  foodTracking: Record<string, FoodTrackingRecord>;
  onClose: () => void;
  onAdd: (
    entry: Omit<CalendarEntry, 'id'>,
    options?: { autoCombineSameSlot?: boolean }
  ) => void;
  onSetMilkOnly?: () => void;
}

type AddModeTab = 'foods' | 'recipes' | 'suggested' | 'allergens';
type FoodCategoryFilter = 'all' | 'Fruits' | 'Vegetables' | 'Meat' | 'Grains' | 'Other';

const DEFAULT_PED_ADVICE: PediatricianAdvice = {
  clearedToIntroduce: 'pending',
  clinicianName: '',
  discussedDate: '',
  peanutAdviceNotes: '',
};

const RECIPE_CATS: ('All' | RecipeItem['category'])[] = [
  'All',
  'Vegetable',
  'Fruit',
  'Iron-Rich',
  'Porridge',
];

const SLOT_PRIORITY: CalendarEntry['mealSlot'][] = [
  'Midday',
  'Dinner',
  'Breakfast',
  'Snack / Taste',
];

function pickNextAvailableSlot(occupied: CalendarEntry['mealSlot'][]): CalendarEntry['mealSlot'] {
  const normalized = occupied.map((s) => normalizeMealSlot(s));
  for (const slot of SLOT_PRIORITY) {
    if (!normalized.includes(slot)) return slot;
  }
  return 'Snack / Taste';
}

export const AddMealSheet: React.FC<AddMealSheetProps> = ({
  profile,
  date,
  existingSlots = [],
  calendarEntries = [],
  allergenTracking = {},
  pediatricianAdvice = DEFAULT_PED_ADVICE,
  isMilkOnlyDay = false,
  allFoods,
  customRecipes,
  foodTracking,
  onClose,
  onAdd,
  onSetMilkOnly,
}) => {
  const todayIso = useTodayIso();
  const [tab, setTab] = useState<AddModeTab>('foods');
  const [search, setSearch] = useState('');
  const [foodCat, setFoodCat] = useState<FoodCategoryFilter>('all');
  const [recipeCat, setRecipeCat] = useState<'All' | RecipeItem['category']>('All');

  const [sessionAddedSlots, setSessionAddedSlots] = useState<CalendarEntry['mealSlot'][]>([]);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const occupiedSlots = useMemo(
    () => [
      ...existingSlots.map((s) => normalizeMealSlot(s)),
      ...sessionAddedSlots.map((s) => normalizeMealSlot(s)),
    ],
    [existingSlots, sessionAddedSlots]
  );

  const [mealSlot, setMealSlot] = useState<CalendarEntry['mealSlot']>(() =>
    pickNextAvailableSlot(existingSlots)
  );
  const [slotTouchedByUser, setSlotTouchedByUser] = useState(false);
  const [combineWithExistingSlot, setCombineWithExistingSlot] = useState(false);
  const [selectedTexture, setSelectedTexture] = useState<TextureOption>(() =>
    getDefaultTextureForProfile(profile)
  );
  const [repeatOnly, setRepeatOnly] = useState(false);

  // Staged selection (requires Save / + Add Another — never closes immediately on food tap)
  const [multiFoodIds, setMultiFoodIds] = useState<string[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);
  const [selectedSuggestionId, setSelectedSuggestionId] = useState<string | null>(null);
  const [selectedAllergenId, setSelectedAllergenId] = useState<string | null>(null);

  const [showCarrotDiffTip, setShowCarrotDiffTip] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const searchRowRef = useRef<HTMLDivElement>(null);

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = sortFoodsForProfile(allFoods, foodTracking, profile);
    return sorted.filter((f) => {
      const rec = summarizeFoodRecord(foodTracking[f.id]);
      if (repeatOnly && !rec.introduced) return false;
      if (foodCat === 'Fruits' && f.category !== 'Fruits') return false;
      if (foodCat === 'Vegetables' && f.category !== 'Vegetables') return false;
      if (foodCat === 'Meat' && f.category !== 'Meat' && f.category !== 'Fish') return false;
      if (foodCat === 'Grains' && f.category !== 'Cereals & Carbohydrates') return false;
      if (
        foodCat === 'Other' &&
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
  }, [allFoods, foodCat, foodTracking, profile, repeatOnly, search]);

  const allRecipes = useMemo(() => mergeRecipes(customRecipes), [customRecipes]);

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = sortRecipesForProfile(allRecipes, profile);
    return sorted.filter((r) => {
      if (recipeCat !== 'All' && r.category !== recipeCat) return false;
      if (!q) return true;
      return (
        r.titleEn.toLowerCase().includes(q) ||
        r.titleDe.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        (r.datasetCategoryLabel || '').toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.toLowerCase().includes(q)) ||
        (r.tags || []).some((t) => t.toLowerCase().includes(q) || t.replace(/_/g, ' ').toLowerCase().includes(q))
      );
    });
  }, [allRecipes, profile, recipeCat, search]);

  const suggestedMeals = useMemo(() => {
    const fallbackProfile: BabyProfile = profile || {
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
      fallbackProfile,
      todayIso,
      { targetDate: date, calendarEntries, customRecipes }
    ).recommendations;
  }, [
    allFoods,
    allergenTracking,
    calendarEntries,
    customRecipes,
    date,
    foodTracking,
    pediatricianAdvice,
    profile,
    todayIso,
  ]);

  const matchedMultiRecipe = useMemo(
    () =>
      multiFoodIds.length > 1
        ? findMatchingRecipeForFoods(multiFoodIds, customRecipes)
        : undefined,
    [customRecipes, multiFoodIds]
  );

  const selectedRecipe = useMemo(
    () => getRecipeById(selectedRecipeId ?? undefined, customRecipes),
    [customRecipes, selectedRecipeId]
  );

  const foodById = useMemo(() => new Map(allFoods.map((f) => [f.id, f])), [allFoods]);
  useModalBehavior(true, onClose);

  const selectedSuggestion = useMemo(
    () =>
      selectedSuggestionId
        ? suggestedMeals.find((s) => s.id === selectedSuggestionId)
        : undefined,
    [selectedSuggestionId, suggestedMeals]
  );

  const selectedAllergen = useMemo(
    () =>
      selectedAllergenId
        ? ALLERGEN_GUIDES.find((a) => a.id === selectedAllergenId)
        : undefined,
    [selectedAllergenId]
  );

  const stagedTitle = useMemo(() => {
    if (selectedRecipe) return selectedRecipe.titleEn;
    if (selectedSuggestion) return selectedSuggestion.title;
    if (selectedAllergen) return selectedAllergen.nameEn;
    if (multiFoodIds.length === 1) {
      return foodById.get(multiFoodIds[0])?.nameEn || 'Selected meal';
    }
    if (multiFoodIds.length > 1) {
      if (matchedMultiRecipe) return matchedMultiRecipe.titleEn;
      return formatCombinedMealTitle(multiFoodIds, allFoods, selectedTexture);
    }
    return '';
  }, [
    allFoods,
    matchedMultiRecipe,
    multiFoodIds,
    selectedAllergen,
    selectedRecipe,
    selectedSuggestion,
    selectedTexture,
  ]);

  const hasSelection =
    multiFoodIds.length > 0 ||
    !!selectedRecipe ||
    !!selectedSuggestion ||
    !!selectedAllergen;

  const clearSelection = () => {
    setMultiFoodIds([]);
    setSelectedRecipeId(null);
    setSelectedSuggestionId(null);
    setSelectedAllergenId(null);
  };

  const toggleMultiFood = (id: string) => {
    dismissKeyboard();
    setSelectedRecipeId(null);
    setSelectedSuggestionId(null);
    setSelectedAllergenId(null);
    setSavedToast(null);
    setMultiFoodIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectRecipe = (r: RecipeItem) => {
    dismissKeyboard();
    setSavedToast(null);
    if (selectedRecipeId === r.id) {
      setSelectedRecipeId(null);
      return;
    }
    setMultiFoodIds([]);
    setSelectedSuggestionId(null);
    setSelectedAllergenId(null);
    setSelectedRecipeId(r.id);
    if (r.category === 'Porridge') {
      setSelectedTexture('puree');
      if (!slotTouchedByUser && !occupiedSlots.includes('Dinner')) {
        setMealSlot('Dinner');
        setCombineWithExistingSlot(false);
      }
    } else {
      setSelectedTexture(getDefaultTextureForProfile(profile, undefined, r.defaultTexture));
    }
  };

  const handleSelectSuggestion = (rec: (typeof suggestedMeals)[number]) => {
    setSavedToast(null);
    if (selectedSuggestionId === rec.id) {
      setSelectedSuggestionId(null);
      return;
    }
    setMultiFoodIds([]);
    setSelectedRecipeId(null);
    setSelectedAllergenId(null);
    setSelectedSuggestionId(rec.id);
    setSelectedTexture(rec.recommendedTexture);
    if (!slotTouchedByUser && !occupiedSlots.includes(rec.recommendedSlot)) {
      setMealSlot(rec.recommendedSlot);
      setCombineWithExistingSlot(false);
    }
  };

  const handleSelectAllergen = (ag: (typeof ALLERGEN_GUIDES)[number]) => {
    setSavedToast(null);
    if (selectedAllergenId === ag.id) {
      setSelectedAllergenId(null);
      return;
    }
    setMultiFoodIds([]);
    setSelectedRecipeId(null);
    setSelectedSuggestionId(null);
    setSelectedAllergenId(ag.id);
    const linkedFood = foodById.get(ag.linkedFoodId);
    setSelectedTexture(
      getDefaultTextureForProfile(profile, linkedFood?.suitableTextures, 'puree')
    );
  };

  const buildStagedEntry = (): Omit<CalendarEntry, 'id'> | null => {
    if (selectedRecipe) {
      const detectedAllergens = detectRecipeAllergenIds(selectedRecipe, allFoods);
      return {
        date,
        mealSlot,
        recipeId: selectedRecipe.id,
        foodId: selectedRecipe.foodIds[0],
        foodIds: selectedRecipe.foodIds,
        texture: selectedRecipe.category === 'Porridge' ? 'puree' : selectedTexture,
        isAllergenIntro: detectedAllergens.length > 0,
        allergenId: detectedAllergens[0],
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
        recommendationType: selectedRecipe.recommendationType,
      };
    }

    if (selectedSuggestion) {
      const matchedFoods = selectedSuggestion.foodIds
        .map((id) => foodById.get(id))
        .filter((f): f is FoodItem => !!f);
      const allergenFood = matchedFoods.find((f) => f.isCommonAllergen);
      return {
        date,
        mealSlot,
        foodId: selectedSuggestion.foodIds[0],
        foodIds: selectedSuggestion.foodIds,
        recipeId: selectedSuggestion.recipeId,
        customTitle: selectedSuggestion.recipeId ? undefined : selectedSuggestion.title,
        texture: selectedTexture,
        isAllergenIntro: !!allergenFood,
        allergenId: allergenFood?.allergenId,
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
        recommendationType: 'practical_suggestion',
        planRationale: selectedSuggestion.rationale,
      };
    }

    if (selectedAllergen) {
      return {
        date,
        mealSlot,
        foodId: selectedAllergen.linkedFoodId,
        foodIds: [selectedAllergen.linkedFoodId],
        texture: selectedTexture,
        isAllergenIntro: true,
        allergenId: selectedAllergen.id,
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
        recommendationType: 'official_german',
        planRationale: `Optional allergen introduction: ${selectedAllergen.nameEn}. ${selectedAllergen.startingQuantity}`,
      };
    }

    if (multiFoodIds.length > 0) {
      const pickedFoods = multiFoodIds
        .map((id) => foodById.get(id))
        .filter((f): f is FoodItem => !!f);
      const allergenFood = pickedFoods.find((f) => f.isCommonAllergen);
      const singleFood = pickedFoods.length === 1 ? pickedFoods[0] : undefined;
      const resolvedTexture = singleFood
        ? singleFood.suitableTextures.includes(selectedTexture)
          ? selectedTexture
          : singleFood.defaultTexture
        : matchedMultiRecipe?.category === 'Porridge'
        ? 'puree'
        : selectedTexture;

      const matchedAllergens = matchedMultiRecipe
        ? detectRecipeAllergenIds(matchedMultiRecipe, allFoods)
        : [];
      return {
        date,
        mealSlot,
        foodId: multiFoodIds[0],
        foodIds: multiFoodIds,
        recipeId: matchedMultiRecipe?.id,
        customTitle:
          multiFoodIds.length > 1 || matchedMultiRecipe ? stagedTitle : undefined,
        texture: resolvedTexture,
        isAllergenIntro: !!allergenFood || matchedAllergens.length > 0,
        allergenId: allergenFood?.allergenId || matchedAllergens[0],
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
        recommendationType:
          matchedMultiRecipe?.recommendationType ||
          pickedFoods[0]?.recommendationType ||
          'practical_suggestion',
      };
    }

    return null;
  };

  const commitStagedMeal = (keepOpenForAnother: boolean) => {
    const entry = buildStagedEntry();
    if (!entry) return;

    const slotOccupied = occupiedSlots.includes(normalizeMealSlot(mealSlot));
    onAdd(entry, {
      autoCombineSameSlot: slotOccupied ? combineWithExistingSlot : false,
    });

    if (keepOpenForAnother) {
      const nextOccupied = [...occupiedSlots, normalizeMealSlot(mealSlot)];
      const nextSlot = pickNextAvailableSlot(nextOccupied);
      setSessionAddedSlots((prev) => [...prev, mealSlot]);
      setSavedToast(`Saved "${stagedTitle}" (${mealSlot}). Pick another meal for this day.`);
      clearSelection();
      setMealSlot(nextSlot);
      setSlotTouchedByUser(false);
      setCombineWithExistingSlot(false);
    } else {
      onClose();
    }
  };

  const isCurrentSlotOccupied = occupiedSlots.includes(normalizeMealSlot(mealSlot));

  return (
    <div
      className="fixed inset-x-0 top-0 h-[var(--vvh,100dvh)] z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Add food or recipe to calendar"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[calc(var(--vvh,100dvh)-0.5rem)] sm:max-h-[92dvh] flex flex-col bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl border border-[#E2E8F0] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#161E29]">Add to Day Plan</h2>
          </div>
          <div className="flex items-center gap-1">
            {onSetMilkOnly && !isMilkOnlyDay && (
              <button
                type="button"
                onClick={() => {
                  onSetMilkOnly();
                  onClose();
                }}
                className="min-h-[38px] px-2.5 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-semibold text-[#161E29] inline-flex items-center gap-1.5"
                title="Record milk only / no solids for this day"
              >
                <Milk className="w-3.5 h-3.5" />
                <span>No Food (Milk)</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F7F8FA]"
              aria-label="Close add meal sheet"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1">
          {savedToast && (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 text-xs font-semibold text-[#065F46] flex items-center justify-between gap-2">
              <span>{savedToast}</span>
              <button
                type="button"
                onClick={() => setSavedToast(null)}
                className="text-[11px] underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Meal slot & texture selectors */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-[#5B6472] mb-1">Meal Slot</label>
              <select
                value={mealSlot}
                onChange={(e) => {
                  setMealSlot(e.target.value as CalendarEntry['mealSlot']);
                  setSlotTouchedByUser(true);
                  setCombineWithExistingSlot(false);
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-2.5 text-base sm:text-sm"
              >
                {MEAL_SLOT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5B6472] mb-1">Texture</label>
              <select
                value={selectedTexture}
                onChange={(e) => setSelectedTexture(e.target.value as TextureOption)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-2.5 text-base sm:text-sm"
              >
                <option value="puree">{TEXTURE_LABELS.puree.short}</option>
                <option value="mashed">{TEXTURE_LABELS.mashed.short}</option>
                <option value="finger_food">{TEXTURE_LABELS.finger_food.short}</option>
              </select>
            </div>
          </div>

          {isCurrentSlotOccupied && (
            <div className="text-[11px] text-[#334155] bg-[#EEF2F6] border border-[#CBD5E1] rounded-xl px-3 py-2 space-y-1.5">
              <div>
                This day already has a <strong>{mealSlot}</strong> meal:
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCombineWithExistingSlot(false)}
                  className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                    !combineWithExistingSlot
                      ? 'bg-[#161E29] text-white border-[#161E29]'
                      : 'bg-white text-[#334155] border-[#CBD5E1]'
                  }`}
                >
                  Add as separate meal
                </button>
                <button
                  type="button"
                  onClick={() => setCombineWithExistingSlot(true)}
                  className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                    combineWithExistingSlot
                      ? 'bg-[#161E29] text-white border-[#161E29]'
                      : 'bg-white text-[#334155] border-[#CBD5E1]'
                  }`}
                >
                  Combine with {mealSlot}
                </button>
              </div>
            </div>
          )}

          {(() => {
            const existingAllergens = getAllergensOnDate(date, calendarEntries, allFoods, customRecipes);
            if (existingAllergens.length === 0) return null;
            const names = existingAllergens.map((a) => a.labelEn).join(' & ');
            const hasUnintroduced = existingAllergens.some(
              (a) => !allergenTracking[a.allergenId]?.introduced
            );
            return (
              <div className="text-[11px] text-[#78350F] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-1.5">
                Allergen already on {formatGermanDate(date)}: <strong>{names}</strong>.{' '}
                {hasUnintroduced
                  ? 'Consider spacing new common allergens on separate days.'
                  : 'Avoid adding another unintroduced allergen on the same day.'}
              </div>
            );
          })()}

          {/* Mode tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-[#F7F8FA] rounded-xl">
            <button
              type="button"
              onClick={() => setTab('foods')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                tab === 'foods' ? 'bg-white text-[#161E29] shadow-xs' : 'text-[#5B6472]'
              }`}
            >
              Foods
            </button>
            <button
              type="button"
              onClick={() => setTab('recipes')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                tab === 'recipes' ? 'bg-white text-[#161E29] shadow-xs' : 'text-[#5B6472]'
              }`}
            >
              Recipes
            </button>
            <button
              type="button"
              onClick={() => setTab('suggested')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 ${
                tab === 'suggested' ? 'bg-white text-[#161E29] shadow-xs' : 'text-[#5B6472]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Suggest</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('allergens')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                tab === 'allergens' ? 'bg-white text-[#161E29] shadow-xs' : 'text-[#5B6472]'
              }`}
            >
              Allergens
            </button>
          </div>

          {(tab === 'foods' || tab === 'recipes') && (
            <div ref={searchRowRef} className="space-y-2 scroll-mt-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    enterKeyHint="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onFocus={() => scrollSearchRowIntoView(searchRowRef.current)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                    }}
                    placeholder={
                      tab === 'foods' ? 'Search foods (e.g. Carrot, Pear)...' : 'Search recipes...'
                    }
                    className="w-full min-h-[42px] pl-9 pr-9 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] text-base sm:text-sm"
                  />
                  {search.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#161E29]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {(() => {
                  const activeCount =
                    tab === 'foods'
                      ? (foodCat !== 'all' ? 1 : 0) + (repeatOnly ? 1 : 0)
                      : recipeCat !== 'All'
                      ? 1
                      : 0;
                  return (
                    <button
                      type="button"
                      onClick={() => setShowFilters((v) => !v)}
                      aria-expanded={showFilters}
                      aria-label="Filter options"
                      title="Filter options"
                      className={`min-h-[42px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors ${
                        showFilters || activeCount > 0
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-[#F7F8FA] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                      {activeCount > 0 && (
                        <span className="text-xs font-mono tabular-nums font-bold">
                          {activeCount}
                        </span>
                      )}
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => setShowCarrotDiffTip((v) => !v)}
                  className={`min-h-[42px] min-w-[42px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                    showCarrotDiffTip
                      ? 'bg-[#161E29] text-white border-[#161E29]'
                      : 'bg-white text-[#5B6472] border-[#CBD5E1] hover:text-[#161E29]'
                  }`}
                  aria-label="Difference between single food and recipe"
                  title="Foods vs. Recipes guide"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>

              {showCarrotDiffTip && (
                <div className="text-xs text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 space-y-1">
                  <div>
                    <strong>Single food (e.g. Carrot):</strong> Best for quick daily planning or combining 2+ foods—pick Puree, Mashed, or Piece texture and track reactions.
                  </div>
                  <div>
                    <strong>Recipe (e.g. Simple Carrot Puree):</strong> Includes full batch gram amounts (e.g. 100 g carrot + rapeseed oil) and step-by-step preparation.
                  </div>
                </div>
              )}

              {!showFilters &&
                ((tab === 'foods' && (foodCat !== 'all' || repeatOnly)) ||
                  (tab === 'recipes' && recipeCat !== 'All')) && (
                  <div className="flex items-center justify-between gap-2 text-xs text-[#334155] bg-[#F7F8FA] rounded-xl px-3 py-1.5">
                    <span className="truncate">
                      Filtered:{' '}
                      <strong className="text-[#161E29]">
                        {tab === 'foods'
                          ? [
                              foodCat !== 'all' ? foodCat : null,
                              repeatOnly ? 'Introduced only' : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')
                          : recipeCat}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (tab === 'foods') {
                          setFoodCat('all');
                          setRepeatOnly(false);
                        } else {
                          setRecipeCat('All');
                        }
                      }}
                      className="text-xs font-semibold text-[#161E29] underline shrink-0"
                    >
                      Reset
                    </button>
                  </div>
                )}

              {showFilters && tab === 'foods' && (
                <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'Fruits', label: 'Fruits' },
                        { id: 'Vegetables', label: 'Vegetables' },
                        { id: 'Meat', label: 'Meat & Fish' },
                        { id: 'Grains', label: 'Grains & Cereals' },
                        { id: 'Other', label: 'Dairy & Other' },
                      ] as { id: FoodCategoryFilter; label: string }[]
                    ).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setFoodCat(c.id)}
                        className={`min-h-[34px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                          foodCat === c.id
                            ? 'bg-[#161E29] text-white border-[#161E29]'
                            : 'bg-white text-[#5B6472] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setRepeatOnly((v) => !v)}
                    className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                      repeatOnly
                        ? 'bg-[#161E29] border-[#161E29] text-white'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#5B6472]'
                    }`}
                  >
                    {repeatOnly ? 'Introduced only ✓' : 'Introduced foods only'}
                  </button>
                </div>
              )}

              {showFilters && tab === 'recipes' && (
                <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap gap-1.5">
                  {RECIPE_CATS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setRecipeCat(c)}
                      className={`min-h-[34px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                        recipeCat === c
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-white text-[#5B6472] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            onTouchMove={dismissKeyboard}
            className="max-h-[42dvh] overflow-y-auto pr-0.5"
          >
            {tab === 'foods' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filteredFoods.map((f) => {
                  const goalCue = getGoalBadgeText(f, foodTracking[f.id], profile);
                  const isChecked = multiFoodIds.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => toggleMultiFood(f.id)}
                      className={`min-h-[132px] rounded-2xl border p-3 text-center flex flex-col items-center justify-between gap-2 transition-colors ${
                        isChecked
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-white border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#161E29]'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between gap-1 text-[10px] min-h-[16px]">
                        <span
                          className={`font-medium truncate ${
                            isChecked ? 'text-white/75' : 'text-[#64748B]'
                          }`}
                        >
                          {f.fromMonth
                            ? f.fromMonth.replace('From ', '')
                            : f.category.split(' ')[0]}
                        </span>
                        {isChecked ? (
                          <Check className="w-3.5 h-3.5 text-white shrink-0" />
                        ) : goalCue ? (
                          <span className="text-[#16A34A] font-semibold shrink-0">Goal</span>
                        ) : f.isCommonAllergen ? (
                          <span className="text-[#B45309] font-semibold shrink-0">Allergen</span>
                        ) : f.isGoodIronSource ? (
                          <span className="text-[#161E29] font-semibold shrink-0">Iron</span>
                        ) : null}
                      </div>

                      <FoodPhoto
                        photoUrl={getFoodPhotoUrl(f.id, f.category, f.nameEn)}
                        alt={f.nameEn}
                        fallbackFoodId={f.id}
                        fallbackCategory={f.category}
                        size="lg"
                      />

                      <div className="w-full min-w-0 space-y-0.5">
                        <div className="text-xs sm:text-sm font-bold truncate leading-snug">
                          {f.nameEn}
                        </div>
                        <div
                          className={`text-[11px] truncate ${
                            isChecked ? 'text-white/75' : 'text-[#5B6472]'
                          }`}
                        >
                          {f.nameDe}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'recipes' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filteredRecipes.map((r) => {
                  const goalMatch = isRecipeGoalMatch(r, profile);
                  const isSelected = selectedRecipeId === r.id;
                  const shortTime =
                    r.cookTimeApprox.match(
                      /^\s*(\d+(?:\.\d+)?(?:\s*[–-]\s*\d+(?:\.\d+)?)?\s*(?:min|hours?|hrs?))/i
                    )?.[1] || r.cookTimeApprox.replace(/\s*\([^)]*\)/g, '').trim();
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleSelectRecipe(r)}
                      className={`min-h-[140px] rounded-2xl border p-3 text-center flex flex-col items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-white border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#161E29]'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between gap-1 text-[10px] min-h-[16px]">
                        <span
                          className={`font-medium truncate ${
                            isSelected ? 'text-white/75' : 'text-[#64748B]'
                          }`}
                        >
                          {r.category}
                        </span>
                        {isSelected ? (
                          <Check className="w-3.5 h-3.5 text-white shrink-0" />
                        ) : goalMatch ? (
                          <span className="text-[#16A34A] font-semibold shrink-0">Goal</span>
                        ) : null}
                      </div>

                      <FoodPhoto
                        photoUrl={getRecipePhotoUrl(r, allFoods)}
                        alt={r.titleEn}
                        fallbackFoodId={r.foodIds[0]}
                        size="lg"
                      />

                      <div className="w-full min-w-0 space-y-0.5">
                        <div className="text-xs sm:text-sm font-bold line-clamp-2 leading-snug">
                          {r.titleEn}
                        </div>
                        <div
                          className={`text-[10px] font-mono tabular-nums ${
                            isSelected ? 'text-white/75' : 'text-[#5B6472]'
                          }`}
                        >
                          {shortTime}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'suggested' && (
              <div className="space-y-2">
                {suggestedMeals.map((rec) => {
                  const isSelected = selectedSuggestionId === rec.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => handleSelectSuggestion(rec)}
                      className={`w-full rounded-xl border p-3 space-y-1.5 text-left transition-colors ${
                        isSelected
                          ? 'bg-[#EEF2F6] border-[#161E29]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#161E29] border-[#161E29] text-white'
                                : 'bg-white border-[#CBD5E1] text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </span>
                          <FoodIcon
                            foodId={rec.foodIds[rec.foodIds.length - 1] || rec.foodIds[0]}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] font-semibold text-[#5B6472] uppercase tracking-wide">
                              {rec.priorityTag} · {rec.recommendedSlot}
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
                })}
              </div>
            )}

            {tab === 'allergens' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ALLERGEN_GUIDES.map((ag) => {
                  const isSelected = selectedAllergenId === ag.id;
                  return (
                    <button
                      key={ag.id}
                      type="button"
                      onClick={() => handleSelectAllergen(ag)}
                      className={`min-h-[126px] rounded-2xl border p-3 text-center flex flex-col items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-[#92400E] border-[#92400E] text-white'
                          : 'border-[#FDE68A] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#161E29]'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between gap-1 text-[10px] min-h-[16px]">
                        <span
                          className={`font-medium truncate ${
                            isSelected ? 'text-white/80' : 'text-[#78350F]'
                          }`}
                        >
                          {ag.id === 'peanut' ? 'Ask ped.' : 'Allergen'}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                      </div>
                      <FoodIcon foodId={ag.linkedFoodId} size="lg" />
                      <div className="w-full min-w-0">
                        <div className="text-xs sm:text-sm font-bold truncate">{ag.nameEn}</div>
                        <div
                          className={`text-[11px] truncate ${
                            isSelected ? 'text-white/80' : 'text-[#78350F]'
                          }`}
                        >
                          {ag.nameDe}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Save Footer (always visible once a meal is selected or after adding meals) */}
        {(hasSelection || sessionAddedSlots.length > 0) && (
          <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] space-y-2.5 shrink-0">
            {hasSelection ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#5B6472]">
                      {mealSlot} · {TEXTURE_LABELS[selectedTexture].short}
                      {multiFoodIds.length > 1 ? ` · ${multiFoodIds.length} foods combined` : ''}
                    </div>
                    <div className="text-sm font-bold text-[#161E29] truncate">
                      {stagedTitle}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="min-h-[36px] px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#5B6472] hover:text-[#161E29] shrink-0"
                  >
                    Clear
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => commitStagedMeal(true)}
                    className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-semibold text-[#161E29] inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save &amp; Add Another</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => commitStagedMeal(false)}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#161E29] hover:bg-[#243041] text-white text-xs font-semibold"
                  >
                    Save
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#161E29]">
                  {sessionAddedSlots.length} meal{sessionAddedSlots.length === 1 ? '' : 's'} added to{' '}
                  {formatGermanDate(date)}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-5 rounded-xl bg-[#161E29] hover:bg-[#243041] text-white text-xs font-semibold"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
