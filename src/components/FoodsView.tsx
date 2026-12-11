import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { getFoodPhotoUrl } from '../data/foodImages';
import { GERMAN_SOURCES } from '../data/sources';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { useTodayIso } from '../hooks/useTodayIso';
import { dismissKeyboard } from '../hooks/useVisualViewport';
import {
  AllergenTracking,
  BabyProfile,
  CalendarEntry,
  FoodCategory,
  FoodItem,
  FoodTrackingRecord,
  PediatricianAdvice,
} from '../types';
import { formatGermanDate } from '../utils/dateUtils';
import { summarizeFoodRecord } from '../utils/labels';
import {
  getGoalBadgeText,
  getGoalShortCue,
  isFoodGoalMatch,
  sortFoodsForProfile,
} from '../utils/profileLogic';
import {
  analyzeIronAndNutrients,
  generateProgressionRecommendations,
} from '../utils/recommendationUtils';
import { FoodPhoto } from './FoodPhoto';
import { InlineInfoTrigger } from './InfoButton';

interface FoodsViewProps {
  profile?: BabyProfile;
  allFoods: FoodItem[];
  foodTracking: Record<string, FoodTrackingRecord>;
  calendarEntries?: CalendarEntry[];
  allergenTracking?: Record<string, AllergenTracking>;
  pediatricianAdvice?: PediatricianAdvice;
  onSelectFood: (food: FoodItem) => void;
  onAddCustomFood: (
    food: FoodItem
  ) => { ok: boolean; food: FoodItem; duplicate?: boolean } | void;
}

const CATEGORIES: ('All' | FoodCategory)[] = [
  'All',
  'Vegetables',
  'Fruits',
  'Meat',
  'Fish',
  'Legumes',
  'Cereals & Carbohydrates',
  'Dairy',
  'Other Foods & Allergens',
  'Oils, Herbs & Ingredients',
];

type FoodFilterMode =
  | 'all'
  | 'untried'
  | 'introduced'
  | 'tolerated'
  | 'iron'
  | 'caution'
  | 'goal';

const DEFAULT_PED_ADVICE: PediatricianAdvice = {
  clearedToIntroduce: 'pending',
  clinicianName: '',
  discussedDate: '',
  peanutAdviceNotes: '',
};

