import {
  CalendarEntry,
  FoodItem,
  FoodTrackingRecord,
  MealReactionOutcome,
  SymptomTag,
  TextureOption,
} from '../types';

export type MealSlot = CalendarEntry['mealSlot'];

export const MEAL_SLOT_OPTIONS: { value: MealSlot; label: string }[] = [
  { value: 'Breakfast', label: 'Breakfast' },
  { value: 'Midday', label: 'Midday' },
  { value: 'Dinner', label: 'Dinner' },
  { value: 'Snack / Taste', label: 'Snack / Taste' },
];

export function normalizeMealSlot(slot: string | undefined): MealSlot {
  if (slot === 'Breakfast') return 'Breakfast';
  if (slot === 'Midday') return 'Midday';
  if (slot === 'Dinner' || slot === 'Evening') return 'Dinner';
  if (slot === 'Snack / Taste' || slot === 'Afternoon') return 'Snack / Taste';
  return 'Midday';
}

export function getMealSlotLabel(slot: string | undefined): string {
  return normalizeMealSlot(slot);
}

export const TEXTURE_LABELS: Record<TextureOption, { label: string; short: string }> = {
  puree: { label: 'Puree (Brei)', short: 'Puree' },
  mashed: { label: 'Mashed / Soft Lumps', short: 'Mashed' },
  finger_food: { label: 'Soft Piece (BLW)', short: 'Piece' },
};

export function normalizeTexture(
  texture: unknown,
  fallback: TextureOption = 'puree'
): TextureOption {
  if (texture === 'puree' || texture === 'mashed' || texture === 'finger_food') {
    return texture;
  }
  return fallback;
}

export function getTextureLabel(texture: unknown): { label: string; short: string } {
  return TEXTURE_LABELS[normalizeTexture(texture)];
}

const VALID_OUTCOMES = new Set<MealReactionOutcome>([
  'not_offered',
  'loved',
  'accepted',
  'disliked',
  'mouthed',
  'refused',
  'gagged',
  'coughed',
  'possible_reaction',
]);

export function normalizeOutcome(
  outcome: unknown,
  fallback: MealReactionOutcome = 'not_offered'
): MealReactionOutcome {
  if (typeof outcome === 'string' && VALID_OUTCOMES.has(outcome as MealReactionOutcome)) {
    return outcome as MealReactionOutcome;
  }
  return fallback;
}

export const OUTCOME_OPTIONS: {
  value: MealReactionOutcome;
  label: string;
  shortLabel: string;
  toneClass: string;
  activeClass: string;
}[] = [
  {
    value: 'loved',
    label: 'Loved it',
    shortLabel: 'Loved it',
    toneClass: 'border-[#E2E8F0] text-[#161E29] bg-white hover:bg-[#F8FAFC]',
    activeClass: 'border-[#161E29] bg-[#161E29] text-white',
  },
  {
    value: 'accepted',
    label: "Didn't mind it",
    shortLabel: "Didn't mind it",
    toneClass: 'border-[#E2E8F0] text-[#161E29] bg-white hover:bg-[#F8FAFC]',
    activeClass: 'border-[#161E29] bg-[#E2E8F0] text-[#161E29]',
  },
  {
    value: 'disliked',
    label: "Didn't like it",
    shortLabel: "Didn't like it",
    toneClass: 'border-[#E2E8F0] text-[#161E29] bg-white hover:bg-[#F8FAFC]',
    activeClass: 'border-[#475569] bg-[#E2E8F0] text-[#1E293B]',
  },
  {
    value: 'mouthed',
    label: 'Sucked / explored (not eaten)',
    shortLabel: 'Sucked',
    toneClass: 'border-[#E2E8F0] text-[#161E29] bg-white hover:bg-[#F8FAFC]',
    activeClass: 'border-[#0369A1] bg-[#E0F2FE] text-[#0C4A6E]',
  },
  {
    value: 'refused',
    label: 'Refused',
    shortLabel: 'Refused',
    toneClass: 'border-[#E2E8F0] text-[#161E29] bg-white hover:bg-[#F8FAFC]',
    activeClass: 'border-[#475569] bg-[#F1F5F9] text-[#334155]',
  },
  {
    value: 'gagged',
    label: 'Gagged',
    shortLabel: 'Gagged',
    toneClass: 'border-[#E2E8F0] text-[#161E29] bg-white hover:bg-[#F8FAFC]',
    activeClass: 'border-[#B45309] bg-[#FEF3C7] text-[#92400E]',
  },
  {
    value: 'coughed',
    label: 'Coughed',
    shortLabel: 'Coughed',
    toneClass: 'border-[#E2E8F0] text-[#161E29] bg-white hover:bg-[#F8FAFC]',
    activeClass: 'border-[#B45309] bg-[#FEF3C7] text-[#92400E]',
  },
  {
    value: 'possible_reaction',
    label: 'Possible reaction',
    shortLabel: 'Reaction',
    toneClass: 'border-[#FECACA] text-[#991B1B] bg-white hover:bg-[#FEF2F2]',
    activeClass: 'border-[#B91C1C] bg-[#B91C1C] text-white',
  },
];

