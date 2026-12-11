import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  Milk,
  Search,
  ShoppingBasket,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { getFoodPhotoUrl } from '../data/foodImages';
import { detectRecipeAllergenIds, getRecipeById } from '../data/recipes';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { dismissKeyboard, scrollSearchRowIntoView } from '../hooks/useVisualViewport';
import {
  BabyProfile,
  CalendarEntry,
  FoodItem,
  FoodTrackingRecord,
  RecipeItem,
  ShoppingCategory,
  TextureOption,
} from '../types';
import { addDays, formatGermanDate } from '../utils/dateUtils';
import {
  formatCombinedMealTitle,
  getMealSlotLabel,
  MEAL_SLOT_OPTIONS,
  normalizeMealSlot,
} from '../utils/labels';
import {
  getDefaultTextureForProfile,
  sortFoodsForProfile,
} from '../utils/profileLogic';
import { findMatchingRecipeForFoods } from '../utils/recommendationUtils';
import { mapFoodCategoryToShopping } from '../utils/shoppingUtils';
import { FoodPhoto } from './FoodPhoto';

interface QuickEditMealSheetProps {
  profile?: BabyProfile;
  entry: CalendarEntry;
  dayEntries?: CalendarEntry[];
  allFoods: FoodItem[];
  customRecipes?: RecipeItem[];
  foodTracking: Record<string, FoodTrackingRecord>;
  onClose: () => void;
  onReplaceFood: (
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
    }
  ) => void;
  onAddEntry?: (entry: Omit<CalendarEntry, 'id'>) => void;
  onMoveToDate: (entryId: string, targetDate: string) => void;
  onSkipDay: (entryId: string, shiftLaterDays: boolean) => void;
  onChangeMealSlot?: (entryId: string, mealSlot: CalendarEntry['mealSlot']) => void;
  onMarkMilkOnly?: () => void;
  onAddIngredientsToList?: (
    items: {
      name: string;
      quantity?: string;
      category?: ShoppingCategory;
      foodId?: string;
    }[]
  ) => number;
  onDelete: (entryId: string) => void;
}

type InlinePanel = 'skip' | 'move' | 'delete' | null;
type EditFoodCategoryFilter = 'all' | 'Fruits' | 'Vegetables' | 'Meat' | 'Grains' | 'Other';

function getEntryFoodIds(e: CalendarEntry, customRecipes?: RecipeItem[]): string[] {
  if (e.foodIds && e.foodIds.length > 0) return e.foodIds;
  if (e.recipeId) {
    const r = getRecipeById(e.recipeId, customRecipes);
    if (r) return r.foodIds;
  }
  return e.foodId ? [e.foodId] : [];
}

function getEntryDisplayTitle(
  e: CalendarEntry,
  foodById: ReadonlyMap<string, FoodItem>,
  customRecipes?: RecipeItem[]
): string {
  if (e.customTitle) return e.customTitle;
  if (e.recipeId) {
    const r = getRecipeById(e.recipeId, customRecipes);
    if (r) return r.titleEn;
  }
  const ids = getEntryFoodIds(e, customRecipes);
  if (ids.length > 0) {
    const f = foodById.get(ids[0]);
    if (f) return f.nameEn;
  }
  return 'Planned meal';
}

