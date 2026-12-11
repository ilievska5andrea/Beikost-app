import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  CornerDownLeft,
  Heart,
  ShieldAlert,
  ShoppingBasket,
  Smile,
  Sun,
  ThumbsDown,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import { getFoodPhotoUrl } from '../data/foodImages';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { useTodayIso } from '../hooks/useTodayIso';
import { useWakeLock } from '../hooks/useWakeLock';
import {
  AllergenTracking,
  BabyProfile,
  CalendarEntry,
  FoodItem,
  FoodTrackingRecord,
  MealReactionOutcome,
  PediatricianAdvice,
  RecipeItem,
  SymptomTag,
  TextureOption,
} from '../types';
import { checkAllergenStackingWarning, getEntryFoodIds } from '../utils/allergenUtils';
import { formatGermanDate, isValidISODate } from '../utils/dateUtils';
import {
  getOutcomeLabel,
  getSymptomLabel,
  getTextureLabel,
  MEAL_SLOT_OPTIONS,
  summarizeFoodRecord,
  SYMPTOM_TAG_OPTIONS,
} from '../utils/labels';
import {
  getDefaultTextureForProfile,
  getMilkPrepNote,
} from '../utils/profileLogic';
import { FoodIcon } from './FoodIcon';
import { InlineInfoTrigger } from './InfoButton';
import { SourceCitationsList } from './SourceLabel';

interface FoodDetailSheetProps {
  profile?: BabyProfile;
  food: FoodItem;
  record?: FoodTrackingRecord;
  pediatricianAdvice?: PediatricianAdvice;
  calendarEntries?: CalendarEntry[];
  allergenTracking?: Record<string, AllergenTracking>;
  allFoods?: FoodItem[];
  customRecipes?: RecipeItem[];
  onClose: () => void;
  onToggleIntroduced: (foodId: string, introduced: boolean) => void;
  onLogTrial: (
    foodId: string,
    trial: {
      date: string;
      outcome: MealReactionOutcome;
      texture: TextureOption;
      notes: string;
      symptoms?: SymptomTag[];
    }
  ) => void;
  onUpdateNotes: (foodId: string, notes: string) => void;
  onAddToCalendar: (
    food: FoodItem,
    date: string,
    texture: TextureOption,
    mealSlot?: CalendarEntry['mealSlot']
  ) => void;
  onAddToShoppingList?: (food: FoodItem) => boolean;
  onOpenSafety: () => void;
}