export const SYMPTOM_TAG_OPTIONS: {
  value: SymptomTag;
  label: string;
  category: 'allergic' | 'digestive' | 'oral_motor';
  guidanceNote: string;
}[] = [
  {
    value: 'hives_rash',
    label: 'Hives / raised rash',
    category: 'allergic',
    guidanceNote: 'Raised welts or spreading rash — pause food and contact pediatrician.',
  },
  {
    value: 'mouth_redness',
    label: 'Redness around mouth',
    category: 'digestive',
    guidanceNote: 'Mild fleeting redness around mouth with acidic foods (e.g. tomato/citrus) can be contact irritation without hives.',
  },
  {
    value: 'vomiting_spitup',
    label: 'Vomiting / strong spit-up',
    category: 'allergic',
    guidanceNote: 'Repeated vomiting within hours of eating warrants medical check.',
  },
  {
    value: 'stool_tummy',
    label: 'Tummy / stool change',
    category: 'digestive',
    guidanceNote: 'Note gas, loose stool, or mucus to share with pediatrician if persistent.',
  },
  {
    value: 'swelling',
    label: 'Lip / eye / face swelling',
    category: 'allergic',
    guidanceNote: 'Any facial, lip, tongue, or throat swelling is an urgent medical warning sign.',
  },
  {
    value: 'breathing_wheeze',
    label: 'Wheeze / breathing change',
    category: 'allergic',
    guidanceNote: 'Breathing distress, wheeze, or persistent cough after eating requires immediate 112 emergency help.',
  },
  {
    value: 'gag_reflex',
    label: 'Normal gag reflex',
    category: 'oral_motor',
    guidanceNote: 'Protective tongue push-forward while learning texture; not an allergy symptom.',
  },
  {
    value: 'texture_dislike',
    label: 'Disliked flavor or texture',
    category: 'oral_motor',
    guidanceNote: 'Typical refusal when new—babies often need calm repeat exposures over time.',
  },
];

const VALID_SYMPTOM_TAGS = new Set<SymptomTag>(
  SYMPTOM_TAG_OPTIONS.map((s) => s.value)
);

export function normalizeSymptomTags(tags: unknown): SymptomTag[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<SymptomTag>();
  for (const t of tags) {
    if (typeof t === 'string' && VALID_SYMPTOM_TAGS.has(t as SymptomTag)) {
      seen.add(t as SymptomTag);
    }
  }
  return Array.from(seen);
}

export function getSymptomLabel(tag: SymptomTag): string {
  return SYMPTOM_TAG_OPTIONS.find((s) => s.value === tag)?.label || tag;
}

export function getOutcomeLabel(outcome: MealReactionOutcome): string {
  if (outcome === 'not_offered') return 'Not offered yet';
  return OUTCOME_OPTIONS.find((o) => o.value === outcome)?.label || outcome;
}

export type FoodToleranceStatus =
  | 'not_introduced'
  | 'introduced_once'
  | 'building_tolerance'
  | 'repeatedly_tolerated'
  | 'caution';

export const REPEATED_TOLERANCE_THRESHOLD = 3;