export const QuickEditMealSheet: React.FC<QuickEditMealSheetProps> = ({
  profile,
  entry,
  dayEntries,
  allFoods,
  customRecipes,
  foodTracking,
  onClose,
  onReplaceFood,
  onAddEntry,
  onMoveToDate,
  onSkipDay,
  onChangeMealSlot,
  onMarkMilkOnly,
  onAddIngredientsToList,
  onDelete,
}) => {
  useModalBehavior(true, onClose);
  const foodById = useMemo(() => new Map(allFoods.map((f) => [f.id, f])), [allFoods]);

  const effectiveDayEntries = useMemo(
    () => (dayEntries && dayEntries.length > 0 ? dayEntries : [entry]),
    [dayEntries, entry]
  );

  const initialSlot = useMemo(() => normalizeMealSlot(entry.mealSlot), [entry.mealSlot]);
  const [selectedSlot, setSelectedSlot] = useState<CalendarEntry['mealSlot']>(initialSlot);
  const [movingInitialEntry, setMovingInitialEntry] = useState(false);

  const entryBySlot = useMemo(() => {
    const map = new Map<CalendarEntry['mealSlot'], CalendarEntry>();
    for (const item of effectiveDayEntries) {
      if (item.skipped && item.id !== entry.id) continue;
      const slot = normalizeMealSlot(item.mealSlot);
      if (item.id === entry.id || !map.has(slot)) {
        map.set(slot, item);
      }
    }
    return map;
  }, [effectiveDayEntries, entry.id]);

  // Active target entry when editing an existing slot (or moving initial entry into an empty slot)
  const targetEntry: CalendarEntry | undefined = useMemo(() => {
    if (movingInitialEntry) return entry;
    return entryBySlot.get(selectedSlot);
  }, [entry, entryBySlot, movingInitialEntry, selectedSlot]);

  const initialTargetFoodIds = useMemo(
    () => (targetEntry ? getEntryFoodIds(targetEntry, customRecipes) : []),
    [customRecipes, targetEntry]
  );

  const [comboIds, setComboIds] = useState<string[]>(() => getEntryFoodIds(entry, customRecipes));
  const [activePanel, setActivePanel] = useState<InlinePanel>(null);
  const [search, setSearch] = useState('');
  const [foodCat, setFoodCat] = useState<EditFoodCategoryFilter>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [moveDate, setMoveDate] = useState(() => addDays(entry.date, 1));
  const [shoppingToast, setShoppingToast] = useState<string | null>(null);
  const searchRowRef = useRef<HTMLDivElement>(null);

  const headerTitle = useMemo(() => {
    if (!targetEntry) {
      return `Add ${getMealSlotLabel(selectedSlot)}`;
    }
    return getEntryDisplayTitle(targetEntry, foodById, customRecipes);
  }, [customRecipes, foodById, selectedSlot, targetEntry]);

  const handleSelectSlot = (slot: CalendarEntry['mealSlot']) => {
    setSelectedSlot(slot);
    setActivePanel(null);
    setMovingInitialEntry(false);

    const existing = entryBySlot.get(slot);
    if (existing) {
      setComboIds(getEntryFoodIds(existing, customRecipes));
    } else {
      // Empty slot selected -> ready to add a new meal for this slot
      setComboIds([]);
    }
  };

  const handleToggleMoveInitialHere = () => {
    const next = !movingInitialEntry;
    setMovingInitialEntry(next);
    if (next) {
      setComboIds(getEntryFoodIds(entry, customRecipes));
    } else {
      setComboIds([]);
    }
  };

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = sortFoodsForProfile(allFoods, foodTracking, profile);
    return sorted.filter((f) => {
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
  }, [allFoods, foodCat, foodTracking, profile, search]);

  const toggleComboFood = (id: string) => {
    dismissKeyboard();
    setComboIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const ingredientsChanged = useMemo(() => {
    if (comboIds.length !== initialTargetFoodIds.length) return true;
    const sortedA = [...comboIds].sort();
    const sortedB = [...initialTargetFoodIds].sort();
    return sortedA.some((id, idx) => id !== sortedB[idx]);
  }, [comboIds, initialTargetFoodIds]);

  const handleSave = () => {
    if (comboIds.length === 0) {
      if (targetEntry && initialTargetFoodIds.length === 0) {
        if (onChangeMealSlot && selectedSlot !== normalizeMealSlot(targetEntry.mealSlot)) {
          onChangeMealSlot(targetEntry.id, selectedSlot);
        }
        onClose();
      }
      return;
    }

    const selectedFoods = comboIds
      .map((id) => foodById.get(id))
      .filter((f): f is FoodItem => !!f);
    const matchedRecipe =
      comboIds.length > 1 ? findMatchingRecipeForFoods(comboIds, customRecipes) : undefined;
    const allergenFood = selectedFoods.find((f) => f.isCommonAllergen);
    const singleFood = selectedFoods.length === 1 ? selectedFoods[0] : undefined;
    const resolvedTexture: TextureOption =
      matchedRecipe?.category === 'Porridge'
        ? 'puree'
        : targetEntry?.texture ||
          getDefaultTextureForProfile(profile, singleFood?.suitableTextures, entry.texture || 'puree');

    const title = matchedRecipe
      ? matchedRecipe.titleEn
      : formatCombinedMealTitle(comboIds, allFoods, resolvedTexture);

    const matchedRecipeAllergens = matchedRecipe
      ? detectRecipeAllergenIds(matchedRecipe, allFoods)
      : [];
    const resolvedAllergenId = allergenFood?.allergenId || matchedRecipeAllergens[0];
    const resolvedIsAllergen = Boolean(allergenFood || matchedRecipeAllergens.length > 0);

    if (!targetEntry) {
      // Creating a brand-new meal for the selected slot on this day
      if (onAddEntry) {
        onAddEntry({
          date: entry.date,
          mealSlot: selectedSlot,
          foodId: comboIds[0],
          foodIds: comboIds,
          recipeId: matchedRecipe?.id,
          customTitle: comboIds.length > 1 || matchedRecipe ? title : undefined,
          texture: resolvedTexture,
          isAllergenIntro: resolvedIsAllergen,
          allergenId: resolvedAllergenId,
          completed: false,
          skipped: false,
          outcome: 'not_offered',
          notes: '',
          recommendationType:
            matchedRecipe?.recommendationType ||
            singleFood?.recommendationType ||
            'practical_suggestion',
        });
      }
      onClose();
      return;
    }

    const slotChanged = selectedSlot !== normalizeMealSlot(targetEntry.mealSlot);

    if (ingredientsChanged) {
      onReplaceFood(targetEntry.id, {
        mealSlot: selectedSlot,
        foodId: comboIds[0],
        foodIds: comboIds,
        recipeId: matchedRecipe?.id,
        customTitle: comboIds.length > 1 || matchedRecipe ? title : undefined,
        texture: matchedRecipe?.category === 'Porridge' ? 'puree' : undefined,
        isAllergenIntro: resolvedIsAllergen,
        allergenId: resolvedAllergenId,
      });
    } else if (slotChanged && onChangeMealSlot) {
      onChangeMealSlot(targetEntry.id, selectedSlot);
    }

    onClose();
  };

  const isAddingNewSlot = !targetEntry;
  const canSave = comboIds.length > 0 || (!!targetEntry && initialTargetFoodIds.length === 0);

  return (
    <div
      className="fixed inset-x-0 top-0 h-[var(--vvh,100dvh)] z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Edit planned meal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[calc(var(--vvh,100dvh)-0.5rem)] sm:max-h-[92dvh] flex flex-col bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl border border-[#E2E8F0] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <h2 className="text-base font-bold text-[#161E29] truncate">{headerTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close edit sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {/* Meal Slot Selector (tap occupied slot to edit, tap empty slot to add a meal) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {MEAL_SLOT_OPTIONS.map((opt) => {
              const activeSlot = selectedSlot === opt.value;
              const hasMeal = entryBySlot.has(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectSlot(opt.value)}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                    activeSlot
                      ? 'bg-[#161E29] text-white border-[#161E29]'
                      : 'bg-[#F8FAFC] text-[#161E29] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <span>{opt.label}</span>
                  {hasMeal && !activeSlot && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[#161E29] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Optional Move-Here toggle when an empty slot is selected */}
          {!entryBySlot.has(selectedSlot) && onChangeMealSlot && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-1.5 text-xs">
              <span className="text-[#5B6472] truncate">
                {movingInitialEntry
                  ? `Moving ${getMealSlotLabel(initialSlot)} meal here`
                  : `Adding new ${getMealSlotLabel(selectedSlot)} meal`}
              </span>
              <button
                type="button"
                onClick={handleToggleMoveInitialHere}
                className="font-semibold text-[#161E29] underline shrink-0"
              >
                {movingInitialEntry ? 'Add new instead' : `Move ${getMealSlotLabel(initialSlot)} here`}
              </button>
            </div>
          )}

          {/* Single-row Icon Actions */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {onMarkMilkOnly && (
                <button
                  type="button"
                  onClick={() => {
                    onMarkMilkOnly();
                    onClose();
                  }}
                  aria-label="No food today (Milk only)"
                  title="Milk-only day"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#161E29] flex items-center justify-center transition-colors"
                >
                  <Milk className="w-4 h-4" />
                </button>
              )}

              {targetEntry && (
                <>
                  <button
                    type="button"
                    onClick={() => setActivePanel((p) => (p === 'skip' ? null : 'skip'))}
                    aria-expanded={activePanel === 'skip'}
                    aria-label="Skip this day"
                    title="Skip this day"
                    className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors ${
                      activePanel === 'skip'
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#B45309]'
                    }`}
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePanel((p) => (p === 'move' ? null : 'move'))}
                    aria-expanded={activePanel === 'move'}
                    aria-label="Move to another day"
                    title="Move to another day"
                    className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors ${
                      activePanel === 'move'
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#161E29]'
                    }`}
                  >
                    <CalendarClock className="w-4 h-4" />
                  </button>
                </>
              )}

              {onAddIngredientsToList && (
                <button
                  type="button"
                  disabled={comboIds.length === 0}
                  onClick={() => {
                    const itemsToSend = comboIds
                      .map((id) => foodById.get(id))
                      .filter((f): f is FoodItem => !!f)
                      .map((f) => ({
                        name: f.nameEn,
                        category: mapFoodCategoryToShopping(f.category, f.id),
                        foodId: f.id,
                      }));
                    if (itemsToSend.length === 0) return;
                    const added = onAddIngredientsToList(itemsToSend);
                    setShoppingToast(
                      added > 0
                        ? `Added ${added} to Shopping List`
                        : 'Already on Shopping List'
                    );
                    window.setTimeout(() => setShoppingToast(null), 2200);
                  }}
                  aria-label="Add ingredients to shopping list"
                  title="Add ingredients to shopping list"
                  className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors disabled:opacity-40 ${
                    shoppingToast
                      ? 'bg-[#16A34A] text-white border-[#16A34A]'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#161E29]'
                  }`}
                >
                  {shoppingToast ? (
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  ) : (
                    <ShoppingBasket className="w-4 h-4" />
                  )}
                </button>
              )}
            </div>

            {targetEntry && (
              <button
                type="button"
                onClick={() => setActivePanel((p) => (p === 'delete' ? null : 'delete'))}
                aria-expanded={activePanel === 'delete'}
                aria-label="Remove from this day"
                title="Remove meal"
                className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors ${
                  activePanel === 'delete'
                    ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {shoppingToast && (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-1.5 text-xs font-semibold text-[#065F46]">
              {shoppingToast}
            </div>
          )}

          {/* Inline Drawer for Skip / Move / Delete */}
          {activePanel === 'skip' && targetEntry && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
              <div className="text-xs font-semibold text-[#161E29]">
                Skip {formatGermanDate(targetEntry.date)}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSkipDay(targetEntry.id, false);
                    onClose();
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-[#161E29] text-white text-xs font-semibold"
                >
                  Skip today only
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSkipDay(targetEntry.id, true);
                    onClose();
                  }}
                  className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-xs font-semibold text-[#161E29]"
                >
                  Skip &amp; shift +1 day
                </button>
              </div>
            </div>
          )}

          {activePanel === 'move' && targetEntry && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2.5">
              <div className="text-xs font-semibold text-[#161E29]">Move to another day</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onMoveToDate(targetEntry.id, addDays(targetEntry.date, 1));
                    onClose();
                  }}
                  className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#161E29] hover:bg-[#F1F5F9]"
                >
                  Tomorrow ({formatGermanDate(addDays(targetEntry.date, 1))})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onMoveToDate(targetEntry.id, addDays(targetEntry.date, 2));
                    onClose();
                  }}
                  className="min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#161E29] hover:bg-[#F1F5F9]"
                >
                  +2 Days ({formatGermanDate(addDays(targetEntry.date, 2))})
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={moveDate}
                  onChange={(e) => setMoveDate(e.target.value)}
                  className="flex-1 min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-base sm:text-xs text-[#161E29]"
                />
                <button
                  type="button"
                  onClick={() => {
                    onMoveToDate(targetEntry.id, moveDate);
                    onClose();
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#161E29] text-white text-xs font-semibold shrink-0"
                >
                  Move
                </button>
              </div>
            </div>
          )}

          {activePanel === 'delete' && targetEntry && (
            <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#B91C1C]">
                Remove {getMealSlotLabel(selectedSlot)}?
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(targetEntry.id);
                    onClose();
                  }}
                  className="min-h-[38px] px-3 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold"
                >
                  Remove
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="min-h-[38px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-medium text-[#5B6472]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Add or Combine Ingredients (direct in same window) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#161E29]">
                Ingredients ({comboIds.length})
              </span>
            </div>

            <div ref={searchRowRef} className="flex items-center gap-2 scroll-mt-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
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
                  placeholder="Search foods to add (e.g. Potato, Beef)..."
                  className="w-full min-h-[44px] pl-9 pr-9 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-base sm:text-sm"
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
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                aria-label="Filter foods by category"
                title="Filter foods"
                className={`min-h-[44px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors ${
                  showFilters || foodCat !== 'all'
                    ? 'bg-[#161E29] text-white border-[#161E29]'
                    : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                {foodCat !== 'all' && (
                  <span className="text-xs font-mono tabular-nums font-bold">1</span>
                )}
              </button>
            </div>

            {!showFilters && foodCat !== 'all' && (
              <div className="flex items-center justify-between gap-2 text-xs text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-1.5">
                <span className="truncate">
                  Category:{' '}
                  <strong className="text-[#161E29]">
                    {foodCat === 'Meat'
                      ? 'Meat & Fish'
                      : foodCat === 'Grains'
                      ? 'Grains & Cereals'
                      : foodCat === 'Other'
                      ? 'Dairy & Other'
                      : foodCat}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setFoodCat('all')}
                  className="text-xs font-semibold text-[#161E29] underline shrink-0"
                >
                  Reset
                </button>
              </div>
            )}

            {showFilters && (
              <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'Fruits', label: 'Fruits' },
                    { id: 'Vegetables', label: 'Vegetables' },
                    { id: 'Meat', label: 'Meat & Fish' },
                    { id: 'Grains', label: 'Grains & Cereals' },
                    { id: 'Other', label: 'Dairy & Other' },
                  ] as { id: EditFoodCategoryFilter; label: string }[]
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
            )}

            <div
              onTouchMove={dismissKeyboard}
              className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[42dvh] overflow-y-auto pr-0.5"
            >
              {filteredFoods.map((f) => {
                const selected = comboIds.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => toggleComboFood(f.id)}
                    className={`min-h-[132px] rounded-2xl border p-3 text-center flex flex-col items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'bg-white border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#161E29]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-1 text-[10px] min-h-[16px]">
                      <span
                        className={`font-medium truncate ${
                          selected ? 'text-white/75' : 'text-[#64748B]'
                        }`}
                      >
                        {f.fromMonth
                          ? f.fromMonth.replace('From ', '')
                          : f.category.split(' ')[0]}
                      </span>
                      {selected ? (
                        <Check className="w-3.5 h-3.5 text-white shrink-0" />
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
                          selected ? 'text-white/75' : 'text-[#5B6472]'
                        }`}
                      >
                        {f.nameDe}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-white shrink-0">
          <button
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className="w-full min-h-[48px] rounded-xl bg-[#161E29] hover:bg-[#243041] disabled:opacity-40 text-white text-sm font-semibold transition-colors"
          >
            {isAddingNewSlot ? `Add ${getMealSlotLabel(selectedSlot)}` : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
};