export const FoodDetailSheet: React.FC<FoodDetailSheetProps> = ({
  profile,
  food,
  record,
  pediatricianAdvice,
  calendarEntries = [],
  allergenTracking = {},
  allFoods = [],
  customRecipes = [],
  onClose,
  onToggleIntroduced,
  onLogTrial,
  onUpdateNotes,
  onAddToCalendar,
  onAddToShoppingList,
  onOpenSafety,
}) => {
  const todayIso = useTodayIso();
  useModalBehavior(true, onClose);
  const wakeLock = useWakeLock();
  const summary = summarizeFoodRecord(record);
  const photoUrl = getFoodPhotoUrl(food.id, food.category, food.nameEn);
  const babyName = profile?.name?.trim() || 'your baby';
  const suitableTextures: TextureOption[] =
    Array.isArray(food.suitableTextures) && food.suitableTextures.length > 0
      ? food.suitableTextures
      : ['puree', 'mashed', 'finger_food'];
  const defaultProfileTexture = getDefaultTextureForProfile(
    profile,
    suitableTextures,
    food.defaultTexture
  );
  const defaultMealSlot: CalendarEntry['mealSlot'] =
    food.id === 'milk_porridge'
      ? 'Dinner'
      : food.category === 'Fruits' || food.category === 'Dairy'
      ? 'Snack / Taste'
      : 'Midday';

  const [imgError, setImgError] = useState(false);
  const [showAddToCal, setShowAddToCal] = useState(false);
  const [calDate, setCalDate] = useState(() => todayIso);
  const [calSlot, setCalSlot] = useState<CalendarEntry['mealSlot']>(defaultMealSlot);
  const [calTexture, setCalTexture] = useState<TextureOption>(defaultProfileTexture);
  const [addedBanner, setAddedBanner] = useState<string | null>(null);

  const [showLogTrial, setShowLogTrial] = useState(false);
  const [trialDate, setTrialDate] = useState(() => todayIso);
  const [trialOutcome, setTrialOutcome] = useState<MealReactionOutcome>('accepted');
  const [trialTexture, setTrialTexture] = useState<TextureOption>(defaultProfileTexture);
  const [trialSymptoms, setTrialSymptoms] = useState<SymptomTag[]>([]);
  const [trialNotes, setTrialNotes] = useState('');

  // Expand critical guidance cleanly; keep extra background citations behind info icons
  const [showPrepInfo, setShowPrepInfo] = useState(false);
  const [showLiquidInfo, setShowLiquidInfo] = useState(false);
  const [showAllergenInfo, setShowAllergenInfo] = useState(false);
  const [showSourceInfo, setShowSourceInfo] = useState(false);

  const savedFoodNote = record?.customNotes ?? '';
  const [foodNoteDraft, setFoodNoteDraft] = useState(savedFoodNote);
  const [foodNoteSaved, setFoodNoteSaved] = useState(false);
  const isFoodNoteComposingRef = useRef(false);
  const isFoodNoteFocusedRef = useRef(false);
  const isFoodNoteDirtyRef = useRef(false);
  const latestFoodIdRef = useRef(food.id);
  const latestFoodNoteDraftRef = useRef(foodNoteDraft);
  const onUpdateFoodNotesRef = useRef(onUpdateNotes);
  const foodNoteTimerRef = useRef<number | null>(null);

  latestFoodNoteDraftRef.current = foodNoteDraft;
  onUpdateFoodNotesRef.current = onUpdateNotes;

  useEffect(() => {
    const prevFoodId = latestFoodIdRef.current;
    if (prevFoodId && prevFoodId !== food.id && isFoodNoteDirtyRef.current) {
      onUpdateFoodNotesRef.current(prevFoodId, latestFoodNoteDraftRef.current);
    }
    latestFoodIdRef.current = food.id;
    isFoodNoteDirtyRef.current = false;
    setFoodNoteDraft(savedFoodNote);
    setFoodNoteSaved(false);
  }, [food.id]);

  useEffect(() => {
    if (!isFoodNoteFocusedRef.current && !isFoodNoteComposingRef.current) {
      setFoodNoteDraft(savedFoodNote);
      isFoodNoteDirtyRef.current = false;
    }
  }, [savedFoodNote]);

  useEffect(() => {
    return () => {
      if (foodNoteTimerRef.current) {
        window.clearTimeout(foodNoteTimerRef.current);
      }
      if (latestFoodIdRef.current && isFoodNoteDirtyRef.current) {
        onUpdateFoodNotesRef.current(
          latestFoodIdRef.current,
          latestFoodNoteDraftRef.current
        );
      }
    };
  }, []);

  const commitFoodNote = (text: string, showSavedFeedback = false) => {
    isFoodNoteDirtyRef.current = false;
    onUpdateNotes(food.id, text);
    if (showSavedFeedback) {
      setFoodNoteSaved(true);
      if (foodNoteTimerRef.current) window.clearTimeout(foodNoteTimerRef.current);
      foodNoteTimerRef.current = window.setTimeout(() => setFoodNoteSaved(false), 2000);
    }
  };

  const allergenSpacingWarning =
    showAddToCal && food.isCommonAllergen && food.allergenId
      ? checkAllergenStackingWarning(
          calDate,
          [food.allergenId],
          calendarEntries,
          allFoods.length > 0 ? allFoods : [food],
          allergenTracking,
          customRecipes
        )
      : null;

  const handleSchedule = () => {
    const safeCalDate = isValidISODate(calDate) ? calDate : todayIso;
    onAddToCalendar(food, safeCalDate, calTexture, calSlot);
    setAddedBanner(`Added ${food.nameEn} (${calSlot}) to ${formatGermanDate(safeCalDate)}.`);
    setShowAddToCal(false);
  };

  const toggleTrialSymptom = (tag: SymptomTag) => {
    setTrialSymptoms((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSaveTrial = (e: React.FormEvent) => {
    e.preventDefault();
    const safeTrialDate = isValidISODate(trialDate) ? trialDate : todayIso;
    onLogTrial(food.id, {
      date: safeTrialDate,
      outcome: trialOutcome,
      texture: trialTexture,
      notes: trialNotes.trim(),
      symptoms: trialSymptoms.length > 0 ? trialSymptoms : undefined,
    });
    setShowLogTrial(false);
    setTrialSymptoms([]);
    setTrialNotes('');
  };

  const symptomSummaryEntries = Object.entries(summary.symptomCounts) as [SymptomTag, number][];

  const toleranceColorClass =
    summary.toleranceStatus === 'caution'
      ? 'text-[#B91C1C] font-semibold'
      : summary.toleranceStatus === 'repeatedly_tolerated'
      ? 'text-[#16A34A] font-semibold'
      : summary.toleranceStatus === 'building_tolerance' ||
        summary.toleranceStatus === 'introduced_once'
      ? 'text-[#161E29] font-semibold'
      : 'text-[#5B6472]';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${food.nameEn} details`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col bg-[#F7F8FA] sm:rounded-3xl rounded-t-3xl shadow-2xl overflow-hidden border border-[#E2E8F0]">
        {photoUrl && !imgError && (
          <div className="relative h-44 w-full shrink-0 bg-[#EAECEF]">
            <img
              src={photoUrl}
              alt={food.nameEn}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              {wakeLock.isSupported && (
                <button
                  type="button"
                  onClick={() => void wakeLock.toggle()}
                  aria-pressed={wakeLock.isActive}
                  aria-label={wakeLock.isActive ? 'Allow screen sleep' : 'Keep screen on while prepping'}
                  title={wakeLock.isActive ? 'Screen kept awake' : 'Keep screen on while prepping'}
                  className={`min-h-[44px] px-3 flex items-center justify-center gap-1.5 rounded-full backdrop-blur-md shadow-xs text-xs font-semibold transition-colors ${
                    wakeLock.isActive
                      ? 'bg-[#161E29] text-white'
                      : 'bg-white/90 text-[#161E29] hover:bg-white'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  <span className="hidden sm:inline">{wakeLock.isActive ? 'Screen On' : 'Keep On'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/90 backdrop-blur-md text-[#161E29] shadow-xs hover:bg-white"
                aria-label="Close food details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="bg-white px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {(!photoUrl || imgError) && (
              <FoodIcon foodId={food.id} category={food.category} size="lg" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#5B6472] flex flex-wrap items-center gap-x-2">
                <span>{food.category}</span>
                {food.fromMonth && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#161E29] font-semibold">{food.fromMonth}</span>
                  </>
                )}
                {food.isGoodIronSource && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#161E29] font-semibold">Iron-rich</span>
                  </>
                )}
                {food.isCommonAllergen && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#B45309] font-semibold">EU Allergen</span>
                  </>
                )}
              </div>
              <h2 className="text-xl font-bold text-[#161E29] mt-0.5 truncate">
                {food.nameEn} <span className="font-normal text-[#5B6472]">/ {food.nameDe}</span>
              </h2>
              <div className={`text-xs mt-0.5 ${toleranceColorClass}`}>
                {summary.toleranceLabel}
              </div>
            </div>
          </div>

          {(!photoUrl || imgError) && (
            <div className="flex items-center gap-1 -mr-2 -mt-1 shrink-0">
              {wakeLock.isSupported && (
                <button
                  type="button"
                  onClick={() => void wakeLock.toggle()}
                  aria-pressed={wakeLock.isActive}
                  aria-label={wakeLock.isActive ? 'Allow screen sleep' : 'Keep screen on while prepping'}
                  title={wakeLock.isActive ? 'Screen kept awake' : 'Keep screen on while prepping'}
                  className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                    wakeLock.isActive
                      ? 'bg-[#161E29] text-white'
                      : 'text-[#5B6472] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <Sun className="w-5 h-5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F1F5F9]"
                aria-label="Close food details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Per-Food Complete Guidance */}
        <div className="overflow-y-auto px-5 py-4 space-y-3">
          {/* 1. Nutritional & Iron Contribution (always visible) */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#161E29]">
                Nutrition & Iron Contribution
              </h3>
              <InlineInfoTrigger
                open={showSourceInfo}
                onToggle={() => setShowSourceInfo((v) => !v)}
                ariaLabel="Show recommendation note and citations"
              />
            </div>
            <p className="text-xs text-[#334155] leading-relaxed">{food.nutritionalBenefits}</p>
            <div
              className={`rounded-xl px-3 py-2 text-xs ${
                food.isGoodIronSource
                  ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46]'
                  : 'bg-[#F7F8FA] text-[#334155]'
              }`}
            >
              <strong>Iron:</strong> {food.ironInfo}
            </div>
            {showSourceInfo && (
              <div className="pt-2 border-t border-[#E2E8F0] space-y-2 text-xs text-[#334155]">
                <p className="text-[#5B6472]">{food.recommendationNote}</p>
                <SourceCitationsList
                  sources={food.sources}
                  recommendationType={food.recommendationType}
                  compact
                />
              </div>
            )}
          </section>

          {/* 2. Puree, Shredded/Minced & BLW Preparation (form-by-form) */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#161E29] flex items-center gap-2">
                <Utensils className="w-4 h-4 text-[#161E29]" />
                <span>How to Prepare: Puree vs. BLW Forms</span>
              </h3>
              <InlineInfoTrigger
                open={showLiquidInfo}
                onToggle={() => setShowLiquidInfo((v) => !v)}
                ariaLabel="Show milk and liquid mixing tip"
              />
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs text-[#334155]">
              <div className="bg-[#F7F8FA] rounded-xl p-3">
                <div className="font-semibold text-[#161E29]">Puree preparation</div>
                <p className="mt-0.5 leading-relaxed">{food.serveAsPuree}</p>
              </div>
              {food.serveShreddedOrMinced && (
                <div className="bg-[#F7F8FA] rounded-xl p-3">
                  <div className="font-semibold text-[#161E29]">
                    Shredded / Finely Minced / Mashed
                  </div>
                  <p className="mt-0.5 leading-relaxed">{food.serveShreddedOrMinced}</p>
                </div>
              )}
              <div className="bg-[#F7F8FA] rounded-xl p-3">
                <div className="font-semibold text-[#161E29]">BLW / Soft Finger Food</div>
                <p className="mt-0.5 leading-relaxed">{food.serveAsFingerFood}</p>
              </div>
            </div>

            {showLiquidInfo && (
              <p className="bg-[#EEF2F6] rounded-xl px-3 py-2 text-xs text-[#334155]">
                <strong>Milk & liquids ({profile?.mainMilkSource || 'Breast milk'}):</strong>{' '}
                {getMilkPrepNote(
                  profile,
                  food.id === 'milk_porridge' || food.category === 'Cereals & Carbohydrates'
                    ? 'porridge'
                    : 'puree'
                )}
              </p>
            )}
          </section>

          {/* 3. Cooking Times, Readiness & Softness Check */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#161E29]">Cooking Times & Softness Check</h3>
              <InlineInfoTrigger
                open={showPrepInfo}
                onToggle={() => setShowPrepInfo((v) => !v)}
                ariaLabel="Show detailed cooking steps"
              />
            </div>

            <div className="space-y-1.5">
              {food.cookingMethods.map((cm, idx) => (
                <div
                  key={idx}
                  className="bg-[#F7F8FA] rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="text-xs font-semibold text-[#161E29]">{cm.method}</span>
                  <span className="text-xs font-mono tabular-nums text-[#161E29] font-medium flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {cm.approximateTime.replace(' (practical estimate)', '')}
                  </span>
                  {showPrepInfo && (
                    <div className="w-full pt-1.5 mt-1 border-t border-[#E2E8F0] text-xs text-[#334155] space-y-0.5">
                      <div>
                        <strong>Form:</strong> {cm.pieceSizeOrForm}
                      </div>
                      <div>{cm.steps}</div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {food.fromMonth && (
              <div className="text-xs text-[#334155] bg-[#F7F8FA] rounded-xl px-3 py-2">
                <strong className="text-[#161E29]">Timing ({food.fromMonth}):</strong>{' '}
                {food.fromMonthNote ||
                  'Start when your baby shows developmental readiness cues (5th–7th month).'}
              </div>
            )}

            {showPrepInfo && <p className="text-xs text-[#334155]">{food.preparationSummary}</p>}

            <div className="text-xs text-[#161E29] bg-[#EEF2F6]/70 rounded-xl px-3 py-2">
              <strong>Softness / doneness check:</strong> {food.softnessCheck}
            </div>
          </section>

          {/* 4. Form-Specific Choking Risks & Precautions */}
          <section className="bg-white rounded-2xl border border-[#FDE68A] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#92400E]">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Choking Risks & Safety by Form</span>
              </div>
              <button
                type="button"
                onClick={onOpenSafety}
                className="min-h-[38px] px-2.5 rounded-xl text-xs font-semibold text-[#161E29] bg-[#EEF2F6]"
              >
                First Aid Guide
              </button>
            </div>
            <p className="text-xs text-[#334155] leading-relaxed">{food.chokingHazards}</p>
          </section>

          {/* 5. Allergen Status */}
          <section
            className={`rounded-2xl border p-4 space-y-1.5 ${
              food.isCommonAllergen || food.id === 'peas'
                ? 'bg-[#FFFBEB] border-[#FDE68A]'
                : 'bg-white border-[#E2E8F0]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-[#161E29] flex items-center gap-1.5">
                {(food.isCommonAllergen || food.id === 'peas') && (
                  <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
                )}
                <span>
                  {food.isCommonAllergen
                    ? 'EU Common Allergen'
                    : 'Allergen Status: Not a Common EU Allergen'}
                </span>
              </div>
              <InlineInfoTrigger
                open={showAllergenInfo}
                onToggle={() => setShowAllergenInfo((v) => !v)}
                ariaLabel="Show extra allergen details"
              />
            </div>
            <p className="text-xs text-[#334155] leading-relaxed">{food.allergenStatus}</p>
            {(showAllergenInfo || food.id === 'peanut') &&
              food.id === 'peanut' &&
              pediatricianAdvice?.peanutAdviceNotes && (
                <div className="text-xs text-[#161E29] bg-white/80 rounded-xl px-3 py-2 border border-[#FDE68A]">
                  <strong>Saved Pediatrician Note:</strong> {pediatricianAdvice.peanutAdviceNotes}
                </div>
              )}
          </section>

          {/* 6. Baby's Tracking, Tolerance Tier & Recorded Responses */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#161E29] capitalize">
                  {babyName}’s Intake & Response History
                </h3>
                <div className={`text-xs mt-0.5 ${toleranceColorClass}`}>
                  {summary.toleranceLabel}
                  {summary.toleratedCount > 0 && summary.timesTried !== summary.toleratedCount
                    ? ` · ${summary.toleratedCount} tolerated of ${summary.timesTried} exposures`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleIntroduced(food.id, !summary.introduced)}
                className={`min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                  summary.introduced
                    ? 'bg-[#161E29] text-white border-[#161E29]'
                    : 'bg-white text-[#161E29] border-[#CBD5E1] hover:bg-[#F7F8FA]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{summary.introduced ? 'Introduced' : 'Mark Introduced'}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-[#F7F8FA] rounded-xl p-2.5">
              <div>
                <div className="text-base font-bold font-mono tabular-nums text-[#161E29]">
                  {summary.timesTried}×
                </div>
                <div className="text-[11px] text-[#5B6472]">Times tried</div>
              </div>
              <div>
                <div className="text-xs font-semibold font-mono tabular-nums text-[#161E29] mt-0.5">
                  {summary.firstDate ? formatGermanDate(summary.firstDate) : '—'}
                </div>
                <div className="text-[11px] text-[#5B6472]">First</div>
              </div>
              <div>
                <div className="text-xs font-semibold font-mono tabular-nums text-[#161E29] mt-0.5">
                  {summary.lastDate ? formatGermanDate(summary.lastDate) : '—'}
                </div>
                <div className="text-[11px] text-[#5B6472]">Latest</div>
              </div>
            </div>

            {(summary.latestOutcome !== 'not_offered' || symptomSummaryEntries.length > 0) && (
              <div className="rounded-xl bg-[#F7F8FA] px-3 py-2 text-xs space-y-1">
                <div className="text-[#334155]">
                  <strong className="text-[#161E29]">Latest recorded response:</strong>{' '}
                  {getOutcomeLabel(summary.latestOutcome)}
                  {summary.gagCount > 0 && ` · Gagging ${summary.gagCount}× (normal reflex)`}
                  {summary.reactionCount > 0 && ` · Caution (${summary.reactionCount}× flagged)`}
                </div>
                {symptomSummaryEntries.length > 0 && (
                  <div className="text-[#5B6472]">
                    Observed patterns:{' '}
                    {symptomSummaryEntries
                      .map(([tag, count]) => `${getSymptomLabel(tag)} (${count}×)`)
                      .join(' · ')}
                  </div>
                )}
              </div>
            )}

            {(() => {
              const syncedEntryIds = new Set(
                (record?.trials || []).map((t) => t.fromCalendarEntryId).filter(Boolean)
              );
              const extraMealNotes = calendarEntries
                .filter(
                  (e) =>
                    !e.skipped &&
                    !syncedEntryIds.has(e.id) &&
                    getEntryFoodIds(e, customRecipes).includes(food.id) &&
                    (e.notes.trim() !== '' || e.outcome !== 'not_offered')
                )
                .sort((a, b) => b.date.localeCompare(a.date));

              if ((!record || record.trials.length === 0) && extraMealNotes.length === 0) {
                return null;
              }
              return (
                <ul className="space-y-1 max-h-44 overflow-y-auto">
                  {extraMealNotes.map((m) => (
                    <li key={`meal_${m.id}`} className="text-xs bg-[#F7F8FA] rounded-xl px-3 py-2">
                      <span className="font-mono tabular-nums font-medium text-[#161E29]">
                        {formatGermanDate(m.date)}
                      </span>
                      {m.outcome !== 'not_offered' && (
                        <>
                          <span className="mx-1.5 text-[#5B6472]">·</span>
                          <span className="font-medium text-[#161E29]">
                            {getOutcomeLabel(m.outcome)}
                          </span>
                        </>
                      )}
                      <span className="mx-1.5 text-[#5B6472]">·</span>
                      <span className="text-[#5B6472]">{getTextureLabel(m.texture).short}</span>
                      {m.notes && <div className="text-[#334155] mt-0.5">{m.notes}</div>}
                    </li>
                  ))}
                  {record &&
                    [...record.trials].reverse().map((t) => (
                      <li key={t.id} className="text-xs bg-[#F7F8FA] rounded-xl px-3 py-2">
                        <span className="font-mono tabular-nums font-medium text-[#161E29]">
                          {formatGermanDate(t.date)}
                        </span>
                        <span className="mx-1.5 text-[#5B6472]">·</span>
                        <span className="font-medium text-[#161E29]">
                          {getOutcomeLabel(t.outcome)}
                        </span>
                        <span className="mx-1.5 text-[#5B6472]">·</span>
                        <span className="text-[#5B6472]">{getTextureLabel(t.texture).short}</span>
                        {t.symptoms && t.symptoms.length > 0 && (
                          <div className="text-[11px] text-[#92400E] mt-0.5">
                            Patterns: {t.symptoms.map((s) => getSymptomLabel(s)).join(' · ')}
                          </div>
                        )}
                        {t.notes && <div className="text-[#334155] mt-0.5">{t.notes}</div>}
                      </li>
                    ))}
                </ul>
              );
            })()}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                isFoodNoteComposingRef.current = false;
                commitFoodNote(foodNoteDraft, true);
                if (document.activeElement instanceof HTMLElement) {
                  document.activeElement.blur();
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={foodNoteDraft}
                onFocus={() => {
                  isFoodNoteFocusedRef.current = true;
                }}
                onCompositionStart={() => {
                  isFoodNoteComposingRef.current = true;
                }}
                onCompositionEnd={(e) => {
                  isFoodNoteComposingRef.current = false;
                  const val = e.currentTarget.value;
                  setFoodNoteDraft(val);
                  commitFoodNote(val, false);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setFoodNoteDraft(val);
                  isFoodNoteDirtyRef.current = true;
                  setFoodNoteSaved(false);
                  if (!isFoodNoteComposingRef.current) {
                    commitFoodNote(val, false);
                  }
                }}
                onBlur={() => {
                  isFoodNoteFocusedRef.current = false;
                  isFoodNoteComposingRef.current = false;
                  if (foodNoteDraft !== savedFoodNote || isFoodNoteDirtyRef.current) {
                    commitFoodNote(foodNoteDraft, true);
                  }
                }}
                placeholder="Quick note for this food..."
                aria-label="Food notes"
                className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm text-[#161E29]"
              />
              <button
                type="submit"
                aria-label="Save note"
                title="Save note"
                className={`min-h-[44px] min-w-[44px] px-3 rounded-xl inline-flex items-center justify-center shrink-0 transition-colors ${
                  foodNoteSaved
                    ? 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]'
                    : foodNoteDraft !== savedFoodNote
                    ? 'bg-[#161E29] text-white'
                    : 'bg-white text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC]'
                }`}
              >
                {foodNoteSaved ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <CornerDownLeft className="w-4 h-4" />
                )}
              </button>
            </form>
          </section>
        </div>

        {/* Pinned action feedback & inline Log Tasting / Add to Calendar drawers */}
        {(addedBanner || showLogTrial || showAddToCal) && (
          <div className="bg-white border-t border-[#E2E8F0] px-5 py-3 space-y-2.5 shrink-0 max-h-[55vh] overflow-y-auto">
            {addedBanner && (
              <div className="rounded-xl bg-[#EEF2F6] border border-[#161E29]/20 px-3.5 py-2.5 text-xs sm:text-sm text-[#161E29] flex items-center justify-between gap-2">
                <span>{addedBanner}</span>
                <button
                  type="button"
                  onClick={() => setAddedBanner(null)}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {showLogTrial && (
              <form
                onSubmit={handleSaveTrial}
                className="bg-[#F7F8FA] rounded-xl p-3 space-y-2.5 border border-[#E2E8F0]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#161E29]">Log Tasting Trial</div>
                    <div className="text-[11px] text-[#5B6472]">
                      Saves to {food.nameEn}’s tasting history without adding a calendar meal.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLogTrial(false)}
                    className="text-xs font-medium text-[#5B6472] hover:text-[#161E29] px-2 py-1"
                  >
                    Close
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={trialDate}
                    onChange={(e) => setTrialDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-base sm:text-sm"
                  />
                  <select
                    value={trialTexture}
                    onChange={(e) => setTrialTexture(e.target.value as TextureOption)}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-base sm:text-sm"
                  >
                    {suitableTextures.map((tex) => (
                      <option key={tex} value={tex}>
                        {getTextureLabel(tex).short}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <div className="grid grid-cols-4 divide-x divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl overflow-hidden bg-white">
                    {(
                      [
                        { value: 'loved', label: 'Loved it', icon: Heart, activeClass: 'bg-[#161E29] text-white' },
                        { value: 'accepted', label: "Didn't mind it", icon: Smile, activeClass: 'bg-[#161E29] text-white' },
                        { value: 'disliked', label: "Didn't like it", icon: ThumbsDown, activeClass: 'bg-[#475569] text-white' },
                        { value: 'refused', label: 'Refused', icon: XCircle, activeClass: 'bg-[#334155] text-white' },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const isActive = trialOutcome === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTrialOutcome(opt.value)}
                          aria-label={opt.label}
                          title={opt.label}
                          aria-pressed={isActive}
                          className={`min-h-[42px] flex items-center justify-center transition-colors ${
                            isActive
                              ? opt.activeClass
                              : 'bg-white text-[#161E29] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl overflow-hidden bg-white">
                    {(
                      [
                        { value: 'gagged', label: 'Gagged', icon: AlertCircle, activeClass: 'bg-[#FEF3C7] text-[#92400E]' },
                        { value: 'possible_reaction', label: 'Reaction', icon: AlertTriangle, activeClass: 'bg-[#B91C1C] text-white' },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const isActive = trialOutcome === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTrialOutcome(opt.value)}
                          aria-pressed={isActive}
                          className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                            isActive
                              ? opt.activeClass
                              : 'bg-white text-[#161E29] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-[#5B6472]">
                    Optional symptom / tolerance patterns
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SYMPTOM_TAG_OPTIONS.map((opt) => {
                      const active = trialSymptoms.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleTrialSymptom(opt.value)}
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border transition-colors ${
                            active
                              ? opt.category === 'allergic'
                                ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                : 'bg-[#161E29] text-white border-[#161E29]'
                              : 'bg-white text-[#334155] border-[#CBD5E1]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <input
                  type="text"
                  value={trialNotes}
                  onChange={(e) => setTrialNotes(e.target.value)}
                  placeholder="Optional note..."
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-base sm:text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 min-h-[44px] rounded-xl bg-[#161E29] text-white text-sm font-semibold"
                  >
                    Save Tasting
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLogTrial(false)}
                    className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#5B6472]"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {showAddToCal && (
              <div className="bg-[#F7F8FA] rounded-xl p-3 space-y-2.5 border border-[#E2E8F0]">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#161E29]">
                    Add {food.nameEn} to Calendar
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddToCal(false)}
                    className="text-xs font-medium text-[#5B6472] hover:text-[#161E29] px-2 py-1"
                  >
                    Close
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="date"
                    value={calDate}
                    onChange={(e) => setCalDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-base sm:text-sm"
                  />
                  <select
                    value={calSlot}
                    onChange={(e) => setCalSlot(e.target.value as CalendarEntry['mealSlot'])}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-base sm:text-sm"
                  >
                    {MEAL_SLOT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={calTexture}
                    onChange={(e) => setCalTexture(e.target.value as TextureOption)}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-base sm:text-sm"
                  >
                    {suitableTextures.map((tex) => (
                      <option key={tex} value={tex}>
                        {getTextureLabel(tex).short}
                      </option>
                    ))}
                  </select>
                </div>
                {allergenSpacingWarning && (
                  <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-[11px] text-[#78350F]">
                    {allergenSpacingWarning.message}
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSchedule}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#161E29] text-white text-sm font-semibold"
                  >
                    Confirm & Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddToCal(false)}
                    className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#5B6472]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sticky bottom actions */}
        <div className="bg-white border-t border-[#E2E8F0] px-5 py-3 flex items-center gap-2 shrink-0">
          {onAddToShoppingList && (
            <button
              type="button"
              onClick={() => {
                const added = onAddToShoppingList(food);
                setAddedBanner(
                  added
                    ? `Added ${food.nameEn} to shopping list.`
                    : `${food.nameEn} is already on your shopping list.`
                );
              }}
              className="min-h-[48px] min-w-[48px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-[#161E29] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#F7F8FA]"
              aria-label={`Add ${food.nameEn} to shopping list`}
              title="Add to shopping list"
            >
              <ShoppingBasket className="w-4 h-4 text-[#161E29]" />
              <span className="hidden sm:inline">List</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAddedBanner(null);
              setShowLogTrial((v) => !v);
              setShowAddToCal(false);
            }}
            className={`flex-1 min-h-[48px] rounded-xl border text-sm font-semibold transition-colors ${
              showLogTrial
                ? 'border-[#161E29] bg-[#EEF2F6] text-[#161E29]'
                : 'border-[#CBD5E1] bg-white text-[#161E29] hover:bg-[#F7F8FA]'
            }`}
          >
            Log Tasting
          </button>
          <button
            type="button"
            onClick={() => {
              setAddedBanner(null);
              setShowAddToCal((v) => !v);
              setShowLogTrial(false);
            }}
            className={`flex-1 min-h-[48px] rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              showAddToCal
                ? 'bg-[#243041] text-white'
                : 'bg-[#161E29] text-white hover:bg-[#243041]'
            }`}
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Add to Calendar</span>
          </button>
        </div>
      </div>
    </div>
  );
};