export function summarizeFoodRecord(record?: FoodTrackingRecord) {
  const emptySymptoms: Partial<Record<SymptomTag, number>> = {};

  if (!record || typeof record !== 'object') {
    return {
      introduced: false,
      timesTried: 0,
      toleratedCount: 0,
      mouthedCount: 0,
      dislikedCount: 0,
      repeatedlyTolerated: false,
      toleranceStatus: 'not_introduced' as FoodToleranceStatus,
      toleranceLabel: 'New',
      firstDate: undefined as string | undefined,
      lastDate: undefined as string | undefined,
      latestOutcome: 'not_offered' as MealReactionOutcome,
      refusedCount: 0,
      gagCount: 0,
      coughCount: 0,
      reactionCount: 0,
      symptomCounts: emptySymptoms,
    };
  }

  const rawTrials = Array.isArray(record.trials)
    ? record.trials.filter((t) => Boolean(t && typeof t === 'object'))
    : [];
  const sorted = [...rawTrials].sort((a, b) =>
    String(a.date || '').localeCompare(String(b.date || ''))
  );
  const timesTried = sorted.length;
  const firstDate = sorted[0]?.date || undefined;
  const lastDate = sorted[sorted.length - 1]?.date || undefined;
  const latestOutcome = normalizeOutcome(
    sorted[sorted.length - 1]?.outcome,
    'not_offered'
  );

  const toleratedCount = sorted.filter(
    (t) => t.outcome === 'loved' || t.outcome === 'accepted'
  ).length;
  const mouthedCount = sorted.filter((t) => t.outcome === 'mouthed').length;
  const dislikedCount = sorted.filter((t) => t.outcome === 'disliked').length;
  const refusedCount = sorted.filter((t) => t.outcome === 'refused').length;
  const gagCount = sorted.filter((t) => t.outcome === 'gagged').length;
  const coughCount = sorted.filter((t) => t.outcome === 'coughed').length;
  const reactionCount = sorted.filter((t) => t.outcome === 'possible_reaction').length;

  const symptomCounts: Partial<Record<SymptomTag, number>> = {};
  for (const trial of sorted) {
    if (!Array.isArray(trial.symptoms)) continue;
    for (const sym of trial.symptoms) {
      if (VALID_SYMPTOM_TAGS.has(sym)) {
        symptomCounts[sym] = (symptomCounts[sym] || 0) + 1;
      }
    }
  }

  const introduced = record.introduced || timesTried > 0;
  const effectiveToleratedCount = Math.max(
    toleratedCount,
    reactionCount === 0 && timesTried === 0 && introduced ? record.initialBaselineCount || 1 : 0
  );

  let toleranceStatus: FoodToleranceStatus = 'not_introduced';
  let toleranceLabel = 'New';

  if (reactionCount > 0) {
    toleranceStatus = 'caution';
    toleranceLabel = `Tried ${Math.max(1, timesTried)}× · Caution (${reactionCount}× reaction)`;
  } else if (effectiveToleratedCount >= REPEATED_TOLERANCE_THRESHOLD) {
    toleranceStatus = 'repeatedly_tolerated';
    toleranceLabel = `Tried ${effectiveToleratedCount}× · Repeatedly tolerated`;
  } else if (effectiveToleratedCount === 2) {
    toleranceStatus = 'building_tolerance';
    toleranceLabel = 'Tried 2× · Tolerated';
  } else if (introduced || timesTried > 0) {
    toleranceStatus = 'introduced_once';
    toleranceLabel =
      effectiveToleratedCount === 1
        ? 'Tried 1×'
        : dislikedCount > 0
        ? `Tried ${timesTried}× (didn't like)`
        : mouthedCount > 0
        ? `Tried ${timesTried}× (sucked/explored)`
        : refusedCount > 0
        ? `Tried ${timesTried}× (refused)`
        : `Tried ${timesTried}×`;
  }

  return {
    introduced,
    timesTried,
    toleratedCount: effectiveToleratedCount,
    mouthedCount,
    dislikedCount,
    repeatedlyTolerated: toleranceStatus === 'repeatedly_tolerated',
    toleranceStatus,
    toleranceLabel,
    firstDate,
    lastDate,
    latestOutcome,
    refusedCount,
    gagCount,
    coughCount,
    reactionCount,
    symptomCounts,
  };
}

/**
 * Formats multiple selected foods into a natural combined meal/recipe title
 * based on texture (e.g. "Carrot & zucchini puree", "Mashed carrot & zucchini",
 * "Carrot & zucchini pieces").
 */
export function formatCombinedMealTitle(
  foodIds: string[],
  allFoods: FoodItem[],
  texture: TextureOption = 'puree'
): string {
  const uniqueIds = Array.from(new Set(foodIds.filter(Boolean)));
  const foodById = new Map(allFoods.map((f) => [f.id, f]));
  const names = uniqueIds
    .map((id) => foodById.get(id)?.nameEn)
    .filter((n): n is string => Boolean(n));

  if (names.length === 0) return '';
  if (names.length === 1) return names[0];

  const clean = (n: string) => n.replace(/\s*\([^)]*\)/g, '').trim();
  const formatted = names.map((raw, idx) => {
    const c = clean(raw);
    return idx === 0 ? c : c.charAt(0).toLowerCase() + c.slice(1);
  });

  const joined =
    formatted.length === 2
      ? `${formatted[0]} & ${formatted[1]}`
      : `${formatted.slice(0, -1).join(', ')} & ${formatted[formatted.length - 1]}`;

  if (texture === 'puree') return `${joined} puree`;
  if (texture === 'mashed') return `${joined} mash`;
  return `${joined} pieces`;
}