export const FoodsView: React.FC<FoodsViewProps> = ({
  profile,
  allFoods,
  foodTracking,
  calendarEntries = [],
  allergenTracking = {},
  pediatricianAdvice = DEFAULT_PED_ADVICE,
  onSelectFood,
  onAddCustomFood,
}) => {
  const todayIso = useTodayIso();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | FoodCategory>('All');
  const [filterMode, setFilterMode] = useState<FoodFilterMode>('all');
  const [viewMode, setViewMode] = useState<'tiles' | 'list'>('tiles');
  const [showFilters, setShowFilters] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showHeaderInfo, setShowHeaderInfo] = useState(false);
  const [showProgressionBar, setShowProgressionBar] = useState(false);

  useModalBehavior(showAddForm, () => setShowAddForm(false));

  const [newNameEn, setNewNameEn] = useState('');
  const [newNameDe, setNewNameDe] = useState('');
  const [newCat, setNewCat] = useState<FoodCategory>('Vegetables');
  const [newFromMonth, setNewFromMonth] = useState('From 5–7 months');
  const [newPrep, setNewPrep] = useState('');
  const [newCookTime, setNewCookTime] = useState('10–15 min (practical estimate)');
  const [customFoodError, setCustomFoodError] = useState<string | null>(null);
  const [duplicateFoodMatch, setDuplicateFoodMatch] = useState<FoodItem | null>(null);

  const ironSummary = useMemo(
    () => analyzeIronAndNutrients(allFoods, foodTracking, calendarEntries, todayIso),
    [allFoods, foodTracking, calendarEntries, todayIso]
  );

  const progression = useMemo(() => {
    if (!profile) return null;
    return generateProgressionRecommendations(
      allFoods,
      foodTracking,
      allergenTracking,
      pediatricianAdvice,
      profile,
      todayIso
    );
  }, [allFoods, foodTracking, allergenTracking, pediatricianAdvice, profile, todayIso]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = sortFoodsForProfile(allFoods, foodTracking, profile);
    return sorted.filter((f) => {
      if (category !== 'All' && f.category !== category) return false;
      const summary = summarizeFoodRecord(foodTracking[f.id]);
      if (filterMode === 'goal' && !isFoodGoalMatch(f, foodTracking[f.id], profile)) return false;
      if (filterMode === 'untried' && (summary.introduced || summary.timesTried > 0)) return false;
      if (
        filterMode === 'introduced' &&
        (!summary.introduced || summary.repeatedlyTolerated || summary.toleranceStatus === 'caution')
      ) {
        return false;
      }
      if (filterMode === 'tolerated' && !summary.repeatedlyTolerated) return false;
      if (filterMode === 'caution' && summary.toleranceStatus !== 'caution') return false;
      if (filterMode === 'iron' && !f.isGoodIronSource) return false;
      if (!q) return true;
      return (
        f.nameEn.toLowerCase().includes(q) ||
        f.nameDe.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        (f.fromMonth || '').toLowerCase().includes(q)
      );
    });
  }, [allFoods, category, filterMode, foodTracking, profile, search]);

  const handleCreateCustomFood = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newNameEn.trim();
    if (!cleanName) {
      setCustomFoodError('Please enter a food name.');
      return;
    }

    const norm = (val: string) => val.trim().replace(/\s+/g, ' ').toLowerCase();
    const cleanDe = newNameDe.trim();
    const candidateKeys = [norm(cleanName), ...(cleanDe ? [norm(cleanDe)] : [])];
    const existingDup = allFoods.find((f) => {
      const fKeys = [norm(f.nameEn), norm(f.nameDe || '')].filter(Boolean);
      return fKeys.some((k) => candidateKeys.includes(k));
    });
    if (existingDup) {
      setCustomFoodError(`"${existingDup.nameEn}" is already in your Foods library.`);
      setDuplicateFoodMatch(existingDup);
      return;
    }

    const custom: FoodItem = {
      id: `custom_${Date.now()}`,
      nameEn: cleanName,
      nameDe: newNameDe.trim() || cleanName,
      category: newCat,
      fromMonth: newFromMonth,
      fromMonthNote: 'Custom entry added by parent; confirm readiness cues and baby-safe soft texture.',
      nutritionalBenefits: 'Custom family food added by parent.',
      ironInfo: 'Check nutrition label or pair with iron-rich foods as needed.',
      isGoodIronSource: false,
      allergenStatus: 'Verify ingredients for common allergens.',
      isCommonAllergen: false,
      suitableTextures: ['puree', 'mashed', 'finger_food'],
      defaultTexture: 'puree',
      preparationSummary: newPrep.trim() || 'Cook thoroughly without added salt, sugar, or honey until very soft.',
      cookingMethods: [
        {
          method: 'Steaming',
          approximateTime: newCookTime.trim() || '10–15 min (practical estimate)',
          pieceSizeOrForm: 'Uniform baby-safe pieces',
          steps: newPrep.trim() || 'Cook until effortlessly squishable between thumb and forefinger.',
        },
      ],
      softnessCheck: 'Must squash completely between thumb and forefinger (or be fully cooked through for meat/fish).',
      serveAsPuree: 'Blend or mash smoothly with warm water or rapeseed oil.',
      serveShreddedOrMinced: 'Mash finely with a fork or mince soft cooked portions with broth/water.',
      serveAsFingerFood: 'Offer soft finger-width strips only once effortlessly squishable.',
      chokingHazards: 'Ensure zero hard, round, raw, or sticky pieces.',
      recommendationNote: 'Custom entry added by parent.',
      recommendationType: 'optional_idea',
      sources: [GERMAN_SOURCES.practicalPrep],
      isCustom: true,
    };
    const res = onAddCustomFood(custom);
    if (res && res.ok === false) {
      setCustomFoodError(`"${res.food.nameEn}" is already in your Foods library.`);
      setDuplicateFoodMatch(res.food);
      return;
    }
    setCustomFoodError(null);
    setDuplicateFoodMatch(null);
    setNewNameEn('');
    setNewNameDe('');
    setNewPrep('');
    setShowAddForm(false);
    onSelectFood(res?.food ?? custom);
  };

  return (
    <div className="space-y-4">
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <h1 className="text-xl font-bold text-[#161E29]">Foods</h1>
            <InlineInfoTrigger
              open={showHeaderInfo}
              onToggle={() => setShowHeaderInfo((v) => !v)}
              ariaLabel="About Foods library"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div
              className="bg-[#F7F8FA] border border-[#E2E8F0] rounded-xl p-0.5 flex items-center"
              role="group"
              aria-label="Foods layout"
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
            <button
              type="button"
              onClick={() => {
                setCustomFoodError(null);
                setDuplicateFoodMatch(null);
                setShowAddForm(true);
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#161E29] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#243041] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Custom</span>
            </button>
          </div>
        </div>

        {showHeaderInfo && (
          <p className="text-xs text-[#5B6472] bg-[#F7F8FA] rounded-xl p-3">
            Tap any food for iron & nutrient role, puree, shredded/minced, and BLW finger-food safety forms, choking checks, and {profile?.name || 'your baby'}’s repeated-tolerance log. Textures follow developmental readiness—not fixed 7-month locks. Goal order: {getGoalShortCue(profile)}.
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
              placeholder="Search (Carrot, Karotte, Hirse)..."
              className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] text-base sm:text-sm text-[#161E29] focus:outline-none focus:ring-2 focus:ring-[#161E29]"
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
          {(() => {
            const activeFilterCount =
              (category !== 'All' ? 1 : 0) + (filterMode !== 'all' ? 1 : 0);
            return (
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                aria-label="Filter foods"
                title="Filter foods"
                className={`min-h-[44px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors ${
                  showFilters || activeFilterCount > 0
                    ? 'bg-[#161E29] text-white border-[#161E29]'
                    : 'bg-[#F7F8FA] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                {activeFilterCount > 0 && (
                  <span className="text-xs font-mono tabular-nums font-bold">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            );
          })()}
        </div>

        {!showFilters && (category !== 'All' || filterMode !== 'all') && (
          <div className="flex items-center justify-between gap-2 text-xs text-[#334155] bg-[#F7F8FA] rounded-xl px-3 py-1.5">
            <span className="truncate">
              Filtered:{' '}
              <strong className="text-[#161E29]">
                {[
                  category !== 'All' ? category : null,
                  filterMode !== 'all'
                    ? (
                        {
                          untried: 'Untried',
                          introduced: '1–2× Offered',
                          tolerated: 'Tolerated 3×+',
                          iron: 'Iron',
                          caution: 'Caution',
                          goal: 'For Goal',
                        } as const
                      )[filterMode]
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setCategory('All');
                setFilterMode('all');
              }}
              className="text-xs font-semibold text-[#161E29] underline shrink-0"
            >
              Reset
            </button>
          </div>
        )}

        {showFilters && (
          <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#5B6472]">Category</span>
                {(category !== 'All' || filterMode !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('All');
                      setFilterMode('all');
                    }}
                    className="text-[11px] font-semibold text-[#161E29] underline"
                  >
                    Clear all
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[36px] px-2.5 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors ${
                      category === cat
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'bg-white text-[#5B6472] border-[#E2E8F0] hover:bg-[#F7F8FA]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[#5B6472]">Status &amp; Nutrition</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'untried', label: 'Untried' },
                    { id: 'introduced', label: '1–2× Offered' },
                    { id: 'tolerated', label: 'Tolerated 3×+' },
                    { id: 'iron', label: 'Iron' },
                    { id: 'caution', label: 'Caution' },
                    { id: 'goal', label: 'For Goal' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      filterMode === f.id
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'bg-[#F7F8FA] text-[#334155] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Collapsible Next-Food Progression & 7-Day Iron Focus Strip */}
      {progression && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowProgressionBar((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#F8FAFC] transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-[#161E29] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#161E29]">
                  Progression & 7-Day Iron Focus
                </div>
                <div className="text-[11px] text-[#5B6472] truncate font-mono tabular-nums">
                  7d: {ironSummary.hemeIronMealsLast7Days} heme · {ironSummary.plantIronMealsLast7Days} plant iron · {progression.repeatedlyToleratedFoods.length} tolerated 3×+
                  {progression.recommendations[0] ? ` · Next: ${progression.recommendations[0].title}` : ''}
                </div>
              </div>
            </div>
            {showProgressionBar ? (
              <ChevronUp className="w-4 h-4 text-[#5B6472] shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#5B6472] shrink-0" />
            )}
          </button>

          {showProgressionBar && (
            <div className="px-4 pb-4 pt-2 border-t border-[#E2E8F0] space-y-2.5 text-xs">
              <p className="text-[#334155] leading-relaxed">{ironSummary.ironGuidanceNote}</p>

              {progression.keyUntriedStaples.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-[#5B6472]">
                    Key untried staples & iron options (tap to view guide):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {progression.keyUntriedStaples.slice(0, 6).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectFood(item)}
                        className="min-h-[36px] px-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-xs font-semibold text-[#161E29]"
                      >
                        + {item.nameEn}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {progression.repeatedlyToleratedFoods.length > 0 && (
                <div className="text-[11px] text-[#5B6472]">
                  Repeatedly tolerated (3×+):{' '}
                  <strong className="text-[#161E29]">
                    {progression.repeatedlyToleratedFoods
                      .slice(0, 6)
                      .map((x) => `${x.food.nameEn} (${x.count}×)`)
                      .join(', ')}
                  </strong>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 text-center text-sm text-[#5B6472]">
          No foods found.
        </div>
      ) : viewMode === 'tiles' ? (
        <div
          onTouchMove={dismissKeyboard}
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5"
        >
          {filtered.map((food) => {
            const summary = summarizeFoodRecord(foodTracking[food.id]);
            const primaryCook = food.cookingMethods[0];
            const goalCue = getGoalBadgeText(food, foodTracking[food.id], profile);

            return (
              <button
                key={food.id}
                type="button"
                onClick={() => {
                  dismissKeyboard();
                  onSelectFood(food);
                }}
                className="bg-white hover:bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-3.5 text-center flex flex-col items-center justify-between gap-2.5 min-h-[156px] transition-colors relative"
              >
                <div className="w-full flex items-center justify-between gap-1 text-[10px] min-h-[16px]">
                  <span className="font-medium text-[#64748B] truncate">
                    {food.fromMonth
                      ? food.fromMonth.replace('From ', '')
                      : food.category.split(' ')[0]}
                  </span>
                  {summary.toleranceStatus === 'caution' ? (
                    <span className="text-[#B91C1C] font-semibold shrink-0">Caution</span>
                  ) : summary.introduced || summary.timesTried > 0 ? (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        summary.repeatedlyTolerated ? 'text-[#16A34A]' : 'text-[#161E29]'
                      }`}
                    />
                  ) : food.isCommonAllergen ? (
                    <span className="text-[#B45309] font-semibold shrink-0">Allergen</span>
                  ) : food.isGoodIronSource ? (
                    <span className="text-[#161E29] font-semibold shrink-0">Iron</span>
                  ) : null}
                </div>

                <FoodPhoto
                  photoUrl={getFoodPhotoUrl(food.id, food.category, food.nameEn)}
                  alt={food.nameEn}
                  fallbackFoodId={food.id}
                  fallbackCategory={food.category}
                  size="lg"
                />

                <div className="w-full min-w-0 space-y-0.5">
                  <div className="text-sm font-bold text-[#161E29] truncate leading-snug">
                    {food.nameEn}
                  </div>
                  <div className="text-[11px] text-[#5B6472] truncate">{food.nameDe}</div>
                </div>

                <div className="w-full text-[11px] font-mono tabular-nums text-[#64748B] truncate">
                  {goalCue ? (
                    <span className="font-sans text-[#16A34A] font-semibold">{goalCue}</span>
                  ) : primaryCook ? (
                    primaryCook.approximateTime.replace(' (practical estimate)', '')
                  ) : (
                    food.category
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div
          onTouchMove={dismissKeyboard}
          className="grid grid-cols-1 md:grid-cols-2 gap-2.5"
        >
          {filtered.map((food) => {
            const summary = summarizeFoodRecord(foodTracking[food.id]);
            const primaryCook = food.cookingMethods[0];
            const goalCue = getGoalBadgeText(food, foodTracking[food.id], profile);

            return (
              <button
                key={food.id}
                type="button"
                onClick={() => {
                  dismissKeyboard();
                  onSelectFood(food);
                }}
                className="w-full min-h-[72px] bg-white hover:bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-3.5 text-left flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FoodPhoto
                    photoUrl={getFoodPhotoUrl(food.id, food.category, food.nameEn)}
                    alt={food.nameEn}
                    fallbackFoodId={food.id}
                    fallbackCategory={food.category}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-[#5B6472]">
                      <span>{food.category}</span>
                      {food.fromMonth && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#334155]">{food.fromMonth}</span>
                        </>
                      )}
                      {goalCue && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#16A34A] font-semibold">{goalCue}</span>
                        </>
                      )}
                      {food.isGoodIronSource && goalCue !== 'Iron focus' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#161E29] font-semibold">Iron</span>
                        </>
                      )}
                      {food.isCommonAllergen && goalCue !== 'Allergen focus' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#B45309] font-semibold">Allergen</span>
                        </>
                      )}
                    </div>

                    <div className="text-base font-bold text-[#161E29] truncate">
                      {food.nameEn}{' '}
                      <span className="font-normal text-[#5B6472]">/ {food.nameDe}</span>
                    </div>

                    <div className="text-xs text-[#5B6472] flex flex-wrap items-center gap-x-2">
                      {summary.toleranceStatus === 'caution' ? (
                        <span className="text-[#B91C1C] font-semibold">
                          Caution ({summary.reactionCount}× reaction)
                        </span>
                      ) : summary.introduced || summary.timesTried > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[#161E29] font-semibold">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 ${
                              summary.repeatedlyTolerated ? 'text-[#16A34A]' : 'text-[#161E29]'
                            }`}
                          />
                          {summary.lastDate ? formatGermanDate(summary.lastDate) : 'Introduced'}
                        </span>
                      ) : null}
                      {primaryCook && (
                        <>
                          {(summary.toleranceStatus === 'caution' ||
                            summary.introduced ||
                            summary.timesTried > 0) && <span aria-hidden="true">·</span>}
                          <span className="font-mono tabular-nums">
                            {primaryCook.method}{' '}
                            {primaryCook.approximateTime.replace(' (practical estimate)', '')}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <ChevronRight className="w-5 h-5 text-[#5B6472] shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      {showAddForm && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add custom food"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddForm(false);
          }}
        >
          <form
            onSubmit={handleCreateCustomFood}
            className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white sm:rounded-3xl rounded-t-3xl p-5 border border-[#E2E8F0] shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#161E29]">Add Custom Food</h2>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                aria-label="Close custom food form"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F1F5F9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {customFoodError && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 text-xs font-medium text-[#991B1B] flex items-center justify-between gap-2">
                <span>{customFoodError}</span>
                {duplicateFoodMatch && (
                  <button
                    type="button"
                    onClick={() => {
                      const match = duplicateFoodMatch;
                      setCustomFoodError(null);
                      setDuplicateFoodMatch(null);
                      setShowAddForm(false);
                      onSelectFood(match);
                    }}
                    className="font-semibold underline shrink-0"
                  >
                    Open
                  </button>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#5B6472] mb-1">
                Food Name (English) *
              </label>
              <input
                required
                type="text"
                value={newNameEn}
                onChange={(e) => {
                  setNewNameEn(e.target.value);
                  if (customFoodError) {
                    setCustomFoodError(null);
                    setDuplicateFoodMatch(null);
                  }
                }}
                placeholder="e.g., Fennel"
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5B6472] mb-1">
                German Name (optional)
              </label>
              <input
                type="text"
                value={newNameDe}
                onChange={(e) => setNewNameDe(e.target.value)}
                placeholder="e.g., Fenchel"
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5B6472] mb-1">Category</label>
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as FoodCategory)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5B6472] mb-1">
                Readiness / Starting Guidance
              </label>
              <select
                value={newFromMonth}
                onChange={(e) => setNewFromMonth(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm"
              >
                <option value="From 5–7 months">From 5–7 months (with readiness)</option>
                <option value="From 6+ months">From 6+ months</option>
                <option value="From 8+ months">From 8+ months</option>
                <option value="From 12+ months">From 12+ months</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5B6472] mb-1">
                Preparation & Softness Notes
              </label>
              <textarea
                rows={2}
                value={newPrep}
                onChange={(e) => setNewPrep(e.target.value)}
                placeholder="e.g., Steam until squishable."
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 py-2 text-base sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5B6472] mb-1">
                Approx. Cooking Time
              </label>
              <input
                type="text"
                value={newCookTime}
                onChange={(e) => setNewCookTime(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-[#161E29] text-white text-sm font-semibold"
            >
              Save Custom Food
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
