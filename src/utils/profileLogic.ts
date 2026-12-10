import {
  BabyProfile,
  FoodItem,
  FoodTrackingRecord,
  RecipeItem,
  TextureOption,
} from '../types';
import { calculateBabyAge } from './dateUtils';
import { summarizeFoodRecord } from './labels';

export type MilkSourceOption =
  | 'Breast milk'
  | 'Infant formula'
  | 'Mixed (breast milk & formula)';

export type FeedingApproachOption =
  | 'Combined (Purees + BLW)'
  | 'Spoon-fed purees'
  | 'Baby-Led Weaning (BLW)';

export type FeedingGoalOption =
  | 'Gradually introduce foods'
  | 'Boost iron intake'
  | 'Early allergen introduction'
  | 'Increase variety & textures';

export const MILK_SOURCE_OPTIONS: {
  value: MilkSourceOption;
  label: string;
  effectHint: string;
}[] = [
  {
    value: 'Breast milk',
    label: 'Breast milk',
    effectHint: 'Porridge & puree liquid tips use expressed breast milk (never boiled).',
  },
  {
    value: 'Infant formula',
    label: 'Infant formula',
    effectHint: 'Porridge & puree liquid tips use prepared warm infant formula.',
  },
  {
    value: 'Mixed (breast milk & formula)',
    label: 'Mixed',
    effectHint: 'Adapts milk & liquid prep tips for both nursing and formula.',
  },
];

export const FEEDING_APPROACH_OPTIONS: {
  value: FeedingApproachOption;
  label: string;
  shortLabel: string;
  effectHint: string;
}[] = [
  {
    value: 'Combined (Purees + BLW)',
    label: 'Combined (Purees + BLW)',
    shortLabel: 'Purees + BLW',
    effectHint: 'Alternates smooth purees, mashed foods, and soft finger foods.',
  },
  {
    value: 'Spoon-fed purees',
    label: 'Spoon-fed purees',
    shortLabel: 'Spoon-fed purees',
    effectHint: 'Defaults new meals and auto-plan textures to Puree.',
  },
  {
    value: 'Baby-Led Weaning (BLW)',
    label: 'Baby-Led Weaning (BLW)',
    shortLabel: 'Baby-Led (BLW)',
    effectHint: 'Defaults suitable meals to soft finger-food pieces and highlights BLW prep.',
  },
];

export const FEEDING_GOAL_OPTIONS: {
  value: FeedingGoalOption;
  label: string;
  effectHint: string;
}[] = [
  {
    value: 'Gradually introduce foods',
    label: 'Gradually introduce foods',
    effectHint: 'Follows classic mild German Beikost progression (vegetables -> potato -> meat).',
  },
  {
    value: 'Boost iron intake',
    label: 'Boost iron intake',
    effectHint: 'Prioritizes iron-rich meats, oats, millet, and schedules iron earlier.',
  },
  {
    value: 'Early allergen introduction',
    label: 'Early allergen introduction',
    effectHint: 'Surfaces unintroduced common allergens first and weaves them into Phase 1/2.',
  },
  {
    value: 'Increase variety & textures',
    label: 'Increase variety & textures',
    effectHint: 'Surfaces untried foods first and rotates broader vegetables and textures.',
  },
];

export function normalizeMilkSource(raw?: string): MilkSourceOption {
  const s = (raw || '').toLowerCase();
  if (s.includes('mix') || (s.includes('breast') && s.includes('formula'))) {
    return 'Mixed (breast milk & formula)';
  }
  if (s.includes('formula')) {
    return 'Infant formula';
  }
  return 'Breast milk';
}

export function normalizeFeedingApproach(raw?: string): FeedingApproachOption {
  const s = (raw || '').toLowerCase();
  if (
    s.includes('blw') &&
    (s.includes('comb') || s.includes('puree') || s.includes('spoon'))
  ) {
    return 'Combined (Purees + BLW)';
  }
  if (s.includes('baby-led') || s.includes('blw') || s.includes('finger')) {
    return 'Baby-Led Weaning (BLW)';
  }
  if (s.includes('spoon') || s.includes('puree')) {
    return 'Spoon-fed purees';
  }
  return 'Combined (Purees + BLW)';
}

