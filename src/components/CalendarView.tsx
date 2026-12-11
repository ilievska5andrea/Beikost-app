import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  CornerDownLeft,
  Heart,
  Milk,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Smile,
  ThumbsDown,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { getMealHeroPhoto } from '../data/foodImages';
import { getRecipeById } from '../data/recipes';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useTodayIso } from '../hooks/useTodayIso';
import {
  AllergenTracking,
  BabyProfile,
  CalendarEntry,
  FoodItem,
  FoodTrackingRecord,
  MealReactionOutcome,
  PediatricianAdvice,
  RecipeItem,
  TextureOption,
} from '../types';
import { getAllergensOnDate } from '../utils/allergenUtils';
import {
  addDays,
  formatGermanDate,
  getWeekdayShort,
  getWeekDates,
} from '../utils/dateUtils';
import {
  getMealSlotLabel,
  normalizeMealSlot,
  summarizeFoodRecord,
  TEXTURE_LABELS,
} from '../utils/labels';
import {
  getAgeTransitionGuidance,
  getMilkPrepNote,
  normalizeFeedingApproach,
} from '../utils/profileLogic';
import {
  analyzeIronAndNutrients,
  generateProgressionRecommendations,
} from '../utils/recommendationUtils';
import { FoodIcon } from './FoodIcon';
import { InlineInfoTrigger } from './InfoButton';
import { PWAInstallButton } from './PWAInstallButton';
import { getRecommendationLabel } from './SourceLabel';

interface CalendarViewProps {
  profile: BabyProfile;
  calendarEntries: CalendarEntry[];
  allFoods: FoodItem[];
  customRecipes?: RecipeItem[];
  foodTracking: Record<string, FoodTrackingRecord>;
  allergenTracking: Record<string, AllergenTracking>;
  pediatricianAdvice?: PediatricianAdvice;
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onToggleCompleted: (entryId: string) => void;
  onUpdateOutcome: (entryId: string, outcome: MealReactionOutcome) => void;
  onUpdateTexture: (entryId: string, texture: TextureOption) => void;
  onUpdateNotes: (entryId: string, notes: string) => void;
  onUnskipEntry: (entryId: string) => void;
  onOpenFoodDetail: (food: FoodItem) => void;
  onOpenQuickEdit: (entry: CalendarEntry) => void;
  onOpenAddMeal: (date: string) => void;
  onOpenSafetyEmergency: () => void;
  onOpenRecipeDetail: (recipe: RecipeItem) => void;
  onOpenMonthlyEditor: () => void;
  onOpenProfile: () => void;
  onQuickScheduleFood?: (
    food: FoodItem,
    date: string,
    texture: TextureOption,
    mealSlot?: CalendarEntry['mealSlot']
  ) => void;
  onQuickScheduleRecipe?: (
    recipe: RecipeItem,
    date: string,
    texture: TextureOption,
    mealSlot?: CalendarEntry['mealSlot']
  ) => void;
  onQuickScheduleEntry?: (entry: Omit<CalendarEntry, 'id'>) => void;
  milkOnlyDates?: string[];
  onSetDayMilkOnly?: (date: string, isMilkOnly: boolean) => void;
  inAppMealReminder?: { date: string; title: string; body: string } | null;
  onDismissInAppReminder?: () => void;
}

const DEFAULT_PED_ADVICE: PediatricianAdvice = {
  clearedToIntroduce: 'pending',
  clinicianName: '',
  discussedDate: '',
  peanutAdviceNotes: '',
};

const PREFERENCE_REACTION_BUTTONS: {
  value: MealReactionOutcome;
  label: string;
  icon: typeof Heart;
}[] = [
  { value: 'loved', label: 'Loved it', icon: Heart },
  { value: 'accepted', label: "Didn't mind it", icon: Smile },
  { value: 'disliked', label: "Didn't like it", icon: ThumbsDown },
  { value: 'refused', label: 'Refused', icon: XCircle },
];

const SAFETY_REACTION_BUTTONS: {
  value: MealReactionOutcome;
  label: string;
  icon: typeof Heart;
}[] = [
  { value: 'gagged', label: 'Gagged', icon: AlertCircle },
  { value: 'possible_reaction', label: 'Reaction', icon: AlertTriangle },
];

