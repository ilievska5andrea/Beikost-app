import {
  getFoodCombinationKey,
  getRecipeById,
  RECIPE_BY_FOOD_KEY,
} from '../data/recipes';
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
  getAllergenRotationStatus,
  getAllergensOnDate,
  getDaysBetween,
  getEntryFoodIds,
} from './allergenUtils';
import { addDays } from './dateUtils';
import { summarizeFoodRecord } from './labels';
import {
  getDefaultTextureForProfile,
  normalizeFeedingGoal,
} from './profileLogic';

export interface IronNutrientSummary {
  weekRangeLabel: string;
  completedMealsLast7Days: number;
  hemeIronMealsLast7Days: number;
  plantIronMealsLast7Days: number;
  totalIronRichMealsLast7Days: number;
  vitaminCPairingsLast7Days: number;
  oilOrFatMealsLast7Days: number;
  seaFishMealsLast7Days: number;
  untriedHemeIronFoods: FoodItem[];
  untriedPlantIronFoods: FoodItem[];
  ironGuidanceNote: string;
}

const VITAMIN_C_FOOD_IDS = new Set([
  'apple',
  'pear',
  'bell_pepper',
  'broccoli',
  'sweet_potato',
  'potato',
  'strawberry',
  'raspberry',
  'kiwi',
  'orange',
  'mandarin',
  'mango',
  'papaya',
  'tomato',
  'cauliflower',
  'kohlrabi',
]);

const NUTRIENT_VEG_PROFILES: {
  id: string;
  rationale: string;
  prepHint: string;
}[] = [
  {
    id: 'broccoli',
    rationale:
      "Suggested because broccoli hasn't appeared in recent meals and is rich in vitamin C, vitamin K, folate, and fiber that support immunity and iron absorption.",
    prepHint:
      'Steam small broccoli florets and peeled potato until the thickest stem squashes effortlessly, then mash or blend with ~1 tsp rapeseed oil.',
  },
  {
    id: 'sweet_potato',
    rationale:
      "Suggested because sweet potato hasn't appeared recently and delivers beta-carotene (vitamin A), potassium, and gentle natural energy.",
    prepHint:
      'Steam or simmer peeled sweet potato cubes until fork-tender, mash or blend smoothly, and stir in ~1 tsp rapeseed oil.',
  },
  {
    id: 'spinach',
    rationale:
      'Suggested because spinach adds fresh green variety rich in folate, plant iron, beta-carotene, and vitamin C when served freshly cooked.',
    prepHint:
      'Wash baby spinach thoroughly, cook briefly with potato, discard excess water, chop or puree finely with rapeseed oil, and serve fresh without prolonged reheating.',
  },
  {
    id: 'pumpkin',
    rationale:
      'Suggested because pumpkin supplies beta-carotene, vitamin E, and gentle fiber for warm, mild vegetable variety.',
    prepHint:
      'Remove seeds and peel as needed, steam pumpkin with potato until completely soft, mash or blend, and stir in ~1 tsp rapeseed oil.',
  },
  {
    id: 'parsnip',
    rationale:
      'Suggested because parsnip brings mild natural sweetness along with potassium, folate, and soluble fiber.',
    prepHint:
      'Peel and dice parsnip and potato evenly, simmer or steam until fork-tender, then mash or puree with ~1 tsp rapeseed oil.',
  },
  {
    id: 'peas',
    rationale:
      'Suggested because green peas offer plant protein, vitamin C, B vitamins, and fiber to diversify recent vegetables.',
    prepHint:
      'Steam tender peas and potato until effortlessly squishable, then blend or mash thoroughly (pressing skins if needed) with rapeseed oil.',
  },
  {
    id: 'cauliflower',
    rationale:
      'Suggested because cauliflower adds mild cruciferous variety rich in vitamin C, folate, and choline for early development.',
    prepHint:
      'Steam small cauliflower florets with potato until completely soft, mash or puree smoothly, and finish with ~1 tsp rapeseed oil.',
  },
  {
    id: 'zucchini',
    rationale:
      'Suggested because zucchini is gentle on digestion while supplying potassium, vitamin C, and light vegetable variety.',
    prepHint:
      'Steam chopped zucchini and potato until very soft, drain excess liquid if watery, blend or mash, and stir in rapeseed oil.',
  },
  {
    id: 'carrot',
    rationale:
      'Suggested because carrot is rich in beta-carotene (vitamin A) and pairs naturally with rapeseed oil for fat-soluble vitamin uptake.',
    prepHint:
      'Steam peeled carrot coins and potato until completely soft, puree or mash finely, and stir in ~1 tsp rapeseed oil.',
  },
];