export function normalizeFeedingGoal(raw?: string): FeedingGoalOption {
  const s = (raw || '').toLowerCase();
  if (s.includes('iron')) return 'Boost iron intake';
  if (s.includes('allergen')) return 'Early allergen introduction';
  if (s.includes('variety') || s.includes('texture')) {
    return 'Increase variety & textures';
  }
  return 'Gradually introduce foods';
}

export function getDefaultTextureForProfile(
  profile?: Partial<BabyProfile>,
  suitableTextures?: TextureOption[],
  fallback: TextureOption = 'puree',
  variationSeed?: number
): TextureOption {
  const approach = normalizeFeedingApproach(profile?.feedingApproach);
  const goal = normalizeFeedingGoal(profile?.goal);
  const canUse = (tex: TextureOption) =>
    !suitableTextures || suitableTextures.length === 0 || suitableTextures.includes(tex);

  if (approach === 'Spoon-fed purees') {
    if (canUse('puree')) return 'puree';
    if (canUse('mashed')) return 'mashed';
    return fallback;
  }

  if (approach === 'Baby-Led Weaning (BLW)') {
    if (canUse('finger_food')) return 'finger_food';
    if (canUse('mashed')) return 'mashed';
    if (canUse('puree')) return 'puree';
    return fallback;
  }

  if (typeof variationSeed === 'number') {
    if (goal === 'Increase variety & textures') {
      const cycle: TextureOption[] = ['mashed', 'finger_food', 'puree'];
      const pick = cycle[Math.abs(variationSeed) % cycle.length];
      if (canUse(pick)) return pick;
    } else {
      const cycle: TextureOption[] = ['puree', 'puree', 'finger_food', 'mashed'];
      const pick = cycle[Math.abs(variationSeed) % cycle.length];
      if (canUse(pick)) return pick;
    }
  }

  if (goal === 'Increase variety & textures' && canUse('mashed')) {
    return 'mashed';
  }
  return canUse(fallback) ? fallback : suitableTextures?.[0] || 'puree';
}

export function getMilkPrepNote(
  profile?: Partial<BabyProfile>,
  context: 'general' | 'porridge' | 'puree' = 'general'
): string {
  const source = normalizeMilkSource(profile?.mainMilkSource);

  if (context === 'porridge') {
    if (source === 'Infant formula') {
      return 'Use freshly prepared infant formula stirred in after cooking cools slightly, or pasteurized 3.5% whole cow’s milk briefly cooked for evening Milch-Getreide-Brei.';
    }
    if (source === 'Mixed (breast milk & formula)') {
      return 'Keep nursing and formula on demand. Stir expressed breast milk or prepared formula into warm porridge after cooking (never boil), or use 3.5% whole cow’s milk cooked for evening porridge.';
    }
    return 'Keep breastfeeding on demand. For evening Milch-Getreide-Brei, cook with 3.5% whole cow’s milk or stir expressed breast milk in after cooking cools slightly (never boil breast milk).';
  }

  if (context === 'puree') {
    if (source === 'Infant formula') {
      return 'Thin with warm steaming water or freshly prepared infant formula (stirred in after cooking, never boiled).';
    }
    if (source === 'Mixed (breast milk & formula)') {
      return 'Thin with warm steaming water, expressed breast milk, or prepared formula stirred in after cooling slightly.';
    }
    return 'Thin with warm steaming water or expressed breast milk stirred in after cooking cools slightly (never boil breast milk).';
  }

  if (source === 'Infant formula') {
    return 'Continue infant formula feeds on demand alongside complementary meals started between the beginning of the 5th and 7th month per readiness cues.';
  }
  if (source === 'Mixed (breast milk & formula)') {
    return 'Continue breast milk and infant formula feeds on demand alongside complementary meals started between the beginning of the 5th and 7th month per readiness cues.';
  }
  return 'Breastfeed on demand alongside complementary meals started between the beginning of the 5th and 7th month per readiness cues.';
}

export function getFeedingApproachNote(profile?: Partial<BabyProfile>): string {
  const approach = normalizeFeedingApproach(profile?.feedingApproach);
  if (approach === 'Baby-Led Weaning (BLW)') {
    return 'BLW mode: Soft finger-width pieces are prioritized first whenever safely prepared; always pass the thumb-and-forefinger squish test.';
  }
  if (approach === 'Spoon-fed purees') {
    return 'Puree mode: Meals default to smooth purees, while fork-mashed or soft textures can be introduced whenever chewing readiness appears.';
  }
  return 'Combined mode: Blends smooth spoon-fed purees, fork-mashed foods, and soft baby-led finger foods guided by your baby’s oral-motor readiness.';
}

