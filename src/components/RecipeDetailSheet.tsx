import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CalendarPlus,
  Check,
  CheckCircle2,
  CornerDownLeft,
  Heart,
  ShieldCheck,
  ShoppingBasket,
  Smile,
  Snowflake,
  Sun,
  ThumbsDown,
  Trash2,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import { BEIKOSTZEIT_RECIPES_DATASET } from '../data/beikostzeitRecipesDataset';
import { getRecipePhotoUrl } from '../data/foodImages';
import { formatAgeMonthsLabel } from '../data/recipes';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { useTodayIso } from '../hooks/useTodayIso';
import { useWakeLock } from '../hooks/useWakeLock';
import {
  BabyProfile,
  CalendarEntry,
  FoodItem,
  MealReactionOutcome,
  RecipeItem,
  TextureOption,
} from '../types';
import { formatGermanDate } from '../utils/dateUtils';
import { getOutcomeLabel, MEAL_SLOT_OPTIONS, TEXTURE_LABELS } from '../utils/labels';
import { getDefaultTextureForProfile, getMilkPrepNote } from '../utils/profileLogic';
import { FoodIcon } from './FoodIcon';
import { SourceCitationsList } from './SourceLabel';

interface RecipeDetailSheetProps {
  profile?: BabyProfile;
  recipe: RecipeItem;
  allFoods?: FoodItem[];
  calendarEntries?: CalendarEntry[];
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onClose: () => void;
  onAddToCalendar: (
    recipe: RecipeItem,
    date: string,
    texture: TextureOption,
    mealSlot?: CalendarEntry['mealSlot']
  ) => void;
  onAddIngredientsToList?: (recipe: RecipeItem) => number;
  onUpdateOutcome?: (entryId: string, outcome: MealReactionOutcome) => void;
  onUpdateNotes?: (entryId: string, notes: string) => void;
  onDeleteCustomRecipe?: (recipeId: string) => void;
}

const RECIPE_PREFERENCE_BUTTONS: {
  value: MealReactionOutcome;
  label: string;
  icon: typeof Heart;
}[] = [
  { value: 'loved', label: 'Loved it', icon: Heart },
  { value: 'accepted', label: "Didn't mind it", icon: Smile },
  { value: 'disliked', label: "Didn't like it", icon: ThumbsDown },
  { value: 'refused', label: 'Refused', icon: XCircle },
];

const RECIPE_SAFETY_BUTTONS: {
  value: MealReactionOutcome;
  label: string;
  icon: typeof Heart;
}[] = [
  { value: 'gagged', label: 'Gagged', icon: AlertCircle },
  { value: 'possible_reaction', label: 'Reaction', icon: AlertTriangle },
];

