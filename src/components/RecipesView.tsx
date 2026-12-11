import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Clock,
  Heart,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { getRecipePhotoUrl } from '../data/foodImages';
import { RECIPES, formatAgeMonthsLabel } from '../data/recipes';
import { dismissKeyboard } from '../hooks/useVisualViewport';
import { BabyProfile, FoodItem, RecipeItem, RecipeMealType } from '../types';
import { isRecipeGoalMatch, sortRecipesForProfile } from '../utils/profileLogic';
import { AddRecipeModal } from './AddRecipeModal';
import { FoodPhoto } from './FoodPhoto';
import { InlineInfoTrigger } from './InfoButton';

interface RecipesViewProps {
  profile?: BabyProfile;
  recipes?: RecipeItem[];
  allFoods?: FoodItem[];
  favoriteRecipeIds?: string[];
  onToggleFavorite?: (recipeId: string) => void;
  onSelectRecipe: (recipe: RecipeItem) => void;
  onAddCustomRecipe?: (
    recipe: RecipeItem
  ) => { ok: boolean; recipe: RecipeItem; duplicate?: boolean } | void;
}

type AgeFilter = 'all' | '7-8' | '9-10' | '11-12';
type TimeFilter = 'all' | 'quick_15' | 'under_30' | 'under_40' | 'slow_45';
type AllergenFilter =
  | 'all'
  | 'none'
  | 'no_milk'
  | 'no_gluten'
  | 'no_fish'
  | 'has_milk'
  | 'has_gluten'
  | 'has_fish';

const AGE_FILTERS: { value: AgeFilter; label: string; range?: [number, number] }[] = [
  { value: 'all', label: 'All ages' },
  { value: '7-8', label: '7–8m', range: [7, 8] },
  { value: '9-10', label: '9–10m', range: [9, 10] },
  { value: '11-12', label: '11–12m', range: [11, 12] },
];

const MEAL_TYPE_FILTERS: ('all' | RecipeMealType)[] = [
  'all',
  'Breakfast',
  'Lunch',
  'Dinner',
  'Side / Fruit',
];

const TIME_FILTERS: { value: TimeFilter; label: string }[] = [
  { value: 'all', label: 'Any time' },
  { value: 'quick_15', label: 'Quick (≤ 15m)' },
  { value: 'under_30', label: '≤ 30 min' },
  { value: 'under_40', label: '≤ 40 min' },
  { value: 'slow_45', label: 'Slow cook (45m+)' },
];

const ALLERGEN_FILTERS: { value: AllergenFilter; label: string }[] = [
  { value: 'all', label: 'All recipes' },
  { value: 'none', label: 'No EU allergens' },
  { value: 'no_milk', label: 'Milk-free' },
  { value: 'no_gluten', label: 'Gluten-free' },
  { value: 'no_fish', label: 'Fish-free' },
  { value: 'has_milk', label: 'Contains Milk' },
  { value: 'has_fish', label: 'Contains Fish' },
  { value: 'has_gluten', label: 'Contains Gluten' },
];

function getTotalMinutes(recipe: RecipeItem): number | null {
  if (typeof recipe.prepMinutes === 'number' && typeof recipe.cookMinutes === 'number') {
    return recipe.prepMinutes + recipe.cookMinutes;
  }
  const parseFirstNum = (s: string): number | null => {
    const m = s.match(/(\d+)/);
    if (!m) return null;
    const n = Number(m[1]);
    return s.toLowerCase().includes('hour') ? n * 60 : n;
  };
  const p = parseFirstNum(recipe.prepTimeApprox);
  const c = parseFirstNum(recipe.cookTimeApprox);
  if (p === null && c === null) return null;
  return (p || 0) + (c || 0);
}