export function getGoalBadgeText(
  food: FoodItem,
  record: FoodTrackingRecord | undefined,
  profile?: Partial<BabyProfile>
): string | null {
  const goal = normalizeFeedingGoal(profile?.goal);
  const summary = summarizeFoodRecord(record);

  if (goal === 'Boost iron intake' && food.isGoodIronSource) {
    return 'Iron focus';
  }
  if (goal === 'Early allergen introduction' && food.isCommonAllergen && !summary.introduced) {
    return 'Allergen focus';
  }
  if (goal === 'Increase variety & textures' && !summary.introduced) {
    return 'New to try';
  }
  return null;
}

export function isFoodGoalMatch(
  food: FoodItem,
  record: FoodTrackingRecord | undefined,
  profile?: Partial<BabyProfile>
): boolean {
  const goal = normalizeFeedingGoal(profile?.goal);
  const summary = summarizeFoodRecord(record);

  if (goal === 'Boost iron intake') return food.isGoodIronSource;
  if (goal === 'Early allergen introduction') return food.isCommonAllergen && !summary.introduced;
  if (goal === 'Increase variety & textures') return !summary.introduced;
  return food.category === 'Vegetables' || food.isGoodIronSource;
}

export function sortFoodsForProfile(
  foods: FoodItem[],
  foodTracking: Record<string, FoodTrackingRecord>,
  profile?: Partial<BabyProfile>
): FoodItem[] {
  const goal = normalizeFeedingGoal(profile?.goal);
  const approach = normalizeFeedingApproach(profile?.feedingApproach);

  const scoreFood = (food: FoodItem): number => {
    const summary = summarizeFoodRecord(foodTracking[food.id]);
    let score = 0;

    if (goal === 'Boost iron intake') {
      if (food.isGoodIronSource) score += 20;
      if (!summary.introduced && food.isGoodIronSource) score += 5;
    } else if (goal === 'Early allergen introduction') {
      if (food.isCommonAllergen && !summary.introduced) score += 25;
      else if (food.isCommonAllergen) score += 10;
    } else if (goal === 'Increase variety & textures') {
      if (!summary.introduced) score += 20;
    } else {
      if (food.category === 'Vegetables') score += 8;
      if (food.isGoodIronSource) score += 4;
    }

    if (approach === 'Baby-Led Weaning (BLW)' && food.suitableTextures.includes('finger_food')) {
      score += 3;
    }

    return score;
  };

  return [...foods].sort((a, b) => scoreFood(b) - scoreFood(a));
}

export function isRecipeGoalMatch(
  recipe: RecipeItem,
  profile?: Partial<BabyProfile>
): boolean {
  const goal = normalizeFeedingGoal(profile?.goal);
  if (goal === 'Boost iron intake') return recipe.category === 'Iron-Rich';
  if (goal === 'Early allergen introduction') {
    return (
      recipe.id === 'recipe_milk_cereal_porridge' ||
      recipe.allergenWarnings.some((w) => !w.toLowerCase().includes('no common'))
    );
  }
  if (goal === 'Increase variety & textures') {
    return recipe.defaultTexture !== 'puree' || recipe.foodIds.length >= 2;
  }
  return recipe.category === 'Vegetable';
}

export function sortRecipesForProfile(
  recipes: RecipeItem[],
  profile?: Partial<BabyProfile>
): RecipeItem[] {
  return [...recipes].sort((a, b) => {
    const aMatch = isRecipeGoalMatch(a, profile) ? 1 : 0;
    const bMatch = isRecipeGoalMatch(b, profile) ? 1 : 0;
    return bMatch - aMatch;
  });
}

export function getGoalShortCue(profile?: Partial<BabyProfile>): string {
  const goal = normalizeFeedingGoal(profile?.goal);
  if (goal === 'Boost iron intake') return 'Iron-rich foods highlighted first';
  if (goal === 'Early allergen introduction') return 'Untried allergens surfaced first';
  if (goal === 'Increase variety & textures') return 'Untried foods & varied textures first';
  return 'Classic German progression';
}