export const RecipeDetailSheet: React.FC<RecipeDetailSheetProps> = ({
  profile,
  recipe,
  allFoods = [],
  calendarEntries = [],
  isFavorite = false,
  onToggleFavorite,
  onClose,
  onAddToCalendar,
  onAddIngredientsToList,
  onUpdateOutcome,
  onUpdateNotes,
  onDeleteCustomRecipe,
}) => {
  const defaultTex: TextureOption =
    recipe.category === 'Porridge'
      ? 'puree'
      : getDefaultTextureForProfile(profile, undefined, recipe.defaultTexture);
  const defaultSlot: CalendarEntry['mealSlot'] = recipe.mealTypes?.includes('Breakfast')
    ? 'Breakfast'
    : recipe.mealTypes?.includes('Lunch')
    ? 'Midday'
    : recipe.category === 'Porridge'
    ? 'Dinner'
    : recipe.mealTypes?.includes('Side / Fruit')
    ? 'Snack / Taste'
    : 'Midday';

  const todayIso = useTodayIso();
  useModalBehavior(true, onClose);
  const wakeLock = useWakeLock();
  const photoUrl = getRecipePhotoUrl(recipe, allFoods);
  const [imgError, setImgError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [date, setDate] = useState(() => todayIso);
  const [mealSlot, setMealSlot] = useState<CalendarEntry['mealSlot']>(defaultSlot);
  const [texture, setTexture] = useState<TextureOption>(defaultTex);
  const [banner, setBanner] = useState<string | null>(null);

  const matchingEntries = useMemo(
    () =>
      calendarEntries
        .filter((e) => !e.skipped && e.recipeId === recipe.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [calendarEntries, recipe.id]
  );

  const primaryMealEntry = useMemo(() => {
    const todayMatch = matchingEntries.find((e) => e.date === todayIso);
    if (todayMatch) return todayMatch;
    const pastOrLogged = matchingEntries.find(
      (e) => e.date <= todayIso || e.completed || e.outcome !== 'not_offered' || e.notes.trim() !== ''
    );
    return pastOrLogged || matchingEntries[0];
  }, [matchingEntries, todayIso]);

  const savedMealNote = primaryMealEntry?.notes ?? '';
  const [mealNoteDraft, setMealNoteDraft] = useState(savedMealNote);
  const [mealNoteSaved, setMealNoteSaved] = useState(false);
  const isComposingRef = useRef(false);
  const isFocusedRef = useRef(false);
  const isDirtyRef = useRef(false);
  const latestEntryIdRef = useRef(primaryMealEntry?.id);
  const latestNoteDraftRef = useRef(mealNoteDraft);
  const onUpdateNotesRef = useRef(onUpdateNotes);
  const savedTimerRef = useRef<number | null>(null);

  latestNoteDraftRef.current = mealNoteDraft;
  onUpdateNotesRef.current = onUpdateNotes;

  useEffect(() => {
    const prevId = latestEntryIdRef.current;
    if (prevId && prevId !== primaryMealEntry?.id && isDirtyRef.current && onUpdateNotesRef.current) {
      onUpdateNotesRef.current(prevId, latestNoteDraftRef.current);
    }
    latestEntryIdRef.current = primaryMealEntry?.id;
    isDirtyRef.current = false;
    setMealNoteDraft(savedMealNote);
    setMealNoteSaved(false);
  }, [primaryMealEntry?.id]);

  useEffect(() => {
    if (!isFocusedRef.current && !isComposingRef.current) {
      setMealNoteDraft(savedMealNote);
      isDirtyRef.current = false;
    }
  }, [savedMealNote]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) {
        window.clearTimeout(savedTimerRef.current);
      }
      if (latestEntryIdRef.current && isDirtyRef.current && onUpdateNotesRef.current) {
        onUpdateNotesRef.current(latestEntryIdRef.current, latestNoteDraftRef.current);
      }
    };
  }, []);

  const commitMealNote = (text: string, showSaved = false) => {
    if (!primaryMealEntry || !onUpdateNotes) return;
    isDirtyRef.current = false;
    onUpdateNotes(primaryMealEntry.id, text);
    if (showSaved) {
      setMealNoteSaved(true);
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = window.setTimeout(() => setMealNoteSaved(false), 2000);
    }
  };

  const explicitAllergens = useMemo(() => {
    if (recipe.allergens !== undefined) return recipe.allergens;
    return recipe.allergenWarnings.filter(
      (w) =>
        !w.toLowerCase().includes('no common') &&
        !w.toLowerCase().includes('no intentionally')
    );
  }, [recipe.allergens, recipe.allergenWarnings]);

  const hasAllergen = explicitAllergens.length > 0;
  const ageLabel = formatAgeMonthsLabel(recipe.ageMonths);
  const categoryLabel = recipe.datasetCategoryLabel || recipe.category;
  const mealTypesLabel = recipe.mealTypes?.join(' / ');
  const cookTimeDisplay = recipe.cookTimeApprox
    .replace(' (practical estimate', '')
    .replace(')', '')
    .trim();

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={recipe.titleEn}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col bg-[#F7F8FA] sm:rounded-3xl rounded-t-3xl shadow-2xl border border-[#E2E8F0] overflow-hidden">
        {photoUrl && !imgError && (
          <div className="relative h-44 w-full shrink-0 bg-[#EAECEF]">
            <img
              src={photoUrl}
              alt={recipe.titleEn}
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
                  aria-label={wakeLock.isActive ? 'Allow screen sleep' : 'Keep screen on while cooking'}
                  title={wakeLock.isActive ? 'Screen kept awake' : 'Keep screen on while cooking'}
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
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  aria-pressed={isFavorite}
                  aria-label={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/90 backdrop-blur-md text-[#161E29] shadow-xs hover:bg-white"
                >
                  <Heart
                    className={`w-5 h-5 ${
                      isFavorite ? 'fill-[#B91C1C] text-[#B91C1C]' : 'text-[#161E29]'
                    }`}
                  />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/90 backdrop-blur-md text-[#161E29] shadow-xs hover:bg-white"
                aria-label="Close recipe"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Header: Recipe name, age suitability, favourite button, close */}
        <div className="bg-white px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {(!photoUrl || imgError) && (
              <FoodIcon foodId={recipe.foodIds[0]} size="lg" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#5B6472] flex flex-wrap items-center gap-x-1.5">
                <span className="font-semibold text-[#161E29]">{categoryLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{ageLabel}</span>
                {mealTypesLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{mealTypesLabel}</span>
                  </>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#161E29] mt-0.5 leading-snug">
                {recipe.titleEn}
              </h2>
              {recipe.titleDe && (
                <div className="text-xs text-[#5B6472] truncate">{recipe.titleDe}</div>
              )}
            </div>
          </div>

          {(!photoUrl || imgError) && (
            <div className="flex items-center gap-1 -mr-2 -mt-1 shrink-0">
              {wakeLock.isSupported && (
                <button
                  type="button"
                  onClick={() => void wakeLock.toggle()}
                  aria-pressed={wakeLock.isActive}
                  aria-label={wakeLock.isActive ? 'Allow screen sleep' : 'Keep screen on while cooking'}
                  title={wakeLock.isActive ? 'Screen kept awake' : 'Keep screen on while cooking'}
                  className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors ${
                    wakeLock.isActive
                      ? 'bg-[#161E29] text-white'
                      : 'text-[#5B6472] hover:bg-[#F7F8FA]'
                  }`}
                >
                  <Sun className="w-5 h-5" />
                </button>
              )}
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  aria-pressed={isFavorite}
                  aria-label={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
                  title={isFavorite ? 'Saved in favourites' : 'Save favourite'}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F7F8FA] transition-colors"
                >
                  <Heart
                    className={`w-5 h-5 ${
                      isFavorite ? 'fill-[#B91C1C] text-[#B91C1C]' : 'text-[#5B6472]'
                    }`}
                  />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F7F8FA]"
                aria-label="Close recipe"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-3">
          {/* Prep Time, Cook Time & Portions */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-3 space-y-2">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-[11px] text-[#5B6472]">Prep time</div>
                <div className="text-xs font-semibold font-mono tabular-nums text-[#161E29] mt-0.5">
                  {recipe.prepTimeApprox}
                </div>
              </div>
              <div className="border-x border-[#E2E8F0] px-2">
                <div className="text-[11px] text-[#5B6472]">Cook time</div>
                <div className="text-xs font-semibold font-mono tabular-nums text-[#161E29] mt-0.5">
                  {cookTimeDisplay}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#5B6472]">Portions</div>
                <div className="text-xs font-semibold text-[#161E29] mt-0.5">
                  {recipe.yieldNote}
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-center gap-x-2 text-[11px] text-[#5B6472]">
              <span>Method: {recipe.cookingMethod}</span>
              {recipe.difficulty && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Difficulty: {recipe.difficulty}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Age: {ageLabel}</span>
            </div>
          </div>

          {/* Exact Ingredients and Quantities */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-[#161E29]">Ingredients &amp; Quantities</h3>
            <div className="rounded-xl bg-[#EEF2F6] px-3 py-2 text-xs text-[#161E29] leading-relaxed">
              <strong>Portion note:</strong>{' '}
              {recipe.yieldClarification || BEIKOSTZEIT_RECIPES_DATASET.recipe_rules.portion_sizes}
            </div>
            {recipe.structuredIngredients && recipe.structuredIngredients.length > 0 ? (
              <ul className="divide-y divide-[#F1F5F9] text-sm">
                {recipe.structuredIngredients.map((ing, i) => (
                  <li
                    key={`${ing.food}-${i}`}
                    className="py-1.5 flex items-center justify-between gap-3"
                  >
                    <span className="text-[#161E29] capitalize">{ing.food}</span>
                    <span className="font-mono tabular-nums font-semibold text-[#161E29] shrink-0">
                      {ing.quantity}
                      {ing.unit ? ` ${ing.unit}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="space-y-1 text-sm text-[#161E29] list-disc list-inside">
                {recipe.ingredients.map((ing, i) => (
                  <li key={i}>{ing}</li>
                ))}
              </ul>
            )}
          </section>

          {/* Step-by-Step Instructions */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2">
            <h3 className="text-sm font-bold text-[#161E29] flex items-center gap-1.5">
              <Utensils className="w-4 h-4 text-[#161E29]" />
              <span>Step-by-step Instructions</span>
            </h3>
            <ol className="space-y-2 text-sm text-[#334155]">
              {recipe.steps.map((step, i) => (
                <li key={i} className="leading-relaxed flex gap-2.5">
                  <span className="font-mono tabular-nums font-bold text-xs text-[#161E29] w-5 shrink-0 pt-0.5">
                    {i + 1}.
                  </span>
                  <span className="flex-1">{step}</span>
                </li>
              ))}
            </ol>
          </section>

          {/* Texture Guidance & Age Development */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2">
            <h3 className="text-sm font-bold text-[#161E29]">Texture Guidance</h3>
            <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
              {recipe.textureInstructions}
            </p>
            <div className="pt-2 border-t border-[#F1F5F9] space-y-1 text-xs text-[#5B6472]">
              <div>
                <strong className="text-[#161E29]">Age suitability ({ageLabel}): </strong>
                {recipe.ageDevelopmentNotes}
              </div>
              {(recipe.category === 'Porridge' ||
                recipe.ingredients.some((i) => i.toLowerCase().includes('milk'))) && (
                <div>
                  <strong className="text-[#161E29]">
                    Milk &amp; liquids ({profile?.mainMilkSource || 'Breast milk'}):{' '}
                  </strong>
                  {getMilkPrepNote(
                    profile,
                    recipe.category === 'Porridge' ? 'porridge' : 'puree'
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Allergens (Always displayed per dataset rule) */}
          <section
            className={`rounded-2xl border p-4 space-y-1.5 ${
              hasAllergen
                ? 'bg-[#FFFBEB] border-[#FDE68A]'
                : 'bg-white border-[#E2E8F0]'
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#161E29]">
              {hasAllergen ? (
                <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#475569] shrink-0" />
              )}
              <span>
                {hasAllergen
                  ? `Allergens: ${explicitAllergens.join(', ')}`
                  : 'Allergens: None intentionally included'}
              </span>
            </div>
            {hasAllergen && (
              <ul className="text-xs text-[#78350F] space-y-0.5 pl-6 list-disc">
                {explicitAllergens.map((a, idx) => (
                  <li key={idx}>{a}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-[#5B6472] leading-relaxed">
              {BEIKOSTZEIT_RECIPES_DATASET.recipe_rules.allergens}
            </p>
          </section>

          {/* Storage & Reheating Guidance */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#161E29] flex items-center gap-1.5">
                <Snowflake className="w-4 h-4 text-[#161E29]" />
                <span>Storage &amp; Reheating</span>
              </h3>
              {recipe.storageDetails?.isDatasetDefault && (
                <span className="text-[11px] text-[#64748B]">General baby food rule</span>
              )}
            </div>

            {recipe.storageDetails ? (
              <div className="space-y-1.5 text-xs text-[#334155]">
                {recipe.storageDetails.fridge && (
                  <div>
                    <strong className="text-[#161E29]">Fridge: </strong>
                    {recipe.storageDetails.fridge}
                  </div>
                )}
                {recipe.storageDetails.freezer && (
                  <div>
                    <strong className="text-[#161E29]">Freezer: </strong>
                    {recipe.storageDetails.freezer}
                  </div>
                )}
                {recipe.storageDetails.reheating && (
                  <div>
                    <strong className="text-[#161E29]">Reheating: </strong>
                    {recipe.storageDetails.reheating}
                  </div>
                )}
                {recipe.storageDetails.leftovers && (
                  <div>
                    <strong className="text-[#161E29]">Leftovers: </strong>
                    {recipe.storageDetails.leftovers}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#334155] leading-relaxed">
                {recipe.storageInstructions}
              </p>
            )}
          </section>

          {/* Source and Recipe Provenance */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2">
            <h3 className="text-sm font-bold text-[#161E29] flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-[#161E29]" />
              <span>Source &amp; Provenance</span>
            </h3>
            <div className="text-xs text-[#334155] space-y-1">
              <div>
                <strong className="text-[#161E29]">Classification: </strong>
                {recipe.isOfficialTemplate
                  ? 'Official recipe template'
                  : 'Practical variation / adaptation'}
              </div>
              {recipe.sourceTypeText && (
                <div>
                  <strong className="text-[#161E29]">Source type: </strong>
                  {recipe.sourceTypeText}
                </div>
              )}
              {recipe.tags && recipe.tags.length > 0 && (
                <div className="text-[11px] text-[#64748B] pt-0.5">
                  Tags: {recipe.tags.map((t) => t.replace(/_/g, ' ')).join(' · ')}
                </div>
              )}
            </div>

            {recipe.sources.length > 0 && (
              <SourceCitationsList
                sources={recipe.sources}
                recommendationType={recipe.recommendationType}
                compact
              />
            )}

            <div className="pt-2 border-t border-[#F1F5F9] flex items-start gap-2 text-[11px] text-[#5B6472]">
              <ShieldCheck className="w-4 h-4 text-[#161E29] shrink-0 mt-0.5" />
              <span>
                No added salt, sugar, or honey before 12 months. Always seat baby upright and supervised, check food temperature, and remove any bones.
              </span>
            </div>
          </section>

          {recipe.isCustom && onDeleteCustomRecipe && (
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#161E29]">Custom Recipe</div>
                <div className="text-[11px] text-[#5B6472]">Remove from your saved recipe library</div>
              </div>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[40px] px-3 rounded-xl border border-[#FECACA] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#FEF2F2] shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCustomRecipe(recipe.id);
                      onClose();
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-xs text-[#5B6472]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Baby's Meal Responses & Quick Notes */}
          {matchingEntries.length > 0 && (
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#161E29]">
                  {profile?.name || 'Baby'}’s Meal Responses &amp; Notes
                </h3>
                {primaryMealEntry && (
                  <span className="text-xs font-mono tabular-nums text-[#5B6472]">
                    {formatGermanDate(primaryMealEntry.date)}
                  </span>
                )}
              </div>

              {primaryMealEntry && onUpdateOutcome && (
                <div className="space-y-2">
                  <div className="bg-[#F7F8FA] border border-[#E2E8F0] rounded-2xl grid grid-cols-4 divide-x divide-[#E2E8F0] overflow-hidden">
                    {RECIPE_PREFERENCE_BUTTONS.map((btn) => {
                      const Icon = btn.icon;
                      const isActive = primaryMealEntry.outcome === btn.value;
                      let activeStyles = 'bg-[#161E29] text-white';
                      if (isActive && btn.value === 'disliked')
                        activeStyles = 'bg-[#475569] text-white';
                      else if (isActive && btn.value === 'refused')
                        activeStyles = 'bg-[#334155] text-white';

                      return (
                        <button
                          key={btn.value}
                          type="button"
                          onClick={() =>
                            onUpdateOutcome(
                              primaryMealEntry.id,
                              isActive ? 'not_offered' : btn.value
                            )
                          }
                          aria-pressed={isActive}
                          aria-label={btn.label}
                          title={btn.label}
                          className={`min-h-[44px] flex items-center justify-center transition-colors ${
                            isActive
                              ? activeStyles
                              : 'text-[#334155] hover:bg-white hover:text-[#161E29]'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </button>
                      );
                    })}
                  </div>

                  <div className="bg-[#F7F8FA] border border-[#E2E8F0] rounded-2xl grid grid-cols-2 divide-x divide-[#E2E8F0] overflow-hidden">
                    {RECIPE_SAFETY_BUTTONS.map((btn) => {
                      const Icon = btn.icon;
                      const isActive = primaryMealEntry.outcome === btn.value;
                      let activeStyles = 'bg-[#161E29] text-white';
                      if (isActive && btn.value === 'gagged')
                        activeStyles = 'bg-[#FEF3C7] text-[#92400E]';
                      else if (isActive && btn.value === 'possible_reaction')
                        activeStyles = 'bg-[#B91C1C] text-white';

                      return (
                        <button
                          key={btn.value}
                          type="button"
                          onClick={() =>
                            onUpdateOutcome(
                              primaryMealEntry.id,
                              isActive ? 'not_offered' : btn.value
                            )
                          }
                          aria-pressed={isActive}
                          className={`min-h-[40px] px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors ${
                            isActive
                              ? activeStyles
                              : 'text-[#334155] hover:bg-white hover:text-[#161E29]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{btn.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {primaryMealEntry && onUpdateNotes && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    isComposingRef.current = false;
                    commitMealNote(mealNoteDraft, true);
                    if (document.activeElement instanceof HTMLElement) {
                      document.activeElement.blur();
                    }
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={mealNoteDraft}
                    onFocus={() => {
                      isFocusedRef.current = true;
                    }}
                    onCompositionStart={() => {
                      isComposingRef.current = true;
                    }}
                    onCompositionEnd={(e) => {
                      isComposingRef.current = false;
                      const val = e.currentTarget.value;
                      setMealNoteDraft(val);
                      commitMealNote(val, false);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMealNoteDraft(val);
                      isDirtyRef.current = true;
                      setMealNoteSaved(false);
                      if (!isComposingRef.current) {
                        commitMealNote(val, false);
                      }
                    }}
                    onBlur={() => {
                      isFocusedRef.current = false;
                      isComposingRef.current = false;
                      if (mealNoteDraft !== savedMealNote || isDirtyRef.current) {
                        commitMealNote(mealNoteDraft, true);
                      }
                    }}
                    placeholder="Quick note for this meal..."
                    aria-label="Meal quick note"
                    className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm text-[#161E29]"
                  />
                  <button
                    type="submit"
                    aria-label="Save note"
                    title="Save note"
                    className={`min-h-[42px] min-w-[42px] px-3 rounded-xl inline-flex items-center justify-center shrink-0 transition-colors ${
                      mealNoteSaved
                        ? 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]'
                        : mealNoteDraft !== savedMealNote
                        ? 'bg-[#161E29] text-white'
                        : 'bg-white text-[#334155] border border-[#CBD5E1] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {mealNoteSaved ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <CornerDownLeft className="w-4 h-4" />
                    )}
                  </button>
                </form>
              )}

              {matchingEntries.some(
                (e) => e.completed || e.outcome !== 'not_offered' || e.notes.trim() !== ''
              ) && (
                <ul className="space-y-1 max-h-36 overflow-y-auto">
                  {matchingEntries
                    .filter(
                      (e) => e.completed || e.outcome !== 'not_offered' || e.notes.trim() !== ''
                    )
                    .map((e) => (
                      <li key={e.id} className="text-xs bg-[#F7F8FA] rounded-xl px-3 py-2">
                        <span className="font-mono tabular-nums font-medium text-[#161E29]">
                          {formatGermanDate(e.date)}
                        </span>
                        <span className="mx-1.5 text-[#5B6472]">·</span>
                        <span className="font-medium text-[#161E29]">
                          {e.outcome !== 'not_offered' ? getOutcomeLabel(e.outcome) : 'Prepared'}
                        </span>
                        {e.notes && <div className="text-[#334155] mt-0.5">{e.notes}</div>}
                      </li>
                    ))}
                </ul>
              )}
            </section>
          )}
        </div>

        {(banner || showSchedule) && (
          <div className="bg-white border-t border-[#E2E8F0] px-5 py-3 space-y-2.5 shrink-0">
            {banner && (
              <div className="rounded-xl bg-[#EEF2F6] border border-[#161E29]/20 px-3.5 py-2.5 text-xs sm:text-sm text-[#161E29] flex items-center justify-between gap-2">
                <span>{banner}</span>
                <button
                  type="button"
                  onClick={() => setBanner(null)}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {showSchedule && (
              <div className="bg-[#F7F8FA] rounded-xl border border-[#E2E8F0] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#161E29]">Schedule Recipe</div>
                  <button
                    type="button"
                    onClick={() => setShowSchedule(false)}
                    className="text-xs font-medium text-[#5B6472] hover:text-[#161E29] px-2 py-1"
                  >
                    Close
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-base sm:text-sm"
                  />
                  <select
                    value={mealSlot}
                    onChange={(e) => setMealSlot(e.target.value as CalendarEntry['mealSlot'])}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-base sm:text-sm"
                  >
                    {MEAL_SLOT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={texture}
                    onChange={(e) => setTexture(e.target.value as TextureOption)}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-base sm:text-sm"
                  >
                    <option value="puree">{TEXTURE_LABELS.puree.short}</option>
                    <option value="mashed">{TEXTURE_LABELS.mashed.short}</option>
                    <option value="finger_food">{TEXTURE_LABELS.finger_food.short}</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onAddToCalendar(recipe, date, texture, mealSlot);
                      setBanner(`Added "${recipe.titleEn}" (${mealSlot}) to ${formatGermanDate(date)}.`);
                      setShowSchedule(false);
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#161E29] text-white text-sm font-semibold"
                  >
                    Confirm &amp; Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSchedule(false)}
                    className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#5B6472]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="bg-white border-t border-[#E2E8F0] px-5 py-3 flex items-center gap-2 shrink-0">
          {onAddIngredientsToList && (
            <button
              type="button"
              onClick={() => {
                const count = onAddIngredientsToList(recipe);
                setBanner(
                  count > 0
                    ? `Added ${count} ingredient${count === 1 ? '' : 's'} to your shopping list.`
                    : 'All recipe ingredients are already on your shopping list.'
                );
              }}
              className="min-h-[48px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white text-[#161E29] text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#F7F8FA] shrink-0"
            >
              <ShoppingBasket className="w-4 h-4 text-[#161E29]" />
              <span>Add to List</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setBanner(null);
              setShowSchedule((v) => !v);
            }}
            className="flex-1 min-h-[48px] rounded-xl bg-[#161E29] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#243041] transition-colors"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Add Recipe to Calendar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