function formatRecipeCardDuration(recipe: RecipeItem): string {
  const total = getTotalMinutes(recipe);
  if (total !== null) {
    if (total >= 60) {
      const hrs = Math.round(total / 60);
      return `~${hrs}h+`;
    }
    return `${total} min`;
  }
  const match = recipe.cookTimeApprox.match(
    /^\s*(\d+(?:\.\d+)?(?:\s*[–-]\s*\d+(?:\.\d+)?)?\s*(?:min|hours?|hrs?))/i
  );
  if (match) return match[1].replace(/\s+/g, ' ').trim();
  return recipe.cookTimeApprox.replace(' (practical estimate', '').replace(')', '').trim();
}

function getNormalizedAllergens(recipe: RecipeItem): string[] {
  if (recipe.allergens) return recipe.allergens;
  return recipe.allergenWarnings.filter(
    (w) =>
      !w.toLowerCase().includes('no common') &&
      !w.toLowerCase().includes('no intentionally')
  );
}

function matchesAllergenFilter(recipe: RecipeItem, filter: AllergenFilter): boolean {
  if (filter === 'all') return true;
  const list = getNormalizedAllergens(recipe).map((a) => a.toLowerCase());
  const hasMilk = list.some((a) => a.includes('milk') && !a.includes('no dairy'));
  const hasFish = list.some((a) => a.includes('fish'));
  const hasGluten = list.some(
    (a) => a.includes('gluten') || a.includes('wheat') || a.includes('oat') || a.includes('semolina')
  );

  switch (filter) {
    case 'none':
      return list.length === 0;
    case 'no_milk':
      return !hasMilk;
    case 'no_gluten':
      return !hasGluten;
    case 'no_fish':
      return !hasFish;
    case 'has_milk':
      return hasMilk;
    case 'has_fish':
      return hasFish;
    case 'has_gluten':
      return hasGluten;
  }
}