export interface AgeTransitionStage {
  stageId: 'pre_readiness' | 'beikost_start_readiness' | 'responsive_textures' | 'family_table_transition';
  ageMonths: number;
  ageLabelEn: string;
  stageTitle: string;
  textureFocus: string;
  practicalTip: string;
  nextMilestoneHint: string;
}

/**
 * German recommendations (Netzwerk Gesund ins Leben / DGE / BZfE):
 * Complementary feeding begins between the beginning of the 5th month and the
 * beginning of the 7th month depending on developmental readiness signs (Beikostreifezeichen).
 * Texture progression responds to the baby's development — babies do NOT have to
 * wait until 7 months to try fork-mashed or safely soft-textured foods.
 */
export function getAgeTransitionGuidance(
  dateOfBirth: string,
  targetDate: string,
  profile?: Partial<BabyProfile>
): AgeTransitionStage {
  const age = calculateBabyAge(dateOfBirth, targetDate);
  const approach = normalizeFeedingApproach(profile?.feedingApproach);
  const months = age.isBeforeBirth ? 0 : age.months;

  if (months < 4) {
    return {
      stageId: 'pre_readiness',
      ageMonths: months,
      ageLabelEn: age.shortLabel,
      stageTitle: 'Milk Feeds & Watching Readiness Cues (< 5th month)',
      textureFocus:
        'Exclusive breast milk or infant formula before the beginning of the 5th month.',
      practicalTip:
        'Watch for Beikostreifezeichen ahead of starting: stable head control, sitting upright with light support, fading tongue-thrust reflex, and reaching for food.',
      nextMilestoneHint:
        'Complementary feeding starts between the beginning of the 5th and 7th month once readiness signs appear.',
    };
  }

  if (months < 7) {
    return {
      stageId: 'beikost_start_readiness',
      ageMonths: months,
      ageLabelEn: age.shortLabel,
      stageTitle: 'Starting Beikost (5th–7th Month Window · Readiness-Led)',
      textureFocus:
        approach === 'Baby-Led Weaning (BLW)'
          ? 'Very soft, graspable finger-length pieces (thumb-and-forefinger squish test) or soft mashed tastes when showing readiness cues'
          : 'Smooth purees, fork-mashed textures, or soft squish-tested pieces—you do not need to wait until 7 months for soft/mashed textures if baby is ready',
      practicalTip:
        'Start calmly with a few tastes alongside milk feeds. Build toward iron-rich midday vegetables, potato, and well-cooked meat/fish with fresh rapeseed oil (Rapsöl), following hunger and fullness cues.',
      nextMilestoneHint:
        'Follow oral-motor readiness rather than fixed age brackets: move from smooth to mashed or soft finger foods whenever baby handles textures comfortably.',
    };
  }

  if (months < 10) {
    return {
      stageId: 'responsive_textures',
      ageMonths: months,
      ageLabelEn: age.shortLabel,
      stageTitle: 'Expanding Meals & Oral-Motor Progression',
      textureFocus:
        approach === 'Spoon-fed purees'
          ? 'Responsively progress from smooth puree to fork-mashed lumps (feinstückig) and soft self-feeding bites as chewing skills grow'
          : 'Variety of fork-mashed foods, shredded/minced meats, and soft bite-sized BLW pieces tailored to pincer grasp and chewing',
      practicalTip:
        'Include daily iron sources (heme iron in meat/fish or oats/millet paired with vitamin C), keep tolerated allergens in regular rotation, and offer open-cup water sips with meals.',
      nextMilestoneHint:
        'Towards 10–12 months, transition smoothly into shared unsalted family meals (Familientisch).',
    };
  }

  return {
    stageId: 'family_table_transition',
    ageMonths: months,
    ageLabelEn: age.shortLabel,
    stageTitle: 'Family Table Transition (Towards Familientisch)',
    textureFocus:
      'Soft bite-sized family table portions (Familientisch) & self-feeding skills',
    practicalTip:
      'Cook shared meals without salt, set aside your baby’s soft portion before seasoning for adults, and continue avoiding honey (<12 months), raw animal foods, and whole nuts/grapes.',
    nextMilestoneHint:
      months >= 12
        ? 'From 12+ months, baby can share regular balanced family meals (still cut round/hard choking hazards safely).'
        : 'Continue keeping tolerated common allergens in weekly rotation in baby-safe soft forms.',
  };
}