function computeDateHash(iso: string): number {
  let hash = 0;
  for (let i = 0; i < iso.length; i += 1) {
    hash = (hash * 31 + iso.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function analyzeIronAndNutrients(
  allFoods: FoodItem[],
  foodTracking: Record<string, FoodTrackingRecord>,
  calendarEntries: CalendarEntry[],
  todayIso: string,
  customRecipes?: RecipeItem[]
): IronNutrientSummary {
  const windowStart = addDays(todayIso, -6);
  const recentCompleted = calendarEntries.filter(
    (e) =>
      !e.skipped &&
      (e.completed || e.outcome === 'loved' || e.outcome === 'accepted') &&
      e.outcome !== 'possible_reaction' &&
      e.date >= windowStart &&
      e.date <= todayIso
  );

  const foodById = new Map(allFoods.map((f) => [f.id, f]));
  let hemeIronMealsLast7Days = 0;
  let plantIronMealsLast7Days = 0;
  let totalIronRichMealsLast7Days = 0;
  let vitaminCPairingsLast7Days = 0;
  let oilOrFatMealsLast7Days = 0;
  let seaFishMealsLast7Days = 0;

  for (const entry of recentCompleted) {
    const ids = getEntryFoodIds(entry, customRecipes);
    const foods = ids
      .map((id) => foodById.get(id))
      .filter((f): f is FoodItem => !!f);
    const recipe = getRecipeById(entry.recipeId, customRecipes);

    const hasHeme = foods.some(
      (f) => (f.category === 'Meat' || f.category === 'Fish') && f.isGoodIronSource
    );
    const hasPlantIron = foods.some(
      (f) => f.isGoodIronSource && f.category !== 'Meat' && f.category !== 'Fish'
    );
    const hasVitC = foods.some(
      (f) => VITAMIN_C_FOOD_IDS.has(f.id) || f.category === 'Fruits'
    );
    const hasFish = foods.some((f) => f.category === 'Fish');
    const hasFat =
      foods.some(
        (f) =>
          f.id === 'rapeseed_oil' ||
          f.id === 'olive_oil' ||
          f.id === 'avocado' ||
          f.category === 'Dairy'
      ) ||
      Boolean(recipe && recipe.ingredients.some((i) => i.toLowerCase().includes('oil'))) ||
      entry.mealSlot === 'Midday';

    if (hasHeme) hemeIronMealsLast7Days += 1;
    if (hasPlantIron) plantIronMealsLast7Days += 1;
    if (hasHeme || hasPlantIron) totalIronRichMealsLast7Days += 1;
    if (hasVitC) vitaminCPairingsLast7Days += 1;
    if (hasFish) seaFishMealsLast7Days += 1;
    if (hasFat) oilOrFatMealsLast7Days += 1;
  }

  const untriedHemeIronFoods = allFoods.filter(
    (f) =>
      f.category === 'Meat' &&
      f.isGoodIronSource &&
      !summarizeFoodRecord(foodTracking[f.id]).introduced
  );

  const untriedPlantIronFoods = allFoods.filter(
    (f) =>
      f.isGoodIronSource &&
      f.category !== 'Meat' &&
      f.category !== 'Fish' &&
      !summarizeFoodRecord(foodTracking[f.id]).introduced
  );

  let ironGuidanceNote =
    'Offer iron-rich midday foods (meat or fortified/wholegrain oats & millet + vitamin C fruit) daily as complementary meals build up.';
  if (hemeIronMealsLast7Days === 0 && totalIronRichMealsLast7Days === 0) {
    ironGuidanceNote =
      'No iron-rich meal recorded in the past 7 days. Next step: pair well-cooked beef, chicken, oats, or millet with a familiar tolerated vegetable.';
  } else if (hemeIronMealsLast7Days === 0 && plantIronMealsLast7Days > 0) {
    ironGuidanceNote =
      'Plant iron meals logged this week—pair them with vitamin-C fruit/vegetables and avoid dairy right alongside plant iron for better absorption.';
  } else if (seaFishMealsLast7Days === 0) {
    ironGuidanceNote =
      'Iron intake is active this week; consider including boneless fatty sea fish (like salmon) 1–2× weekly once introduced.';
  }

  return {
    weekRangeLabel: 'Past 7 days',
    completedMealsLast7Days: recentCompleted.length,
    hemeIronMealsLast7Days,
    plantIronMealsLast7Days,
    totalIronRichMealsLast7Days,
    vitaminCPairingsLast7Days,
    oilOrFatMealsLast7Days,
    seaFishMealsLast7Days,
    untriedHemeIronFoods,
    untriedPlantIronFoods,
    ironGuidanceNote,
  };
}

export function findMatchingRecipeForFoods(
  foodIds: string[],
  customRecipes?: RecipeItem[]
) {
  const key = getFoodCombinationKey(foodIds);
  if (!key) return undefined;
  if (customRecipes && customRecipes.length > 0) {
    const customMatch = customRecipes.find(
      (r) => getFoodCombinationKey(r.foodIds) === key
    );
    if (customMatch) return customMatch;
  }
  return RECIPE_BY_FOOD_KEY.get(key);
}

export interface NextMealRecommendation {
  id: string;
  priorityTag: string;
  title: string;
  foodIds: string[];
  recipeId?: string;
  recommendedSlot: CalendarEntry['mealSlot'];
  recommendedTexture: TextureOption;
  rationale: string;
  prepSummary: string;
}

export interface ProgressionSnapshot {
  repeatedlyToleratedFoods: { food: FoodItem; count: number }[];
  newlyIntroducedFoods: { food: FoodItem; count: number }[];
  cautionFoods: { food: FoodItem; count: number }[];
  keyUntriedStaples: FoodItem[];
  recommendations: NextMealRecommendation[];
}

interface CandidateRecommendation {
  weight: number;
  rec: NextMealRecommendation;
}

export function generateProgressionRecommendations(
  allFoods: FoodItem[],
  foodTracking: Record<string, FoodTrackingRecord>,
  allergenTracking: Record<string, AllergenTracking>,
  pediatricianAdvice: PediatricianAdvice,
  profile: BabyProfile,
  todayIso: string,
  options?: {
    targetDate?: string;
    calendarEntries?: CalendarEntry[];
    customRecipes?: RecipeItem[];
  }
): ProgressionSnapshot {
  const goal = normalizeFeedingGoal(profile.goal);
  const byId = new Map(allFoods.map((f) => [f.id, f]));
  const targetDate = options?.targetDate || todayIso;
  const calendarEntries = options?.calendarEntries || [];
  const customRecipes = options?.customRecipes;

  const prevDay = addDays(targetDate, -1);
  const weekStart = addDays(targetDate, -6);
  const recent5Start = addDays(targetDate, -4);

  const prevDayFoodIds = new Set<string>();
  const targetDateFoodIds = new Set<string>();
  const recent5DaysFoodIds = new Set<string>();
  const lastOfferedDateByFood = new Map<string, string>();

  const recordOfferedDate = (foodId: string, iso: string) => {
    if (iso > targetDate) return;
    const prev = lastOfferedDateByFood.get(foodId);
    if (!prev || iso > prev) {
      lastOfferedDateByFood.set(foodId, iso);
    }
  };

  for (const [fId, rec] of Object.entries(foodTracking)) {
    for (const trial of rec.trials) {
      if (trial.outcome !== 'not_offered' && trial.outcome !== 'possible_reaction') {
        recordOfferedDate(fId, trial.date);
        if (trial.date >= recent5Start && trial.date <= targetDate) {
          recent5DaysFoodIds.add(fId);
        }
      }
    }
  }

  let completedFishLast7Days = 0;
  let plannedOrCompletedFishLast7Days = 0;
  let completedMeatLast7Days = 0;
  let plannedOrCompletedMeatLast7Days = 0;

  for (const entry of calendarEntries) {
    if (entry.skipped) continue;
    const ids = getEntryFoodIds(entry, customRecipes);
    const isCompletedSuccess =
      (entry.completed || entry.outcome === 'loved' || entry.outcome === 'accepted') &&
      entry.outcome !== 'possible_reaction';

    if (entry.date === prevDay) {
      for (const id of ids) prevDayFoodIds.add(id);
    }
    if (entry.date === targetDate) {
      for (const id of ids) targetDateFoodIds.add(id);
    }
    if (entry.date >= recent5Start && entry.date <= targetDate) {
      for (const id of ids) recent5DaysFoodIds.add(id);
    }
    if (isCompletedSuccess) {
      for (const id of ids) recordOfferedDate(id, entry.date);
    }

    if (entry.date >= weekStart && entry.date <= targetDate) {
      const hasFish = ids.some((id) => byId.get(id)?.category === 'Fish');
      const hasMeat = ids.some((id) => byId.get(id)?.category === 'Meat');
      if (hasFish) {
        plannedOrCompletedFishLast7Days += 1;
        if (isCompletedSuccess) completedFishLast7Days += 1;
      }
      if (hasMeat) {
        plannedOrCompletedMeatLast7Days += 1;
        if (isCompletedSuccess) completedMeatLast7Days += 1;
      }
    }
  }

  const weekSummary = analyzeIronAndNutrients(
    allFoods,
    foodTracking,
    calendarEntries,
    targetDate,
    customRecipes
  );

  const repeatedlyToleratedFoods: { food: FoodItem; count: number }[] = [];
  const newlyIntroducedFoods: { food: FoodItem; count: number }[] = [];
  const cautionFoods: { food: FoodItem; count: number }[] = [];

  for (const food of allFoods) {
    const sum = summarizeFoodRecord(foodTracking[food.id]);
    if (sum.toleranceStatus === 'caution') {
      cautionFoods.push({ food, count: sum.timesTried });
    } else if (sum.toleranceStatus === 'repeatedly_tolerated') {
      repeatedlyToleratedFoods.push({ food, count: sum.toleratedCount });
    } else if (sum.introduced) {
      newlyIntroducedFoods.push({ food, count: Math.max(1, sum.toleratedCount) });
    }
  }

  repeatedlyToleratedFoods.sort((a, b) => b.count - a.count);
  newlyIntroducedFoods.sort((a, b) => b.count - a.count);

  const isCaution = (id: string) =>
    summarizeFoodRecord(foodTracking[id]).toleranceStatus === 'caution';
  const isIntroduced = (id: string) =>
    summarizeFoodRecord(foodTracking[id]).introduced;

  const priorityStapleIds = ['potato', 'beef', 'chicken', 'oats', 'millet', 'salmon', 'egg', 'pear'];
  const keyUntriedStaples = priorityStapleIds
    .map((id) => byId.get(id))
    .filter((f): f is FoodItem => Boolean(f && !isIntroduced(f.id) && !isCaution(f.id)));

  // Pick baby's safe veg & fruit anchors (avoiding yesterday & targetDate duplicates where possible)
  const toleratedVegs = [
    ...repeatedlyToleratedFoods.filter((x) => x.food.category === 'Vegetables'),
    ...newlyIntroducedFoods.filter((x) => x.food.category === 'Vegetables'),
  ];
  const safeVegAnchor =
    toleratedVegs.find(
      (x) => !targetDateFoodIds.has(x.food.id) && !prevDayFoodIds.has(x.food.id)
    )?.food ||
    toleratedVegs.find((x) => !targetDateFoodIds.has(x.food.id))?.food ||
    toleratedVegs[0]?.food ||
    byId.get('carrot');

  const toleratedFruits = [
    ...repeatedlyToleratedFoods.filter((x) => x.food.category === 'Fruits'),
    ...newlyIntroducedFoods.filter((x) => x.food.category === 'Fruits'),
  ];
  const safeFruitAnchor =
    toleratedFruits.find(
      (x) => !targetDateFoodIds.has(x.food.id) && !prevDayFoodIds.has(x.food.id)
    )?.food ||
    toleratedFruits.find((x) => !targetDateFoodIds.has(x.food.id))?.food ||
    toleratedFruits[0]?.food ||
    byId.get('apple');

  const targetDateHasUnintroducedAllergen = getAllergensOnDate(
    targetDate,
    calendarEntries,
    allFoods,
    customRecipes
  ).some((a) => !allergenTracking[a.allergenId]?.introduced);

  const dateHash = computeDateHash(targetDate);
  const candidates: CandidateRecommendation[] = [];

  // 1. Weekly Sea Fish Recommendation (German DGE/BZfE: 1–2 portions of fatty sea fish per week)
  const fishIds = ['salmon', 'cod', 'pollock', 'trout'];
  const targetAlreadyHasFish = Array.from(targetDateFoodIds).some(
    (id) => byId.get(id)?.category === 'Fish'
  );
  const prevDayHasFish = Array.from(prevDayFoodIds).some(
    (id) => byId.get(id)?.category === 'Fish'
  );
  const eligibleFish = fishIds
    .map((id) => byId.get(id))
    .filter(
      (f): f is FoodItem =>
        Boolean(f && !isCaution(f.id) && !targetDateFoodIds.has(f.id) && !prevDayFoodIds.has(f.id))
    );

  if (eligibleFish.length > 0 && !targetAlreadyHasFish && !prevDayHasFish) {
    // Prefer salmon when fish hasn't been eaten at all or allergen-fish isn't introduced yet; otherwise rotate
    const salmon = byId.get('salmon');
    const fishNeedsAllergenClearance =
      Boolean(salmon && !isCaution('salmon') && !allergenTracking['fish']?.introduced);
    const chosenFish =
      fishNeedsAllergenClearance && salmon && eligibleFish.some((f) => f.id === 'salmon')
        ? salmon
        : eligibleFish
            .slice()
            .sort((a, b) => {
              const aLast = lastOfferedDateByFood.get(a.id) || '';
              const bLast = lastOfferedDateByFood.get(b.id) || '';
              if (aLast !== bLast) return aLast.localeCompare(bLast);
              return a.id === 'salmon' ? -1 : b.id === 'salmon' ? 1 : 0;
            })[0];

    const potato = byId.get('potato');
    const usePotato = Boolean(potato && !isCaution('potato'));
    const partnerVegOrder = ['carrot', 'broccoli', 'zucchini', 'sweet_potato'];
    const fishPartnerVegId =
      partnerVegOrder.find((id) => !prevDayFoodIds.has(id) && !isCaution(id)) ||
      safeVegAnchor?.id ||
      'carrot';
    const fishPartnerVeg = byId.get(fishPartnerVegId);
    const fishFoodIds = usePotato
      ? [fishPartnerVegId, 'potato', chosenFish.id]
      : [fishPartnerVegId, chosenFish.id];
    const matchedFishRecipe =
      findMatchingRecipeForFoods(fishFoodIds, customRecipes) ||
      findMatchingRecipeForFoods(['carrot', 'potato', chosenFish.id], customRecipes) ||
      findMatchingRecipeForFoods(['broccoli', 'potato', chosenFish.id], customRecipes);
    const resolvedFishIds = matchedFishRecipe ? matchedFishRecipe.foodIds : fishFoodIds;

    const noFishCompletedIn7Days = weekSummary.seaFishMealsLast7Days === 0;
    const noFishPlannedAtAll = plannedOrCompletedFishLast7Days === 0;

    let fishWeight = 55;
    if (noFishCompletedIn7Days && noFishPlannedAtAll) {
      fishWeight = 98;
    } else if (noFishCompletedIn7Days && plannedOrCompletedFishLast7Days === 1) {
      fishWeight = 72;
    } else if (plannedOrCompletedFishLast7Days < 2) {
      fishWeight = 62;
    }

    const fishRationale =
      noFishCompletedIn7Days && noFishPlannedAtAll
        ? `Suggested because no fish has been offered in the past 7 days and German guidelines recommend 1–2 weekly portions of boneless fatty sea fish for omega-3 fatty acids and iodine.`
        : `Suggested to help meet the German guideline of 1–2 weekly portions of boneless sea fish like ${chosenFish.nameEn.toLowerCase()} for DHA and iodine.`;

    const canSuggestThisFishAllergen =
      !chosenFish.isCommonAllergen ||
      Boolean(allergenTracking[chosenFish.allergenId || 'fish']?.introduced) ||
      !targetDateHasUnintroducedAllergen;

    if (canSuggestThisFishAllergen) {
      candidates.push({
        weight: fishWeight,
        rec: {
          id: `rec_fish_${chosenFish.id}`,
          priorityTag:
            noFishCompletedIn7Days && noFishPlannedAtAll
              ? 'Weekly Sea Fish Priority'
              : 'Weekly Sea Fish (1–2×/wk)',
          title: matchedFishRecipe
            ? matchedFishRecipe.titleEn
            : usePotato
            ? `${chosenFish.nameEn}, ${fishPartnerVeg?.nameEn || 'Carrot'} & Potato`
            : `${chosenFish.nameEn} & ${fishPartnerVeg?.nameEn || 'Carrot'}`,
          foodIds: resolvedFishIds,
          recipeId: matchedFishRecipe?.id,
          recommendedSlot: 'Midday',
          recommendedTexture: getDefaultTextureForProfile(
            profile,
            chosenFish.suitableTextures,
            'mashed'
          ),
          rationale: fishRationale,
          prepSummary: `Steam or poach boneless ${chosenFish.nameEn.toLowerCase()} until completely opaque, check every millimeter between clean fingers for pin bones, and mash with soft cooked vegetables and ~1 tsp rapeseed oil.`,
        },
      });
    }
  }

  // 2. Potato Foundation (only if potato hasn't been introduced yet)
  const potato = byId.get('potato');
  if (potato && !isIntroduced('potato') && !isCaution('potato') && !targetDateFoodIds.has('potato')) {
    const anchorVeg = safeVegAnchor || byId.get('carrot')!;
    const matched = findMatchingRecipeForFoods([anchorVeg.id, 'potato'], customRecipes);
    candidates.push({
      weight: 90,
      rec: {
        id: 'rec_potato_step',
        priorityTag: 'German Midday Base',
        title: matched ? matched.titleEn : `${anchorVeg.nameEn} & Potato + Rapeseed Oil`,
        foodIds: [anchorVeg.id, 'potato'],
        recipeId: matched?.id,
        recommendedSlot: 'Midday',
        recommendedTexture: getDefaultTextureForProfile(
          profile,
          potato.suitableTextures,
          'puree'
        ),
        rationale: `Suggested because potato hasn't been introduced yet and pairing it with familiar ${anchorVeg.nameEn.toLowerCase()} builds the classic German vegetable-potato meal.`,
        prepSummary:
          'Steam or boil peeled potato until fork-tender, mash or blend with cooked vegetable, and stir in ~1 tsp rapeseed oil (avoid high-speed blending potato alone).',
      },
    });
  }

  // 3. Nutrient-Dense Vegetable Rotation (broccoli, sweet potato, spinach, pumpkin, parsnip, peas, etc.)
  const eligibleVegProfiles = NUTRIENT_VEG_PROFILES.filter((vp) => {
    const food = byId.get(vp.id);
    return Boolean(
      food &&
        !isCaution(vp.id) &&
        !targetDateFoodIds.has(vp.id) &&
        !prevDayFoodIds.has(vp.id)
    );
  });

  if (eligibleVegProfiles.length > 0) {
    const rankedVegs = eligibleVegProfiles
      .map((vp, idx) => {
        const lastDate = lastOfferedDateByFood.get(vp.id);
        const daysAgo = lastDate ? Math.max(0, getDaysBetween(lastDate, targetDate)) : 99;
        const notInLast5 = !recent5DaysFoodIds.has(vp.id);
        // Encourage nutrient-dense broccoli / sweet potato / spinach / pumpkin when not seen recently
        const nutrientBonus =
          vp.id === 'broccoli' || vp.id === 'sweet_potato' || vp.id === 'spinach' || vp.id === 'pumpkin'
            ? 8
            : 4;
        const rotBias = ((idx + dateHash) % eligibleVegProfiles.length) * 0.1;
        const score = (notInLast5 ? 40 : 0) + Math.min(daysAgo, 20) + nutrientBonus - rotBias;
        return { vp, score };
      })
      .sort((a, b) => b.score - a.score);

    const chosenVegProfile = rankedVegs[0].vp;
    const chosenVegFood = byId.get(chosenVegProfile.id)!;
    const usePotato = Boolean(potato && !isCaution('potato'));
    const vegFoodIds = usePotato ? [chosenVegFood.id, 'potato'] : [chosenVegFood.id];
    const matchedVegRecipe =
      findMatchingRecipeForFoods(vegFoodIds, customRecipes) ||
      findMatchingRecipeForFoods(['carrot', chosenVegFood.id], customRecipes) ||
      findMatchingRecipeForFoods([chosenVegFood.id], customRecipes);
    const resolvedVegIds = matchedVegRecipe ? matchedVegRecipe.foodIds : vegFoodIds;

    const noVegVarietyRecently = !recent5DaysFoodIds.has(chosenVegProfile.id);
    candidates.push({
      weight: noVegVarietyRecently ? 86 : 68,
      rec: {
        id: `rec_veg_${chosenVegFood.id}`,
        priorityTag: 'Nutrient Vegetable Variety',
        title: matchedVegRecipe
          ? matchedVegRecipe.titleEn
          : usePotato
          ? `${chosenVegFood.nameEn} & Potato Purée`
          : `${chosenVegFood.nameEn} Purée`,
        foodIds: resolvedVegIds,
        recipeId: matchedVegRecipe?.id,
        recommendedSlot: 'Midday',
        recommendedTexture: getDefaultTextureForProfile(
          profile,
          chosenVegFood.suitableTextures,
          'puree'
        ),
        rationale: chosenVegProfile.rationale,
        prepSummary: chosenVegProfile.prepHint,
      },
    });
  }

  // 4. Heme Iron / Lean Meat Priority (checks 7-day meat intake & rotates meat types)
  const meatIds = ['beef', 'chicken', 'turkey', 'lamb', 'veal', 'pork'];
  const anyMeatIntroduced = meatIds.some((id) => isIntroduced(id));
  const targetAlreadyHasMeat = Array.from(targetDateFoodIds).some(
    (id) => byId.get(id)?.category === 'Meat'
  );
  const eligibleMeats = meatIds
    .map((id) => byId.get(id))
    .filter(
      (f): f is FoodItem =>
        Boolean(f && !isCaution(f.id) && !targetDateFoodIds.has(f.id) && !prevDayFoodIds.has(f.id))
    );

  if (eligibleMeats.length > 0 && !targetAlreadyHasMeat) {
    const nextMeat = eligibleMeats
      .slice()
      .sort((a, b) => {
        const aIntro = isIntroduced(a.id) ? 1 : 0;
        const bIntro = isIntroduced(b.id) ? 1 : 0;
        if (aIntro !== bIntro) return aIntro - bIntro;
        const aLast = lastOfferedDateByFood.get(a.id) || '';
        const bLast = lastOfferedDateByFood.get(b.id) || '';
        return aLast.localeCompare(bLast);
      })[0];

    const vegPartnerPool = ['carrot', 'broccoli', 'zucchini', 'sweet_potato', 'pumpkin'];
    const vegPartnerId =
      vegPartnerPool.find((id) => !prevDayFoodIds.has(id) && !isCaution(id)) ||
      safeVegAnchor?.id ||
      'carrot';
    const vegPartner = byId.get(vegPartnerId) || byId.get('carrot')!;
    const usePotato = Boolean(potato && !isCaution('potato'));
    const rawMeatFoodIds = usePotato
      ? [vegPartner.id, 'potato', nextMeat.id]
      : [vegPartner.id, nextMeat.id];
    const matchedMeatRecipe =
      findMatchingRecipeForFoods(rawMeatFoodIds, customRecipes) ||
      findMatchingRecipeForFoods(['carrot', 'potato', nextMeat.id], customRecipes);
    const resolvedMeatIds = matchedMeatRecipe ? matchedMeatRecipe.foodIds : rawMeatFoodIds;

    const noMeatIn7Days = weekSummary.hemeIronMealsLast7Days === 0 && plannedOrCompletedMeatLast7Days === 0;
    let meatWeight = 66;
    if (!anyMeatIntroduced || noMeatIn7Days) {
      meatWeight = 91;
    } else if (goal === 'Boost iron intake' || completedMeatLast7Days < 2) {
      meatWeight = 82;
    }

    const meatRationale = !anyMeatIntroduced
      ? `Suggested because no meat has been introduced yet and lean ${nextMeat.nameEn.toLowerCase()} supplies easily absorbed heme iron and zinc for growing iron stores.`
      : noMeatIn7Days
      ? `Suggested because no meat was offered in the past 7 days and lean ${nextMeat.nameEn.toLowerCase()} provides highly bioavailable heme iron and zinc recommended in German midday meals.`
      : `Suggested to keep iron intake steady because lean ${nextMeat.nameEn.toLowerCase()} supplies bioavailable heme iron alongside vitamin-rich vegetables.`;

    candidates.push({
      weight: meatWeight,
      rec: {
        id: `rec_iron_${nextMeat.id}`,
        priorityTag: !anyMeatIntroduced
          ? 'First Heme Iron Priority'
          : noMeatIn7Days
          ? 'Weekly Iron Intake'
          : 'Iron & Zinc Intake',
        title: matchedMeatRecipe
          ? matchedMeatRecipe.titleEn
          : usePotato
          ? `${nextMeat.nameEn}, ${vegPartner.nameEn} & Potato`
          : `${nextMeat.nameEn} & ${vegPartner.nameEn}`,
        foodIds: resolvedMeatIds,
        recipeId: matchedMeatRecipe?.id,
        recommendedSlot: 'Midday',
        recommendedTexture: getDefaultTextureForProfile(
          profile,
          nextMeat.suitableTextures,
          'puree'
        ),
        rationale: meatRationale,
        prepSummary: profile.feedingApproach.toLowerCase().includes('blw')
          ? `Slow-braise lean ${nextMeat.nameEn.toLowerCase()} until moist and easily shreddable, or shape finely minced meat into soft moist patties; never offer dry steak chunks or bones.`
          : `Cook lean ${nextMeat.nameEn.toLowerCase()} thoroughly until zero pink remains, blend or mince finely with cooked vegetables and rapeseed oil, and serve warm.`,
      },
    });
  }

  // 5. Plant Iron + Vitamin C Grain Pairing (Oats / Millet / Red Lentils + Fruit)
  const plantIronGrains = ['oats', 'millet', 'red_lentils']
    .map((id) => byId.get(id))
    .filter(
      (f): f is FoodItem =>
        Boolean(f && !isCaution(f.id) && !targetDateFoodIds.has(f.id) && !prevDayFoodIds.has(f.id))
    );

  if (plantIronGrains.length > 0 && safeFruitAnchor && !isCaution(safeFruitAnchor.id)) {
    const nextGrain = plantIronGrains
      .slice()
      .sort((a, b) => {
        const aIntro = isIntroduced(a.id) ? 1 : 0;
        const bIntro = isIntroduced(b.id) ? 1 : 0;
        if (aIntro !== bIntro) return aIntro - bIntro;
        return (lastOfferedDateByFood.get(a.id) || '').localeCompare(
          lastOfferedDateByFood.get(b.id) || ''
        );
      })[0];

    const matchedGrain =
      nextGrain.id === 'oats' || nextGrain.id === 'millet'
        ? findMatchingRecipeForFoods([nextGrain.id, safeFruitAnchor.id], customRecipes) ||
          getRecipeById('recipe_fruit_cereal_porridge', customRecipes)
        : findMatchingRecipeForFoods([nextGrain.id, 'carrot'], customRecipes);

    candidates.push({
      weight:
        weekSummary.plantIronMealsLast7Days === 0 && goal === 'Boost iron intake' ? 79 : 64,
      rec: {
        id: `rec_grain_${nextGrain.id}`,
        priorityTag: 'Plant Iron + Vitamin C',
        title: matchedGrain
          ? matchedGrain.titleEn
          : `${nextGrain.nameEn} & Steamed ${safeFruitAnchor.nameEn}`,
        foodIds: matchedGrain ? matchedGrain.foodIds : [nextGrain.id, safeFruitAnchor.id],
        recipeId: matchedGrain?.id,
        recommendedSlot: nextGrain.id === 'red_lentils' ? 'Midday' : 'Breakfast',
        recommendedTexture: getDefaultTextureForProfile(
          profile,
          nextGrain.suitableTextures,
          'puree'
        ),
        rationale: `Suggested because ${nextGrain.nameEn.toLowerCase()} provides plant iron and preparing it dairy-free with vitamin-C-rich ${safeFruitAnchor.nameEn.toLowerCase()} significantly improves iron absorption.`,
        prepSummary:
          'Prepare dairy-free with water, cooked wholegrain flakes or red lentils, mashed vitamin-C fruit or veg, and ~1 tsp rapeseed oil (keeping cow’s milk separate preserves plant-iron uptake).',
      },
    });
  }

  // 6. Allergen Maintenance Rotation OR Early Allergen Step
  const allergenMaintenanceCandidates: {
    food: FoodItem;
    allergenId: string;
    days: number;
  }[] = [];

  for (const candidateId of ['egg', 'salmon', 'wheat', 'milk_porridge', 'tahini', 'soy']) {
    const food = byId.get(candidateId);
    if (!food || !food.allergenId || isCaution(food.id) || targetDateFoodIds.has(food.id) || prevDayFoodIds.has(food.id)) {
      continue;
    }
    const rot = getAllergenRotationStatus(
      food.allergenId,
      food.id,
      allergenTracking,
      calendarEntries,
      foodTracking,
      targetDate,
      allFoods,
      customRecipes
    );
    if (rot.introduced && (rot.status === 'overdue' || rot.status === 'due_soon') && (rot.daysSinceLastOffered ?? 0) >= 6) {
      allergenMaintenanceCandidates.push({
        food,
        allergenId: food.allergenId,
        days: rot.daysSinceLastOffered ?? 7,
      });
    }
  }

  if (allergenMaintenanceCandidates.length > 0) {
    allergenMaintenanceCandidates.sort((a, b) => b.days - a.days);
    const due = allergenMaintenanceCandidates[0];
    const anchorVeg = safeVegAnchor || byId.get('carrot')!;
    const comboIds = due.food.id === 'milk_porridge'
      ? ['milk_porridge', 'oats', safeFruitAnchor?.id || 'apple']
      : [anchorVeg.id, due.food.id];
    const matched = findMatchingRecipeForFoods(comboIds, customRecipes);
    candidates.push({
      weight: goal === 'Early allergen introduction' ? 88 : 74,
      rec: {
        id: `rec_allergen_keep_${due.food.id}`,
        priorityTag: 'Allergen Rotation',
        title: matched ? matched.titleEn : `${due.food.nameEn} with ${anchorVeg.nameEn}`,
        foodIds: matched ? matched.foodIds : comboIds,
        recipeId: matched?.id,
        recommendedSlot: due.food.id === 'milk_porridge' ? 'Dinner' : 'Midday',
        recommendedTexture: getDefaultTextureForProfile(
          profile,
          due.food.suitableTextures,
          'mashed'
        ),
        rationale: `Suggested because ${due.food.nameEn.toLowerCase()} hasn't been offered for ${due.days} days and regular weekly servings help maintain allergen tolerance.`,
        prepSummary:
          due.food.id === 'egg'
            ? 'Cook completely until both white and yolk are firm, then mash with warm cooked vegetables or cut into soft omelet strips.'
            : due.food.id === 'salmon'
            ? 'Steam or poach boneless salmon until opaque, inspect between fingers for pin bones, and mash with warm vegetables and rapeseed oil.'
            : 'Offer in an age-appropriate soft texture already tolerated by your baby.',
      },
    });
  } else if (!targetDateHasUnintroducedAllergen) {
    const egg = byId.get('egg');
    const salmon = byId.get('salmon');
    const wheat = byId.get('wheat');
    const nextAllergenFood = [egg, salmon, wheat].find(
      (f) =>
        f &&
        !isIntroduced(f.id) &&
        !isCaution(f.id) &&
        !targetDateFoodIds.has(f.id) &&
        !allergenTracking[f.allergenId || '']?.introduced
    );

    if (nextAllergenFood) {
      const anchorVeg = safeVegAnchor || byId.get('sweet_potato') || byId.get('carrot')!;
      candidates.push({
        weight: goal === 'Early allergen introduction' ? 92 : 63,
        rec: {
          id: `rec_allergen_${nextAllergenFood.id}`,
          priorityTag:
            goal === 'Early allergen introduction'
              ? 'Goal Priority · Common Allergen'
              : 'Timely Allergen Introduction',
          title: `${nextAllergenFood.nameEn} with ${anchorVeg.nameEn}`,
          foodIds: [anchorVeg.id, nextAllergenFood.id],
          recommendedSlot: 'Midday',
          recommendedTexture: getDefaultTextureForProfile(
            profile,
            nextAllergenFood.suitableTextures,
            'mashed'
          ),
          rationale: `Suggested because German guidelines encourage introducing ${nextAllergenFood.nameEn.toLowerCase()} in safe baby textures during complementary feeding, offered earlier in the day to watch for tolerance.`,
          prepSummary:
            nextAllergenFood.id === 'egg'
              ? 'Cook completely until white and yolk are firm (no runny egg), then mash finely with warm vegetable/rapeseed oil or cut thin moist omelet strips.'
              : nextAllergenFood.id === 'salmon'
              ? 'Bake or steam completely opaque boneless salmon, rub every flake between clean fingers to confirm zero pin bones, and mash with potato/veg.'
              : 'Cook wholegrain wheat/spelt semolina until smooth or serve very soft unsalted pasta spirals.',
        },
      });
    } else if (
      pediatricianAdvice.clearedToIntroduce === 'yes_at_home' &&
      !allergenTracking['peanut']?.introduced &&
      !isCaution('peanut') &&
      !targetDateFoodIds.has('peanut')
    ) {
      const peanut = byId.get('peanut');
      if (peanut && safeFruitAnchor) {
        candidates.push({
          weight: goal === 'Early allergen introduction' ? 89 : 65,
          rec: {
            id: 'rec_allergen_peanut',
            priorityTag: 'Cleared Allergen Step',
            title: `Thinned Smooth Peanut in ${safeFruitAnchor.nameEn} Puree`,
            foodIds: [safeFruitAnchor.id, 'peanut'],
            recommendedSlot: 'Breakfast',
            recommendedTexture: 'puree',
            rationale: `Suggested because peanut was cleared for home introduction in pediatrician notes and whisking 1/4 tsp smooth peanut butter into ${safeFruitAnchor.nameEn.toLowerCase()} offers safe early exposure.`,
            prepSummary:
              'Never serve whole peanuts or thick globs; whisk 1/4 tsp smooth 100% peanut butter completely runny into 2–3 tbsp warm fruit puree or porridge.',
          },
        });
      }
    }
  }

  // 7. Vitamin-C Fruit Variety Step
  const fruitIds = ['pear', 'peach', 'apple', 'banana', 'blueberries', 'plum'];
  const eligibleFruits = fruitIds
    .map((id) => byId.get(id))
    .filter(
      (f): f is FoodItem =>
        Boolean(f && !isCaution(f.id) && !targetDateFoodIds.has(f.id) && !prevDayFoodIds.has(f.id))
    );

  if (eligibleFruits.length > 0 && safeFruitAnchor) {
    const nextFruit =
      eligibleFruits.find((f) => !isIntroduced(f.id)) ||
      eligibleFruits
        .slice()
        .sort((a, b) =>
          (lastOfferedDateByFood.get(a.id) || '').localeCompare(
            lastOfferedDateByFood.get(b.id) || ''
          )
        )[0];

    const comboIds =
      nextFruit.id !== safeFruitAnchor.id && !prevDayFoodIds.has(safeFruitAnchor.id)
        ? [nextFruit.id, safeFruitAnchor.id]
        : [nextFruit.id];
    const matchedFruit = findMatchingRecipeForFoods(comboIds, customRecipes);
    candidates.push({
      weight: 50,
      rec: {
        id: `rec_fruit_${nextFruit.id}`,
        priorityTag: 'Fruit & Vitamin C Variety',
        title: matchedFruit
          ? matchedFruit.titleEn
          : comboIds.length > 1
          ? `${nextFruit.nameEn} & ${safeFruitAnchor.nameEn}`
          : `${nextFruit.nameEn} Purée`,
        foodIds: matchedFruit ? matchedFruit.foodIds : comboIds,
        recipeId: matchedFruit?.id,
        recommendedSlot: 'Snack / Taste',
        recommendedTexture: getDefaultTextureForProfile(
          profile,
          nextFruit.suitableTextures,
          'puree'
        ),
        rationale: `Suggested because ${nextFruit.nameEn.toLowerCase()} delivers natural vitamin C and gentle fruit variety without added sugar.`,
        prepSummary:
          'Steam firm fruit like apple or pear until effortlessly squishable, or fork-mash very ripe peach/banana smoothly.',
      },
    });
  }

  // Sort by computed priority weight descending and deduplicate identical meal focus
  candidates.sort((a, b) => b.weight - a.weight);

  const seenFoodKeys = new Set<string>();
  const recommendations: NextMealRecommendation[] = [];
  for (const item of candidates) {
    const key = item.rec.foodIds.slice().sort().join('+');
    if (seenFoodKeys.has(key)) continue;
    seenFoodKeys.add(key);
    recommendations.push(item.rec);
    if (recommendations.length >= 6) break;
  }

  return {
    repeatedlyToleratedFoods,
    newlyIntroducedFoods,
    cautionFoods,
    keyUntriedStaples,
    recommendations,
  };
}