export const RecipesView: React.FC<RecipesViewProps> = ({
  profile,
  recipes = RECIPES,
  allFoods = [],
  favoriteRecipeIds = [],
  onToggleFavorite,
  onSelectRecipe,
  onAddCustomRecipe,
}) => {
  const [search, setSearch] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [ageFilter, setAgeFilter] = useState<AgeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [mealTypeFilter, setMealTypeFilter] = useState<'all' | RecipeMealType>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [allergenFilter, setAllergenFilter] = useState<AllergenFilter>('all');
  const [ingredientFilter, setIngredientFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'tiles' | 'list'>('tiles');
  const [showFilters, setShowFilters] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [showAddRecipe, setShowAddRecipe] = useState(false);

  const favoriteSet = useMemo(() => new Set(favoriteRecipeIds), [favoriteRecipeIds]);

  const categoryOptions = useMemo(() => {
    const labels = new Set<string>();
    for (const r of recipes) {
      labels.add(r.datasetCategoryLabel || r.category);
    }
    return ['all', ...Array.from(labels)];
  }, [recipes]);

  const ingredientOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of recipes) {
      if (r.structuredIngredients) {
        for (const ing of r.structuredIngredients) {
          const clean = ing.food.trim();
          const lower = clean.toLowerCase();
          if (!clean || lower === 'water' || lower.includes(' or ')) continue;
          if (!map.has(lower)) {
            map.set(lower, clean.charAt(0).toUpperCase() + clean.slice(1));
          }
        }
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [recipes]);

  const activeFilterCount =
    (ageFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (mealTypeFilter !== 'all' ? 1 : 0) +
    (timeFilter !== 'all' ? 1 : 0) +
    (allergenFilter !== 'all' ? 1 : 0) +
    (ingredientFilter !== 'all' ? 1 : 0);

  const resetAllFilters = () => {
    setSearch('');
    setOnlyFavorites(false);
    setAgeFilter('all');
    setCategoryFilter('all');
    setMealTypeFilter('all');
    setTimeFilter('all');
    setAllergenFilter('all');
    setIngredientFilter('all');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = sortRecipesForProfile(recipes, profile);

    return sorted.filter((r) => {
      if (onlyFavorites && !favoriteSet.has(r.id)) return false;

      if (ageFilter !== 'all') {
        const range = AGE_FILTERS.find((a) => a.value === ageFilter)?.range;
        if (range) {
          const [minA, maxA] = r.ageMonths || [5, 12];
          if (minA > range[1] || maxA < range[0]) return false;
        }
      }

      if (categoryFilter !== 'all') {
        const label = r.datasetCategoryLabel || r.category;
        if (label !== categoryFilter) return false;
      }

      if (mealTypeFilter !== 'all') {
        if (!r.mealTypes || !r.mealTypes.includes(mealTypeFilter)) return false;
      }

      if (timeFilter !== 'all') {
        const total = getTotalMinutes(r);
        if (total === null) return false;
        if (timeFilter === 'quick_15' && total > 15) return false;
        if (timeFilter === 'under_30' && total > 30) return false;
        if (timeFilter === 'under_40' && total > 40) return false;
        if (timeFilter === 'slow_45' && total < 45) return false;
      }

      if (!matchesAllergenFilter(r, allergenFilter)) return false;

      if (ingredientFilter !== 'all') {
        const target = ingredientFilter.toLowerCase();
        const inStructured = r.structuredIngredients?.some((ing) =>
          ing.food.toLowerCase().includes(target)
        );
        const inStrings = r.ingredients.some((line) => line.toLowerCase().includes(target));
        const inTitle = r.titleEn.toLowerCase().includes(target);
        if (!inStructured && !inStrings && !inTitle) return false;
      }

      if (!q) return true;
      return (
        r.titleEn.toLowerCase().includes(q) ||
        r.titleDe.toLowerCase().includes(q) ||
        (r.datasetCategoryLabel || '').toLowerCase().includes(q) ||
        (r.sourceTypeText || '').toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.toLowerCase().includes(q)) ||
        (r.structuredIngredients || []).some((i) => i.food.toLowerCase().includes(q)) ||
        (r.tags || []).some(
          (t) =>
            t.toLowerCase().includes(q) ||
            t.replace(/_/g, ' ').toLowerCase().includes(q)
        )
      );
    });
  }, [
    ageFilter,
    allergenFilter,
    categoryFilter,
    favoriteSet,
    ingredientFilter,
    mealTypeFilter,
    onlyFavorites,
    profile,
    recipes,
    search,
    timeFilter,
  ]);

  const activeSummaryParts = useMemo(() => {
    const parts: string[] = [];
    if (onlyFavorites) parts.push('Favourites');
    if (ageFilter !== 'all') parts.push(`${ageFilter}m`);
    if (categoryFilter !== 'all') parts.push(categoryFilter);
    if (mealTypeFilter !== 'all') parts.push(mealTypeFilter);
    if (timeFilter !== 'all') {
      parts.push(TIME_FILTERS.find((t) => t.value === timeFilter)?.label || timeFilter);
    }
    if (allergenFilter !== 'all') {
      parts.push(ALLERGEN_FILTERS.find((a) => a.value === allergenFilter)?.label || allergenFilter);
    }
    if (ingredientFilter !== 'all') {
      parts.push(
        ingredientOptions.find(([k]) => k === ingredientFilter)?.[1] || ingredientFilter
      );
    }
    return parts;
  }, [
    ageFilter,
    allergenFilter,
    categoryFilter,
    ingredientFilter,
    ingredientOptions,
    mealTypeFilter,
    onlyFavorites,
    timeFilter,
  ]);

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="text-xl font-bold text-[#161E29]">Recipes</h1>
            <span className="text-xs font-mono tabular-nums text-[#64748B]">
              ({filtered.length}/{recipes.length})
            </span>
            <InlineInfoTrigger
              open={showInfo}
              onToggle={() => setShowInfo((v) => !v)}
              ariaLabel="About baby recipes"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              aria-pressed={onlyFavorites}
              aria-label="Show saved favourite recipes"
              title="Saved favourites"
              className={`min-h-[44px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                onlyFavorites
                  ? 'bg-[#161E29] text-white border-[#161E29]'
                  : 'bg-[#F7F8FA] text-[#161E29] border-[#E2E8F0] hover:bg-[#F1F5F9]'
              }`}
            >
              <Heart
                className={`w-4 h-4 shrink-0 ${
                  onlyFavorites ? 'fill-white text-white' : 'text-[#161E29]'
                }`}
              />
              <span className="hidden sm:inline">Favourites</span>
              {favoriteRecipeIds.length > 0 && (
                <span className="font-mono tabular-nums">{favoriteRecipeIds.length}</span>
              )}
            </button>

            <div
              className="bg-[#F7F8FA] border border-[#E2E8F0] rounded-xl p-0.5 flex items-center shrink-0"
              role="group"
              aria-label="Recipes layout"
            >
              <button
                type="button"
                onClick={() => setViewMode('tiles')}
                aria-pressed={viewMode === 'tiles'}
                aria-label="Tile view"
                title="Tile view"
                className={`min-h-[40px] min-w-[40px] rounded-[10px] flex items-center justify-center transition-colors ${
                  viewMode === 'tiles'
                    ? 'bg-[#161E29] text-white'
                    : 'text-[#5B6472] hover:text-[#161E29]'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                aria-label="List view"
                title="List view"
                className={`min-h-[40px] min-w-[40px] rounded-[10px] flex items-center justify-center transition-colors ${
                  viewMode === 'list'
                    ? 'bg-[#161E29] text-white'
                    : 'text-[#5B6472] hover:text-[#161E29]'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            {onAddCustomRecipe && (
              <button
                type="button"
                onClick={() => setShowAddRecipe(true)}
                className="min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-[#161E29] text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#243041] transition-colors whitespace-nowrap shrink-0"
                aria-label="Add custom recipe"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            )}
          </div>
        </div>

        {showInfo && (
          <p className="text-xs text-[#5B6472] bg-[#F7F8FA] rounded-xl p-3 leading-relaxed">
            Starter purees and 7–12 month complementary recipes with ingredient quantities, preparation steps, texture advice, EU allergen disclosures, and storage rules. Official German templates are labeled separately from practical variations and custom parent recipes.
          </p>
        )}

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5B6472] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              enterKeyHint="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              placeholder="Search recipes, ingredients, or tags..."
              aria-label="Search recipes, ingredients, and tags"
              className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#161E29]"
            />
            {search.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#161E29]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-label="Filter recipes"
            title="Filter recipes"
            className={`min-h-[44px] px-3.5 rounded-xl border inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors ${
              showFilters || activeFilterCount > 0
                ? 'bg-[#161E29] text-white border-[#161E29]'
                : 'bg-[#F7F8FA] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="text-xs font-semibold hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="text-xs font-mono tabular-nums font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {!showFilters && activeSummaryParts.length > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs text-[#334155] bg-[#F7F8FA] rounded-xl px-3 py-2">
            <span className="truncate">
              Active: <strong className="text-[#161E29]">{activeSummaryParts.join(' · ')}</strong>
            </span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-semibold text-[#161E29] underline shrink-0"
            >
              Reset
            </button>
          </div>
        )}

        {showFilters && (
          <div className="pt-3 border-t border-[#E2E8F0] space-y-3.5">
            {/* Age suitability */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#5B6472]">Age suitability</div>
              <div className="flex flex-wrap gap-1.5">
                {AGE_FILTERS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAgeFilter(opt.value)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors ${
                      ageFilter === opt.value
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'bg-white text-[#5B6472] border-[#E2E8F0] hover:bg-[#F7F8FA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#5B6472]">Category</div>
              <div className="flex flex-wrap gap-1.5">
                {categoryOptions.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategoryFilter(c)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors ${
                      categoryFilter === c
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'bg-white text-[#5B6472] border-[#E2E8F0] hover:bg-[#F7F8FA]'
                    }`}
                  >
                    {c === 'all' ? 'All categories' : c}
                  </button>
                ))}
              </div>
            </div>

            {/* Meal Type */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#5B6472]">Meal type</div>
              <div className="flex flex-wrap gap-1.5">
                {MEAL_TYPE_FILTERS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMealTypeFilter(m)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors ${
                      mealTypeFilter === m
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'bg-white text-[#5B6472] border-[#E2E8F0] hover:bg-[#F7F8FA]'
                    }`}
                  >
                    {m === 'all' ? 'All meals' : m}
                  </button>
                ))}
              </div>
            </div>

            {/* Preparation time */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#5B6472]">
                Preparation &amp; cook time
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TIME_FILTERS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setTimeFilter(t.value)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors ${
                      timeFilter === t.value
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'bg-white text-[#5B6472] border-[#E2E8F0] hover:bg-[#F7F8FA]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Allergens & Ingredients selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="block text-xs font-semibold text-[#5B6472]">Allergens</span>
                <select
                  value={allergenFilter}
                  onChange={(e) => setAllergenFilter(e.target.value as AllergenFilter)}
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm text-[#161E29]"
                >
                  {ALLERGEN_FILTERS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="block text-xs font-semibold text-[#5B6472]">Ingredient</span>
                <select
                  value={ingredientFilter}
                  onChange={(e) => setIngredientFilter(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm text-[#161E29]"
                >
                  <option value="all">All ingredients</option>
                  {ingredientOptions.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {(activeFilterCount > 0 || onlyFavorites || search.trim() !== '') && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[40px] px-3 text-xs font-semibold text-[#161E29] underline"
                >
                  Reset all filters
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 text-center space-y-2.5">
          <p className="text-sm text-[#5B6472]">
            {onlyFavorites && favoriteRecipeIds.length === 0
              ? 'No favourite recipes saved yet — tap the heart icon on any recipe to save it.'
              : 'No recipes match these filters.'}
          </p>
          {(activeFilterCount > 0 || onlyFavorites || search.trim() !== '') && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-[44px] px-4 rounded-xl bg-[#161E29] text-white text-xs font-semibold"
            >
              Show all recipes
            </button>
          )}
        </div>
      ) : viewMode === 'tiles' ? (
        <div
          onTouchMove={dismissKeyboard}
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5"
        >
          {filtered.map((recipe) => {
            const isFav = favoriteSet.has(recipe.id);
            const goalMatch = isRecipeGoalMatch(recipe, profile);
            const durationShort = formatRecipeCardDuration(recipe);
            const categoryText = recipe.datasetCategoryLabel || recipe.category;
            const allergens = getNormalizedAllergens(recipe);
            const ageText = recipe.ageMonths ? `${recipe.ageMonths[0]}–${recipe.ageMonths[1]}m` : '';

            return (
              <article
                key={recipe.id}
                className="relative bg-white hover:bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] transition-colors flex flex-col"
              >
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(recipe.id)}
                    aria-pressed={isFav}
                    aria-label={
                      isFav
                        ? `Remove ${recipe.titleEn} from favourites`
                        : `Save ${recipe.titleEn} to favourites`
                    }
                    title={isFav ? 'Saved in favourites' : 'Save favourite'}
                    className="absolute top-1.5 right-1.5 z-10 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#161E29] hover:bg-[#F1F5F9] transition-colors"
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        isFav ? 'fill-[#B91C1C] text-[#B91C1C]' : ''
                      }`}
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    dismissKeyboard();
                    onSelectRecipe(recipe);
                  }}
                  className="w-full h-full p-3.5 text-center flex flex-col items-center justify-between gap-2.5 min-h-[176px]"
                >
                  <div className="w-full pr-7 flex items-center justify-start gap-1 text-[10px] min-h-[18px]">
                    <span className="font-medium text-[#64748B] truncate">{categoryText}</span>
                  </div>

                  <FoodPhoto
                    photoUrl={getRecipePhotoUrl(recipe, allFoods)}
                    alt={recipe.titleEn}
                    fallbackFoodId={recipe.foodIds[0]}
                    size="lg"
                  />

                  <div className="w-full min-w-0 space-y-0.5">
                    <div className="text-sm font-bold text-[#161E29] line-clamp-2 leading-snug">
                      {recipe.titleEn}
                    </div>
                    {recipe.titleDe && (
                      <div className="text-[11px] text-[#5B6472] truncate">{recipe.titleDe}</div>
                    )}
                  </div>

                  <div className="w-full text-[11px] font-mono tabular-nums text-[#64748B] flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 shrink-0" />
                      {durationShort}
                    </span>
                    {ageText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{ageText}</span>
                      </>
                    )}
                  </div>

                  <div className="w-full text-[10px] text-[#64748B] truncate min-h-[14px]">
                    {allergens.length > 0 ? (
                      <span className="font-semibold text-[#B45309]">
                        Allergen: {allergens[0].split(' (')[0]}
                      </span>
                    ) : recipe.isCustom ? (
                      <span className="font-semibold text-[#161E29]">Custom recipe</span>
                    ) : recipe.isOfficialTemplate ? (
                      <span className="font-semibold text-[#161E29]">Official template</span>
                    ) : goalMatch ? (
                      <span className="font-semibold text-[#16A34A]">Goal match</span>
                    ) : (
                      <span>{formatAgeMonthsLabel(recipe.ageMonths)}</span>
                    )}
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <div
          onTouchMove={dismissKeyboard}
          className="grid grid-cols-1 md:grid-cols-2 gap-2.5"
        >
          {filtered.map((recipe) => {
            const isFav = favoriteSet.has(recipe.id);
            const durationShort = formatRecipeCardDuration(recipe);
            const categoryText = recipe.datasetCategoryLabel || recipe.category;
            const allergens = getNormalizedAllergens(recipe);
            const ageText = recipe.ageMonths ? `${recipe.ageMonths[0]}–${recipe.ageMonths[1]}m` : '';

            return (
              <article
                key={recipe.id}
                className="w-full bg-white hover:bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] flex items-center transition-colors overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => {
                    dismissKeyboard();
                    onSelectRecipe(recipe);
                  }}
                  className="flex-1 min-w-0 p-3.5 text-left flex items-center gap-3"
                >
                  <FoodPhoto
                    photoUrl={getRecipePhotoUrl(recipe, allFoods)}
                    alt={recipe.titleEn}
                    fallbackFoodId={recipe.foodIds[0]}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] text-[#5B6472] flex flex-wrap items-center gap-x-1.5">
                      <span className="font-semibold text-[#161E29]">{categoryText}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3 h-3" />
                        {durationShort}
                      </span>
                      {ageText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{ageText}</span>
                        </>
                      )}
                      {allergens.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#B45309]">
                            {allergens.join(', ')}
                          </span>
                        </>
                      )}
                      {recipe.isOfficialTemplate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#161E29]">Official template</span>
                        </>
                      )}
                    </div>
                    <div className="text-base font-bold text-[#161E29] leading-snug truncate mt-0.5">
                      {recipe.titleEn}
                    </div>
                    {recipe.titleDe && (
                      <div className="text-xs text-[#5B6472] truncate">{recipe.titleDe}</div>
                    )}
                  </div>
                </button>

                <div className="flex items-center pr-2 shrink-0">
                  {onToggleFavorite && (
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(recipe.id)}
                      aria-pressed={isFav}
                      aria-label={
                        isFav
                          ? `Remove ${recipe.titleEn} from favourites`
                          : `Save ${recipe.titleEn} to favourites`
                      }
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#161E29] hover:bg-[#F1F5F9]"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isFav ? 'fill-[#B91C1C] text-[#B91C1C]' : ''
                        }`}
                      />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectRecipe(recipe)}
                    aria-label={`Open ${recipe.titleEn}`}
                    className="min-h-[44px] min-w-[36px] flex items-center justify-center text-[#5B6472]"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showAddRecipe && onAddCustomRecipe && (
        <AddRecipeModal
          allFoods={allFoods}
          existingRecipes={recipes}
          onClose={() => setShowAddRecipe(false)}
          onSaveRecipe={(newRecipe) => {
            const res = onAddCustomRecipe(newRecipe);
            if (!res || res.ok) {
              onSelectRecipe(res?.recipe ?? newRecipe);
            }
            return res;
          }}
        />
      )}
    </div>
  );
};