function getMealTitleSizeClass(title: string): string {
  const len = title.trim().length;
  if (len <= 14) return 'text-2xl sm:text-[28px]';
  if (len <= 22) return 'text-xl sm:text-2xl';
  if (len <= 30) return 'text-[17px] sm:text-[22px]';
  if (len <= 40) return 'text-[15px] sm:text-lg';
  return 'text-sm sm:text-base';
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  profile,
  calendarEntries,
  allFoods,
  customRecipes,
  foodTracking,
  allergenTracking,
  pediatricianAdvice = DEFAULT_PED_ADVICE,
  selectedDate,
  onSelectDate,
  onToggleCompleted,
  onUpdateOutcome,
  onUpdateTexture,
  onUpdateNotes,
  onUnskipEntry,
  onOpenFoodDetail,
  onOpenQuickEdit,
  onOpenAddMeal,
  onOpenSafetyEmergency,
  onOpenRecipeDetail,
  onOpenMonthlyEditor,
  onOpenProfile,
  onQuickScheduleFood,
  onQuickScheduleRecipe,
  onQuickScheduleEntry,
  milkOnlyDates = [],
  onSetDayMilkOnly,
  inAppMealReminder,
  onDismissInAppReminder,
}) => {
  const todayIso = useTodayIso();
  const [activeMealIdx, setActiveMealIdx] = useState(0);
  const [imgLoadFailedUrl, setImgLoadFailedUrl] = useState<string | null>(null);
  const [openPrepInfoIds, setOpenPrepInfoIds] = useState<Record<string, boolean>>({});
  const [openGagInfoIds, setOpenGagInfoIds] = useState<Record<string, boolean>>({});
  const [showTipsSection, setShowTipsSection] = useState(false);
  const [quickScheduledFeedback, setQuickScheduledFeedback] = useState<string | null>(null);
  const { isInstalled } = usePWAInstall();
  const [dismissedInstallTip, setDismissedInstallTip] = useState(() => {
    try {
      return localStorage.getItem('beikostzeit_dismiss_install_tip') === '1';
    } catch {
      return false;
    }
  });

  const prevDateRef = useRef(selectedDate);
  const prevEntryIdsRef = useRef<string[]>([]);

  useEffect(() => {
    setActiveMealIdx(0);
  }, [selectedDate]);

  const togglePrepInfo = (id: string) =>
    setOpenPrepInfoIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const toggleGagInfo = (id: string) =>
    setOpenGagInfoIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const entriesByDate = useMemo(() => {
    const slotOrder: Record<CalendarEntry['mealSlot'], number> = {
      Breakfast: 0,
      Midday: 1,
      Dinner: 2,
      'Snack / Taste': 3,
    };
    const map: Record<string, CalendarEntry[]> = {};
    for (const entry of calendarEntries) {
      if (!map[entry.date]) map[entry.date] = [];
      map[entry.date].push(entry);
    }
    for (const dateKey of Object.keys(map)) {
      map[dateKey].sort(
        (a, b) =>
          slotOrder[normalizeMealSlot(a.mealSlot)] -
          slotOrder[normalizeMealSlot(b.mealSlot)]
      );
    }
    return map;
  }, [calendarEntries]);

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const dayEntries = entriesByDate[selectedDate] || [];
  const activeEntry = dayEntries[Math.min(activeMealIdx, Math.max(0, dayEntries.length - 1))];
  const activeEntryId = activeEntry?.id;
  const activeEntryNotes = activeEntry?.notes ?? '';

  useEffect(() => {
    const currentIds = dayEntries.map((e) => e.id);
    if (prevDateRef.current !== selectedDate) {
      prevDateRef.current = selectedDate;
      prevEntryIdsRef.current = currentIds;
      return;
    }
    if (currentIds.length > prevEntryIdsRef.current.length) {
      const addedIdx = currentIds.findIndex((id) => !prevEntryIdsRef.current.includes(id));
      if (addedIdx >= 0) {
        setActiveMealIdx(addedIdx);
      }
    }
    prevEntryIdsRef.current = currentIds;
  }, [selectedDate, dayEntries]);

  const [noteDraft, setNoteDraft] = useState(activeEntryNotes);
  const [noteSavedToast, setNoteSavedToast] = useState(false);
  const isComposingNoteRef = useRef(false);
  const isNoteFocusedRef = useRef(false);
  const isNoteDirtyRef = useRef(false);
  const latestNoteEntryIdRef = useRef(activeEntryId);
  const latestNoteDraftRef = useRef(noteDraft);
  const onUpdateNotesRef = useRef(onUpdateNotes);
  const noteSavedTimerRef = useRef<number | null>(null);

  latestNoteDraftRef.current = noteDraft;
  onUpdateNotesRef.current = onUpdateNotes;

  useEffect(() => {
    const prevId = latestNoteEntryIdRef.current;
    if (prevId && prevId !== activeEntryId && isNoteDirtyRef.current) {
      onUpdateNotesRef.current(prevId, latestNoteDraftRef.current);
    }
    latestNoteEntryIdRef.current = activeEntryId;
    isNoteDirtyRef.current = false;
    setNoteDraft(activeEntryNotes);
    setNoteSavedToast(false);
  }, [activeEntryId]);

  useEffect(() => {
    if (!isNoteFocusedRef.current && !isComposingNoteRef.current) {
      setNoteDraft(activeEntryNotes);
      isNoteDirtyRef.current = false;
    }
  }, [activeEntryNotes]);

  useEffect(() => {
    return () => {
      if (noteSavedTimerRef.current) {
        window.clearTimeout(noteSavedTimerRef.current);
      }
      if (latestNoteEntryIdRef.current && isNoteDirtyRef.current) {
        onUpdateNotesRef.current(
          latestNoteEntryIdRef.current,
          latestNoteDraftRef.current
        );
      }
    };
  }, []);

  const commitMealNote = (text: string, showSavedFeedback = false) => {
    if (!activeEntryId) return;
    isNoteDirtyRef.current = false;
    onUpdateNotes(activeEntryId, text);
    if (showSavedFeedback) {
      setNoteSavedToast(true);
      if (noteSavedTimerRef.current) window.clearTimeout(noteSavedTimerRef.current);
      noteSavedTimerRef.current = window.setTimeout(() => setNoteSavedToast(false), 2000);
    }
  };

  const foodById = useMemo(
    () => new Map(allFoods.map((f) => [f.id, f])),
    [allFoods]
  );

  const activeFoodIds = useMemo(() => {
    if (!activeEntry) return [];
    if (activeEntry.foodIds && activeEntry.foodIds.length > 0) return activeEntry.foodIds;
    return activeEntry.foodId ? [activeEntry.foodId] : [];
  }, [activeEntry]);

  const activeFoods = useMemo(
    () =>
      activeFoodIds
        .map((id) => foodById.get(id))
        .filter((f): f is FoodItem => !!f),
    [activeFoodIds, foodById]
  );

  const activeRecipe = useMemo(
    () => getRecipeById(activeEntry?.recipeId, customRecipes),
    [activeEntry, customRecipes]
  );

  const primaryFood = activeFoods[0];
  const primaryMethod = primaryFood?.cookingMethods[0];

  const heroPhotoUrl = useMemo(() => {
    if (!activeEntry) return null;
    return getMealHeroPhoto(activeEntry, allFoods, customRecipes);
  }, [activeEntry, allFoods, customRecipes]);

  const isSelectedDayMilkOnly = !activeEntry && milkOnlyDates.includes(selectedDate);

  const titleEn = activeEntry
    ? activeEntry.customTitle ||
      (activeRecipe ? activeRecipe.titleEn : primaryFood ? primaryFood.nameEn : 'Planned Meal')
    : isSelectedDayMilkOnly
    ? 'Milk-only day'
    : 'No meal planned';

  const dayAllergens = useMemo(
    () => getAllergensOnDate(selectedDate, calendarEntries, allFoods, customRecipes),
    [selectedDate, calendarEntries, allFoods, customRecipes]
  );

  const hasUnintroducedStacking = useMemo(() => {
    if (dayAllergens.length < 2) return false;
    return dayAllergens.some((a) => !allergenTracking[a.allergenId]?.introduced);
  }, [dayAllergens, allergenTracking]);

  const ageStage = useMemo(
    () => getAgeTransitionGuidance(profile.dateOfBirth, selectedDate, profile),
    [profile, selectedDate]
  );

  const ironSummary = useMemo(
    () => analyzeIronAndNutrients(allFoods, foodTracking, calendarEntries, todayIso, customRecipes),
    [allFoods, foodTracking, calendarEntries, todayIso, customRecipes]
  );

  const progressionSnapshot = useMemo(
    () =>
      generateProgressionRecommendations(
        allFoods,
        foodTracking,
        allergenTracking,
        pediatricianAdvice,
        profile,
        todayIso,
        { targetDate: selectedDate, calendarEntries, customRecipes }
      ),
    [allFoods, foodTracking, allergenTracking, pediatricianAdvice, profile, todayIso, selectedDate, calendarEntries, customRecipes]
  );

  const cookTimeMinutes = useMemo(() => {
    const raw = activeRecipe
      ? activeRecipe.cookTimeApprox
      : primaryMethod
      ? primaryMethod.approximateTime
      : '12–15 min';
    const match = raw.match(
      /^\s*(\d+(?:\.\d+)?(?:\s*[–-]\s*\d+(?:\.\d+)?)?\s*(?:min|hours?|hrs?))/i
    );
    if (match) return match[1].replace(/\s+/g, ' ').trim();
    return raw.replace(/\s*\([^)]*\)/g, '').trim();
  }, [activeRecipe, primaryMethod]);

  const handleShiftDay = (delta: number) => {
    onSelectDate(addDays(selectedDate, delta));
  };

  const getDaySummaryFlags = (iso: string) => {
    const list = entriesByDate[iso] || [];
    if (list.length === 0) return null;
    const allCompleted = list.length > 0 && list.every((e) => e.completed);
    const allSkipped = list.length > 0 && list.every((e) => e.skipped);
    const hasAllergen = list.some((e) => e.isAllergenIntro);
    const hasRecipe = list.some((e) => !!e.recipeId);
    const getIds = (e: CalendarEntry) =>
      e.foodIds && e.foodIds.length > 0 ? e.foodIds : e.foodId ? [e.foodId] : [];
    const hasNewFood = list.some((e) =>
      getIds(e).some((id) => !summarizeFoodRecord(foodTracking[id]).introduced)
    );
    const hasIntroducedFood = list.some((e) =>
      getIds(e).some((id) => summarizeFoodRecord(foodTracking[id]).introduced)
    );
    return {
      count: list.length,
      allCompleted,
      allSkipped,
      hasAllergen,
      hasRecipe,
      hasNewFood,
      hasIntroducedFood,
    };
  };

  const handleOpenActiveDetail = () => {
    if (activeRecipe) onOpenRecipeDetail(activeRecipe);
    else if (primaryFood) onOpenFoodDetail(primaryFood);
  };

  const handleCalendarCellClick = (iso: string) => {
    onSelectDate(iso);
  };

  const handleToggleReaction = (value: MealReactionOutcome) => {
    if (!activeEntry) return;
    if (activeEntry.outcome === value) {
      onUpdateOutcome(activeEntry.id, 'not_offered');
    } else {
      onUpdateOutcome(activeEntry.id, value);
    }
  };

  const isPrepOpen = activeEntry ? !!openPrepInfoIds[activeEntry.id] : false;
  const isGagOpen = activeEntry ? !!openGagInfoIds[activeEntry.id] : false;
  const showPhoto = !!heroPhotoUrl && imgLoadFailedUrl !== heroPhotoUrl;

  return (
    <div className="lg:max-w-6xl lg:mx-auto lg:px-6 lg:py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 lg:gap-8 lg:items-start">
        {/* LEFT / PRIMARY COLUMN: Edge-to-edge HD Food Photo + Today Controls */}
        <div className="lg:col-span-7">
          {/* Top HD Real-Life Food Image (Edge-to-Edge on Mobile, Rounded Editorial Frame on Desktop) */}
          <div className="relative w-full h-[33vh] min-h-[220px] max-h-[300px] lg:h-[340px] lg:max-h-none lg:rounded-3xl overflow-hidden bg-[#EAECEF]">
            {showPhoto ? (
              <img
                src={heroPhotoUrl}
                alt={titleEn}
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgLoadFailedUrl(heroPhotoUrl)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#EEF1F5] to-[#E2E7EE]">
                {isSelectedDayMilkOnly ? (
                  <Milk className="w-10 h-10 text-[#161E29]" />
                ) : (
                  <FoodIcon
                    foodId={activeFoodIds[0] || activeRecipe?.foodIds[0]}
                    category={primaryFood?.category}
                    size="lg"
                  />
                )}
                <span className="text-xs font-medium text-[#5B6472]">{titleEn}</span>
              </div>
            )}

            {/* Subtle top gradient scrim only behind corner icon buttons for guaranteed contrast */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/20 to-transparent" />

            {/* Top-left: Discreet Baby Profile icon button (mobile primarily; desktop has top bar) */}
            <button
              type="button"
              onClick={onOpenProfile}
              className="lg:hidden absolute top-3 left-3 w-11 h-11 rounded-full bg-white/88 backdrop-blur-md text-[#161E29] shadow-xs flex items-center justify-center hover:bg-white transition-colors"
              aria-label={`Open ${profile.name}'s profile and backup`}
              title={`${profile.name}'s profile`}
            >
              <User className="w-5 h-5" />
            </button>

            {/* Top-right: Open Full Food & Safety Guide */}
            {activeEntry && (primaryFood || activeRecipe) && (
              <button
                type="button"
                onClick={handleOpenActiveDetail}
                className="absolute top-3 right-3 w-11 h-11 rounded-full bg-white/88 backdrop-blur-md text-[#161E29] shadow-xs flex items-center justify-center hover:bg-white transition-colors"
                aria-label={`View full guide for ${titleEn}`}
                title="Full food & safety guide"
              >
                <BookOpen className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Content directly beneath the HD Food Image */}
          <div className="px-4 sm:px-6 lg:px-1 pt-4 pb-3 space-y-4">
            {inAppMealReminder && (
              <div className="rounded-2xl bg-[#161E29] text-white px-4 py-3 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Bell className="w-4 h-4 shrink-0 mt-0.5 text-white/90" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold">{inAppMealReminder.title}</div>
                    <div className="text-xs text-white/85 mt-0.5">{inAppMealReminder.body}</div>
                  </div>
                </div>
                {onDismissInAppReminder && (
                  <button
                    type="button"
                    onClick={onDismissInAppReminder}
                    className="min-h-[36px] min-w-[36px] -mr-1.5 -mt-1 flex items-center justify-center rounded-xl text-white/80 hover:text-white"
                    aria-label="Dismiss daily reminder"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {hasUnintroducedStacking && (
              <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2 text-xs text-[#78350F] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                <span>
                  {dayAllergens.length} common allergens scheduled on{' '}
                  {formatGermanDate(selectedDate)} (
                  {dayAllergens.map((a) => a.labelEn).join(' & ')}). Spacing new allergens on
                  separate days makes any reaction easier to trace.
                </span>
              </div>
            )}

            {/* Multi-meal switcher (e.g. Breakfast / Midday / Dinner / Snack / Taste) */}
            {dayEntries.length > 1 && (() => {
              const slotCounts: Record<string, number> = {};
              for (const e of dayEntries) {
                const s = getMealSlotLabel(e.mealSlot);
                slotCounts[s] = (slotCounts[s] || 0) + 1;
              }
              const slotSeen: Record<string, number> = {};
              return (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {dayEntries.map((entry, idx) => {
                    const slotLabel = getMealSlotLabel(entry.mealSlot);
                    slotSeen[slotLabel] = (slotSeen[slotLabel] || 0) + 1;
                    const buttonLabel =
                      slotCounts[slotLabel] > 1
                        ? `${slotLabel} ${slotSeen[slotLabel]}`
                        : slotLabel;
                    const isCurrent = idx === Math.min(activeMealIdx, dayEntries.length - 1);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => setActiveMealIdx(idx)}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          isCurrent
                            ? 'bg-[#161E29] text-white'
                            : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#161E29]'
                        }`}
                      >
                        {buttonLabel}
                        {entry.completed ? ' ✓' : ''}
                      </button>
                    );
                  })}
                </div>
              );
            })()}

            {!activeEntry ? (
              milkOnlyDates.includes(selectedDate) ? (
                <div className="text-center py-4 space-y-3">
                  <div className="text-xs font-medium text-[#5B6472]">
                    {selectedDate === todayIso
                      ? "On today's menu"
                      : `On the menu · ${formatGermanDate(selectedDate)}`}
                  </div>
                  <div className="min-h-[44px] flex items-center justify-center gap-2 text-[#161E29]">
                    <Milk className="w-5 h-5 shrink-0" />
                    <h1
                      className={`${getMealTitleSizeClass(
                        'Milk-only day (No solids)'
                      )} font-bold tracking-tight leading-tight`}
                    >
                      Milk-only day (No solids)
                    </h1>
                  </div>
                  <p className="text-xs text-[#5B6472] max-w-sm mx-auto leading-relaxed">
                    Recorded as breast milk or formula only for this day. Totally fine during teething, tiredness, or gentle pacing.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenAddMeal(selectedDate)}
                      className="min-h-[46px] px-4 rounded-xl bg-[#161E29] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#243041] transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Food Instead</span>
                    </button>
                    {onSetDayMilkOnly && (
                      <button
                        type="button"
                        onClick={() => onSetDayMilkOnly(selectedDate, false)}
                        className="min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-[#161E29] text-xs font-semibold hover:bg-[#F8FAFC] transition-colors"
                      >
                        Clear Milk-Only
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center py-4 space-y-3">
                  <div className="text-xs font-medium text-[#5B6472]">
                    {selectedDate === todayIso ? "On today's menu" : 'On the menu'}
                  </div>
                  <div className="min-h-[44px] flex items-center justify-center">
                    <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#161E29] leading-tight">
                      No meal planned
                    </h1>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenAddMeal(selectedDate)}
                      className="min-h-[46px] px-5 rounded-xl bg-[#161E29] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#243041] transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Choose Food</span>
                    </button>
                  </div>
                </div>
              )
            ) : activeEntry.skipped ? (
              <div className="text-center py-2 space-y-3">
                <div className="text-xs font-medium text-[#5B6472]">
                  {selectedDate === todayIso
                    ? "On today's menu"
                    : `On the menu · ${formatGermanDate(selectedDate)}`}
                </div>
                <div className="min-h-[44px] flex items-center justify-center gap-1.5">
                  <h1
                    className={`${getMealTitleSizeClass(
                      titleEn
                    )} font-bold text-[#64748B] line-through leading-tight`}
                  >
                    {titleEn}
                  </h1>
                  <button
                    type="button"
                    onClick={() => onOpenQuickEdit(activeEntry)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#E2E8F0]/60 transition-colors"
                    aria-label="Edit skipped meal"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUnskipEntry(activeEntry.id)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#161E29] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore Meal</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* 1. "On today's menu" + Consistently Sized Food Heading + Small Edit Icon */}
                <div className="text-center space-y-1">
                  <div className="text-xs font-medium text-[#5B6472]">
                    {selectedDate === todayIso
                      ? "On today's menu"
                      : `On the menu · ${formatGermanDate(selectedDate)}`}
                  </div>

                  <div className="min-h-[44px] flex items-center justify-center gap-1 max-w-full">
                    <h1
                      className={`${getMealTitleSizeClass(
                        titleEn
                      )} font-bold tracking-tight text-[#161E29] leading-tight`}
                    >
                      {titleEn}
                    </h1>
                    <button
                      type="button"
                      onClick={() => onOpenQuickEdit(activeEntry)}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#475569] hover:text-[#161E29] hover:bg-[#E2E8F0]/50 transition-colors shrink-0"
                      aria-label="Change food or add ingredient"
                      title="Change food or add ingredient"
                    >
                      <Pencil className="w-[18px] h-[18px]" />
                    </button>
                  </div>
                </div>

                {/* 2. Big Circular Tick Icon (NO "Mark Prepared" text — green when clicked) */}
                <div className="flex justify-center pt-0.5">
                  <button
                    type="button"
                    onClick={() => onToggleCompleted(activeEntry.id)}
                    aria-pressed={activeEntry.completed}
                    aria-label={
                      activeEntry.completed
                        ? 'Prepared today (tap to undo)'
                        : 'Mark meal as prepared'
                    }
                    className={`w-16 h-16 rounded-full flex items-center justify-center border-2 transition-all active:scale-95 ${
                      activeEntry.completed
                        ? 'bg-[#16A34A] border-[#16A34A] text-white shadow-lg shadow-[#16A34A]/25'
                        : 'bg-white border-[#CBD5E1] text-[#64748B] hover:border-[#161E29] hover:text-[#161E29]'
                    }`}
                  >
                    <Check className="w-8 h-8 stroke-[2.75]" />
                  </button>
                </div>

                {/* 3. Separate Cooking Time Row (minutes only) + Texture Panel (Puree | Mashed | Piece) + Small (i) Icon */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-center text-xs">
                    <span className="font-bold text-[#161E29] font-mono tabular-nums">
                      {cookTimeMinutes}
                    </span>
                  </div>

                  <div className="flex items-center justify-center gap-2">
                    <div className="flex-1 max-w-[280px] bg-white border border-[#CBD5E1] rounded-xl p-0.5 grid grid-cols-3">
                      {(['puree', 'mashed', 'finger_food'] as TextureOption[]).map((tex) => {
                        const isSelected = activeEntry.texture === tex;
                        return (
                          <button
                            key={tex}
                            type="button"
                            onClick={() => onUpdateTexture(activeEntry.id, tex)}
                            className={`min-h-[40px] px-1.5 rounded-[10px] text-xs font-semibold transition-colors whitespace-nowrap ${
                              isSelected
                                ? 'bg-[#161E29] text-white'
                                : 'text-[#334155] hover:text-[#161E29]'
                            }`}
                          >
                            {TEXTURE_LABELS[tex].short}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => togglePrepInfo(activeEntry.id)}
                      aria-expanded={isPrepOpen}
                      aria-label="How to make it & softness check"
                      title="How to make it"
                      className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition-colors shrink-0 ${
                        isPrepOpen
                          ? 'bg-[#161E29] text-white'
                          : 'text-[#475569] hover:bg-[#E2E8F0]/60 hover:text-[#161E29]'
                      }`}
                    >
                      <ChefHat className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Expandable "How to make it" drawer triggered by the (i) next to the prep panel */}
                  {isPrepOpen && (
                    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 space-y-2.5 text-xs text-[#334155]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#161E29]">How to prepare</span>
                        <button
                          type="button"
                          onClick={handleOpenActiveDetail}
                          className="text-xs font-semibold text-[#161E29] underline underline-offset-2"
                        >
                          Full guide & choking safety →
                        </button>
                      </div>

                      {activeRecipe ? (
                        <div className="space-y-1.5">
                          <p className="leading-relaxed">{activeRecipe.steps.join(' ')}</p>
                          <p className="text-[#475569]">
                            <strong>Texture:</strong> {activeRecipe.textureInstructions}
                          </p>
                          <p className="text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2">
                            <strong>Proportions vs. baby appetite:</strong>{' '}
                            {activeRecipe.yieldClarification ||
                              'Ingredient weights show preparation proportions for a typical batch; always follow your baby’s hunger and fullness cues rather than a target spoonful count.'}
                          </p>
                          <p className="text-[#161E29] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2">
                            <strong>Milk & liquids:</strong>{' '}
                            {getMilkPrepNote(
                              profile,
                              activeRecipe.category === 'Porridge' ? 'porridge' : 'puree'
                            )}
                          </p>
                        </div>
                      ) : (
                        activeFoods.map((f) => {
                          const selectedTex = activeEntry.texture;
                          const isFinger = selectedTex === 'finger_food';
                          const isMashed = selectedTex === 'mashed';
                          const isPorridgeFood =
                            f.id === 'milk_porridge' || f.id === 'oats' || f.id === 'millet';
                          return (
                            <div key={f.id} className="space-y-1.5 pt-1 first:pt-0">
                              {activeFoods.length > 1 && (
                                <div className="font-semibold text-[#161E29]">{f.nameEn}</div>
                              )}
                              <p className="leading-relaxed">
                                {isFinger
                                  ? f.serveAsFingerFood
                                  : isMashed && f.serveShreddedOrMinced
                                  ? f.serveShreddedOrMinced
                                  : f.serveAsPuree}
                              </p>
                              <p className="text-[#161E29] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2">
                                <strong>Softness check:</strong> {f.softnessCheck}
                              </p>
                              {isFinger && (
                                <p className="text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2">
                                  <strong>Form & choking check:</strong> {f.chokingHazards}
                                </p>
                              )}
                              {!isFinger && (
                                <p className="text-[#475569]">
                                  <strong>Liquid ({profile.mainMilkSource}):</strong>{' '}
                                  {getMilkPrepNote(profile, isPorridgeFood ? 'porridge' : 'puree')}
                                </p>
                              )}
                            </div>
                          );
                        })
                      )}

                      {activeEntry.planRationale && (
                        <p className="text-[#5B6472] pt-1 border-t border-[#E2E8F0]">
                          {getRecommendationLabel(activeEntry.recommendationType)}:{' '}
                          {activeEntry.planRationale}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Baby Reaction Controls (4 side-by-side icons + stacked Gag & Reaction) */}
                <div className="space-y-2">
                  <div className="bg-white border border-[#E2E8F0] rounded-2xl grid grid-cols-4 divide-x divide-[#E2E8F0] overflow-hidden">
                    {PREFERENCE_REACTION_BUTTONS.map((btn) => {
                      const Icon = btn.icon;
                      const isActive = activeEntry.outcome === btn.value;
                      let activeStyles = 'bg-[#161E29] text-white';
                      if (isActive && btn.value === 'disliked') {
                        activeStyles = 'bg-[#475569] text-white';
                      } else if (isActive && btn.value === 'refused') {
                        activeStyles = 'bg-[#334155] text-white';
                      }

                      return (
                        <button
                          key={btn.value}
                          type="button"
                          onClick={() => handleToggleReaction(btn.value)}
                          aria-pressed={isActive}
                          aria-label={btn.label}
                          title={btn.label}
                          className={`min-h-[44px] flex items-center justify-center transition-colors ${
                            isActive
                              ? activeStyles
                              : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#161E29]'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </button>
                      );
                    })}
                  </div>

                  <div className="bg-white border border-[#E2E8F0] rounded-2xl grid grid-cols-2 divide-x divide-[#E2E8F0] overflow-hidden">
                    {SAFETY_REACTION_BUTTONS.map((btn) => {
                      const Icon = btn.icon;
                      const isActive = activeEntry.outcome === btn.value;
                      let activeStyles = 'bg-[#161E29] text-white';
                      if (isActive && btn.value === 'gagged') {
                        activeStyles = 'bg-[#FEF3C7] text-[#92400E]';
                      } else if (isActive && btn.value === 'possible_reaction') {
                        activeStyles = 'bg-[#B91C1C] text-white';
                      }

                      return (
                        <button
                          key={btn.value}
                          type="button"
                          onClick={() => handleToggleReaction(btn.value)}
                          aria-pressed={isActive}
                          className={`min-h-[40px] px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                            isActive
                              ? activeStyles
                              : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#161E29]'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{btn.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {activeEntry.outcome === 'gagged' && (
                    <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-[#78350F]">
                      <span className="font-semibold">Normal reflex (not an allergy)</span>
                      <InlineInfoTrigger
                        open={isGagOpen}
                        onToggle={() => toggleGagInfo(activeEntry.id)}
                        ariaLabel="More info about gagging"
                      />
                    </div>
                  )}
                  {activeEntry.outcome === 'gagged' && isGagOpen && (
                    <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 text-xs text-[#78350F]">
                      Gagging is a normal protective reflex as babies learn to manage textures—it is NOT an allergic reaction by itself. Stay calm and let {profile.name} clear food forward.
                    </div>
                  )}

                  {activeEntry.outcome === 'possible_reaction' && (
                    <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 text-xs text-[#991B1B] flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        Pause food & contact pediatrician. Call 112 if severe.
                      </span>
                      <button
                        type="button"
                        onClick={onOpenSafetyEmergency}
                        className="min-h-[44px] px-3 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        <span>112 Guide</span>
                      </button>
                    </div>
                  )}

                </div>
              </>
            )}
          </div>
        </div>

        {/* RIGHT / LOWER SECTION: Compact Weekly Calendar flanked by < and > arrows + Calendar Window icon */}
        <div className="px-4 sm:px-6 lg:px-0 lg:col-span-5">
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-2.5 sm:p-4">
            <div className="flex items-center gap-1.5">
              {/* Weekly strip flanked by left arrow before and right arrow after */}
              <div className="flex-1 min-w-0 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleShiftDay(-1)}
                  className="w-7 sm:w-8 min-h-[44px] rounded-xl text-[#475569] hover:text-[#161E29] hover:bg-[#F1F5F9] flex items-center justify-center shrink-0 transition-colors"
                  aria-label="Previous day"
                  title="Previous day"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="grid grid-cols-7 gap-0.5 sm:gap-1 flex-1 min-w-0">
                  {weekDates.map((iso) => {
                    const wd = getWeekdayShort(iso);
                    const dayNum = iso.split('-')[2];
                    const isSelected = iso === selectedDate;
                    const isToday = iso === todayIso;
                    const flags = getDaySummaryFlags(iso);
                    const isMilkOnly = milkOnlyDates.includes(iso);

                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => handleCalendarCellClick(iso)}
                        className={`min-h-[64px] py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-between border transition-colors ${
                          isSelected
                            ? 'bg-[#161E29] text-white border-[#161E29]'
                            : isToday
                            ? 'bg-[#F1F5F9] text-[#161E29] border-[#94A3B8]'
                            : 'bg-transparent text-[#161E29] border-transparent hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span
                          className={`text-[10px] sm:text-[11px] font-medium ${
                            isSelected ? 'text-white/80' : 'text-[#64748B]'
                          }`}
                        >
                          {wd.en}
                        </span>
                        <span className="text-xs font-bold font-mono tabular-nums">
                          {dayNum}
                        </span>

                        <span className="h-2.5 flex items-center justify-center gap-0.5">
                          {flags?.allCompleted ? (
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isSelected ? 'bg-[#4ADE80]' : 'bg-[#16A34A]'
                              }`}
                            />
                          ) : flags?.allSkipped ? (
                            <span
                              className={`w-1.5 h-0.5 rounded-full ${
                                isSelected ? 'bg-white/60' : 'bg-[#94A3B8]'
                              }`}
                            />
                          ) : flags ? (
                            <>
                              {flags.hasAllergen && (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isSelected ? 'bg-[#FBBF24]' : 'bg-[#B45309]'
                                  }`}
                                />
                              )}
                              {flags.hasNewFood && !flags.hasAllergen && (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isSelected ? 'bg-white' : 'bg-[#161E29]'
                                  }`}
                                />
                              )}
                              {!flags.hasNewFood && flags.hasIntroducedFood && !flags.hasAllergen && (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isSelected ? 'bg-white/60' : 'bg-[#94A3B8]'
                                  }`}
                                />
                              )}
                            </>
                          ) : isMilkOnly ? (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                isSelected ? 'bg-sky-300' : 'bg-sky-500'
                              }`}
                              title="Milk only"
                            />
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => handleShiftDay(1)}
                  className="w-7 sm:w-8 min-h-[44px] rounded-xl text-[#475569] hover:text-[#161E29] hover:bg-[#F1F5F9] flex items-center justify-center shrink-0 transition-colors"
                  aria-label="Next day"
                  title="Next day"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Calendar icon button opens the Monthly Plan window directly */}
              <div className="flex items-center pl-1 border-l border-[#E2E8F0] shrink-0">
                <button
                  type="button"
                  onClick={onOpenMonthlyEditor}
                  className="min-h-[44px] min-w-[44px] rounded-xl text-[#475569] hover:text-[#161E29] hover:bg-[#F1F5F9] flex items-center justify-center transition-colors"
                  aria-label="Open monthly calendar & plan"
                  title="Open monthly calendar & plan"
                >
                  <CalendarDays className="w-5 h-5" />
                </button>
              </div>
            </div>
          </section>

          {/* Quick note form below the calendar */}
          {activeEntry && !activeEntry.skipped && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                isComposingNoteRef.current = false;
                commitMealNote(noteDraft, true);
                if (document.activeElement instanceof HTMLElement) {
                  document.activeElement.blur();
                }
              }}
              className="mt-3 flex items-center gap-2"
            >
              <input
                id={`notes-${activeEntry.id}`}
                type="text"
                value={noteDraft}
                onFocus={() => {
                  isNoteFocusedRef.current = true;
                }}
                onCompositionStart={() => {
                  isComposingNoteRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  isComposingNoteRef.current = false;
                  const val = e.currentTarget.value;
                  setNoteDraft(val);
                  commitMealNote(val, false);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setNoteDraft(val);
                  isNoteDirtyRef.current = true;
                  setNoteSavedToast(false);
                  if (!isComposingNoteRef.current) {
                    commitMealNote(val, false);
                  }
                }}
                onBlur={() => {
                  isNoteFocusedRef.current = false;
                  isComposingNoteRef.current = false;
                  if (noteDraft !== activeEntryNotes || isNoteDirtyRef.current) {
                    commitMealNote(noteDraft, true);
                  }
                }}
                placeholder="Quick note (e.g. half bowl, loved softness)..."
                aria-label="Meal notes"
                className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base sm:text-sm text-[#161E29] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#161E29]"
              />
              <button
                type="submit"
                aria-label="Save note"
                title="Save note"
                className={`min-h-[44px] min-w-[44px] px-3 rounded-xl inline-flex items-center justify-center shrink-0 transition-colors ${
                  noteSavedToast
                    ? 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]'
                    : noteDraft !== activeEntryNotes
                    ? 'bg-[#161E29] text-white'
                    : 'bg-white text-[#334155] border border-[#CBD5E1] hover:bg-[#F1F5F9]'
                }`}
              >
                {noteSavedToast ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <CornerDownLeft className="w-4 h-4" />
                )}
              </button>
            </form>
          )}

          {/* Unified Tips Section (+ button next to header): Starting Beikost, Sitting/Texture Readiness, Suggested Foods */}
          <section className="mt-3 bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
            <div className="px-3.5 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#5B6472] font-mono tabular-nums">
                  {profile.name} · {ageStage.ageLabelEn}
                </div>
                <div className="text-xs font-bold text-[#161E29] truncate">
                  Tips · Starting Beikost &amp; Suggested Foods
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTipsSection((v) => !v)}
                aria-expanded={showTipsSection}
                aria-label={showTipsSection ? 'Collapse tips and suggested foods' : 'Expand tips and suggested foods'}
                className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                  showTipsSection
                    ? 'bg-[#161E29] text-white'
                    : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#161E29] hover:bg-[#F1F5F9]'
                }`}
              >
                <Plus className={`w-4 h-4 transition-transform ${showTipsSection ? 'rotate-45' : ''}`} />
              </button>
            </div>

            {showTipsSection && (
              <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#E2E8F0] space-y-3">
                {/* Starting Beikost & Texture / Sitting Tip */}
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-1.5 text-xs text-[#334155]">
                  <div className="font-bold text-[#161E29]">{ageStage.stageTitle}</div>
                  <p className="leading-relaxed">
                    Whenever {profile.name} sits steadily and shows chewing readiness, try{' '}
                    <strong>Mashed</strong> or soft <strong>Piece</strong>—no need to wait until 7 months.
                  </p>
                  <p className="leading-relaxed">{ageStage.textureFocus}</p>
                  <p className="text-[#475569]">{ageStage.practicalTip}</p>
                  <p className="text-[#161E29] font-medium">{ageStage.nextMilestoneHint}</p>
                </div>

                {/* Suggested Foods & 7-Day Iron Pulse */}
                {progressionSnapshot.recommendations.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#161E29]">
                        Suggested Foods for {profile.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#5B6472]">
                        7d: {ironSummary.hemeIronMealsLast7Days} heme · {ironSummary.plantIronMealsLast7Days} plant · {ironSummary.seaFishMealsLast7Days} fish
                      </div>
                    </div>

                    <p className="text-[11px] text-[#5B6472] leading-relaxed">
                      {ironSummary.ironGuidanceNote}
                    </p>

                    {quickScheduledFeedback && (
                      <div className="rounded-xl bg-[#EEF2F6] border border-[#161E29]/20 px-3 py-1.5 text-[11px] font-semibold text-[#161E29]">
                        {quickScheduledFeedback}
                      </div>
                    )}

                    <div className="space-y-2">
                      {progressionSnapshot.recommendations.slice(0, 2).map((rec) => {
                        const targetRecipe = getRecipeById(rec.recipeId, customRecipes);
                        const targetFood = foodById.get(
                          rec.foodIds[rec.foodIds.length - 1]
                        );
                        const allergenFood = rec.foodIds
                          .map((id) => foodById.get(id))
                          .find((f) => f?.isCommonAllergen);

                        return (
                          <div
                            key={rec.id}
                            className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[10px] font-semibold text-[#5B6472] uppercase tracking-wide">
                                  {rec.priorityTag} · {rec.recommendedSlot}
                                </div>
                                <div className="text-xs font-bold text-[#161E29]">{rec.title}</div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {(targetRecipe || targetFood) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (targetRecipe) onOpenRecipeDetail(targetRecipe);
                                      else if (targetFood) onOpenFoodDetail(targetFood);
                                    }}
                                    className="min-h-[34px] px-2.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[11px] font-semibold text-[#161E29]"
                                  >
                                    Guide
                                  </button>
                                )}
                                {(onQuickScheduleEntry || onQuickScheduleRecipe || onQuickScheduleFood) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (onQuickScheduleEntry) {
                                        onQuickScheduleEntry({
                                          date: selectedDate,
                                          mealSlot: rec.recommendedSlot,
                                          foodId: rec.foodIds[0],
                                          foodIds: rec.foodIds,
                                          recipeId: rec.recipeId,
                                          customTitle: rec.recipeId ? undefined : rec.title,
                                          texture: rec.recommendedTexture,
                                          isAllergenIntro: !!allergenFood,
                                          allergenId: allergenFood?.allergenId,
                                          completed: false,
                                          skipped: false,
                                          outcome: 'not_offered',
                                          notes: '',
                                          recommendationType: 'practical_suggestion',
                                          planRationale: rec.rationale,
                                        });
                                      } else if (targetRecipe && onQuickScheduleRecipe) {
                                        onQuickScheduleRecipe(
                                          targetRecipe,
                                          selectedDate,
                                          rec.recommendedTexture,
                                          rec.recommendedSlot
                                        );
                                      } else if (targetFood && onQuickScheduleFood) {
                                        onQuickScheduleFood(
                                          targetFood,
                                          selectedDate,
                                          rec.recommendedTexture,
                                          rec.recommendedSlot
                                        );
                                      }
                                      setQuickScheduledFeedback(
                                        `Added ${rec.title} to ${formatGermanDate(selectedDate)}.`
                                      );
                                      window.setTimeout(() => setQuickScheduledFeedback(null), 3000);
                                    }}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-[#161E29] text-white hover:bg-[#243041] text-[11px] font-semibold"
                                  >
                                    Schedule
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-[11px] text-[#475569] leading-snug">{rec.rationale}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Non-sticky Phone Menu Install Strip (auto-hidden when launched from phone menu or dismissed) */}
          {!isInstalled && !dismissedInstallTip && (
            <div className="mt-3 bg-white rounded-2xl border border-[#E2E8F0] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F1F5F9] flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-[#161E29]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#161E29] truncate">
                    Start from your phone menu
                  </div>
                  <div className="text-[11px] text-[#5B6472] truncate">
                    Install as an offline home screen app
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <PWAInstallButton compact />
                <button
                  type="button"
                  onClick={() => {
                    setDismissedInstallTip(true);
                    try {
                      localStorage.setItem('beikostzeit_dismiss_install_tip', '1');
                    } catch {
                      // Ignore storage errors
                    }
                  }}
                  className="min-h-[44px] min-w-[44px] -mr-1.5 flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#161E29]"
                  aria-label="Dismiss install tip"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
