import { ALLERGEN_GUIDES } from './allergens';
import { INITIAL_FOODS } from './foods';
import {
  AllergenTracking,
  AppState,
  BabyProfile,
  CalendarEntry,
  FoodTrackingRecord,
  TextureOption,
} from '../types';
import { addDays, toISODate } from '../utils/dateUtils';
import {
  getDefaultTextureForProfile,
  normalizeFeedingApproach,
  normalizeFeedingGoal,
  normalizeMilkSource,
} from '../utils/profileLogic';

const FOOD_BY_ID = new Map(INITIAL_FOODS.map((f) => [f.id, f]));

function pickMealTexture(
  foodIds: string[],
  profile: Partial<BabyProfile>,
  dayOffset: number,
  fallback: TextureOption = 'puree'
): TextureOption {
  const approach = normalizeFeedingApproach(profile.feedingApproach);
  if (approach === 'Spoon-fed purees') return 'puree';

  const primary = FOOD_BY_ID.get(foodIds[0]);
  const suitable = primary?.suitableTextures;
  return getDefaultTextureForProfile(profile, suitable, fallback, dayOffset);
}

function makeMiddayMeal(
  date: string,
  customTitle: string,
  foodIds: string[],
  profile: Partial<BabyProfile>,
  dayOffset: number,
  opts?: {
    recipeId?: string;
    planRationale?: string;
    isAllergenIntro?: boolean;
    allergenId?: string;
  }
): CalendarEntry {
  const allergenFood = foodIds
    .map((id) => FOOD_BY_ID.get(id))
    .find((f) => f?.isCommonAllergen);
  const isAllergenIntro = opts?.isAllergenIntro ?? !!allergenFood;
  const allergenId = opts?.allergenId ?? allergenFood?.allergenId;

  return {
    id: `plan_midday_${date}`,
    date,
    mealSlot: 'Midday',
    foodId: foodIds[0],
    foodIds,
    recipeId: opts?.recipeId,
    customTitle,
    texture: pickMealTexture(foodIds, profile, dayOffset, 'puree'),
    isAllergenIntro,
    allergenId,
    completed: false,
    skipped: false,
    outcome: 'not_offered',
    notes: '',
    recommendationType: 'official_german',
    planRationale: opts?.planRationale,
  };
}

function makeDinnerPorridge(date: string, profile: Partial<BabyProfile>): CalendarEntry {
  const milkSource = normalizeMilkSource(profile.mainMilkSource);
  const rationale =
    milkSource === 'Infant formula'
      ? 'German evening Milch-Getreide-Brei (prepared with 3.5% cow’s milk or cooled formula).'
      : milkSource === 'Mixed (breast milk & formula)'
      ? 'German evening Milch-Getreide-Brei alongside continued nursing and formula.'
      : 'German evening Milch-Getreide-Brei alongside continued breastfeeding.';

  return {
    id: `plan_dinner_${date}`,
    date,
    mealSlot: 'Dinner',
    foodId: 'milk_porridge',
    foodIds: ['milk_porridge', 'oats', 'apple'],
    recipeId: 'recipe_milk_cereal_porridge',
    customTitle: 'Milk-cereal porridge',
    texture: 'puree',
    isAllergenIntro: true,
    allergenId: 'milk',
    completed: false,
    skipped: false,
    outcome: 'not_offered',
    notes: '',
    recommendationType: 'official_german',
    planRationale: rationale,
  };
}

function makeSnackPorridge(date: string, isFirstDay = false): CalendarEntry {
  return {
    id: `plan_snack_${date}`,
    date,
    mealSlot: 'Snack / Taste',
    foodId: 'oats',
    foodIds: ['oats', 'apple'],
    recipeId: 'recipe_fruit_cereal_porridge',
    customTitle: isFirstDay
      ? 'Begin cereal-fruit porridge if ready'
      : 'Cereal-fruit porridge',
    texture: 'puree',
    isAllergenIntro: false,
    completed: false,
    skipped: false,
    outcome: 'not_offered',
    notes: '',
    recommendationType: 'official_german',
    planRationale: isFirstDay
      ? 'Optional start of dairy-free Getreide-Obst-Brei if ready.'
      : 'German Getreide-Obst-Brei (dairy-free to support plant iron absorption).',
  };
}

export function buildUpcomingScheduleForProfile(
  profile: Partial<BabyProfile>,
  anchorIso: string = toISODate(new Date())
): CalendarEntry[] {
  const d = (offset: number) => addDays(anchorIso, offset);
  const goal = normalizeFeedingGoal(profile.goal);

  const classicRotation: [string, string[], string?][] = [
    ['Pumpkin + potato + beef', ['pumpkin', 'potato', 'beef']],
    ['Carrot + potato + chicken', ['carrot', 'potato', 'chicken']],
    ['Broccoli + potato + beef', ['broccoli', 'potato', 'beef']],
    ['Zucchini + potato + salmon', ['zucchini', 'potato', 'salmon']],
    ['Sweet potato + potato + beef', ['sweet_potato', 'potato', 'beef']],
    ['Carrot + potato + turkey', ['carrot', 'potato', 'turkey']],
    ['Pumpkin + potato + beef', ['pumpkin', 'potato', 'beef']],
    ['Cauliflower + potato + chicken', ['cauliflower', 'potato', 'chicken']],
    ['Zucchini + potato + beef', ['zucchini', 'potato', 'beef'], 'recipe_beef_potato_zucchini'],
    ['Broccoli + potato + salmon', ['broccoli', 'potato', 'salmon']],
    ['Carrot + potato + lamb', ['carrot', 'potato', 'lamb'], 'recipe_lamb_veg_puree'],
    ['Sweet potato + potato + beef', ['sweet_potato', 'potato', 'beef']],
    ['Parsnip + potato + chicken', ['parsnip', 'potato', 'chicken']],
    ['Pumpkin + potato + beef', ['pumpkin', 'potato', 'beef']],
    ['Zucchini + potato + turkey', ['zucchini', 'potato', 'turkey']],
    ['Carrot + potato + salmon', ['carrot', 'potato', 'salmon']],
    ['Broccoli + potato + beef', ['broccoli', 'potato', 'beef']],
    ['Peas + potato + chicken', ['peas', 'potato', 'chicken']],
    ['Sweet potato + potato + beef', ['sweet_potato', 'potato', 'beef']],
    ['Pumpkin + potato + turkey', ['pumpkin', 'potato', 'turkey']],
    ['Carrot + potato + beef', ['carrot', 'potato', 'beef'], 'recipe_beef_carrot_puree'],
    ['Zucchini + potato + salmon', ['zucchini', 'potato', 'salmon']],
    ['Broccoli + potato + beef', ['broccoli', 'potato', 'beef']],
    ['Pumpkin + potato + chicken', ['pumpkin', 'potato', 'chicken']],
    ['Carrot + potato + beef', ['carrot', 'potato', 'beef'], 'recipe_beef_carrot_puree'],
    ['Sweet potato + potato + turkey', ['sweet_potato', 'potato', 'turkey']],
    ['Cauliflower + potato + salmon', ['cauliflower', 'potato', 'salmon']],
    ['Zucchini + potato + beef', ['zucchini', 'potato', 'beef'], 'recipe_beef_potato_zucchini'],
    ['Parsnip + potato + chicken', ['parsnip', 'potato', 'chicken']],
    ['Carrot + potato + beef', ['carrot', 'potato', 'beef'], 'recipe_beef_carrot_puree'],
    ['Pumpkin + potato + salmon', ['pumpkin', 'potato', 'salmon']],
  ];

  const ironRotation: [string, string[], string?][] = [
    ['Carrot + potato + beef', ['carrot', 'potato', 'beef'], 'recipe_beef_carrot_puree'],
    ['Spinach + potato + beef', ['spinach', 'potato', 'beef']],
    ['Oats + apple + pear (iron + Vit C)', ['oats', 'apple', 'pear'], 'recipe_fruit_cereal_porridge'],
    ['Pumpkin + potato + lamb', ['pumpkin', 'potato', 'lamb'], 'recipe_lamb_veg_puree'],
    ['Broccoli + potato + chicken', ['broccoli', 'potato', 'chicken']],
    ['Zucchini + potato + beef', ['zucchini', 'potato', 'beef'], 'recipe_beef_potato_zucchini'],
    ['Peas + sweet potato + turkey', ['peas', 'sweet_potato', 'turkey']],
    ['Millet + apple puree', ['millet', 'apple']],
    ...classicRotation,
  ];

  const allergenRotation: [string, string[], string?][] = [
    ['Zucchini + potato + salmon (fish)', ['zucchini', 'potato', 'salmon']],
    ['Carrot + potato + well-cooked egg', ['carrot', 'potato', 'egg']],
    ['Broccoli + wheat pasta + chicken', ['broccoli', 'pasta', 'chicken']],
    ['Sweet potato + sesame tahini + beef', ['sweet_potato', 'sesame', 'beef']],
    ['Oats + apple porridge', ['oats', 'apple'], 'recipe_oat_porridge'],
    ['Pumpkin + pollock + potato', ['pumpkin', 'pollock', 'potato']],
    ...classicRotation,
  ];

  const varietyRotation: [string, string[], string?][] = [
    ['Parsnip + broccoli + beef', ['parsnip', 'broccoli', 'beef']],
    ['Avocado + banana mash', ['avocado', 'banana'], 'recipe_avocado_mash'],
    ['Cauliflower + peas + salmon', ['cauliflower', 'peas', 'salmon']],
    ['Kohlrabi + potato + chicken', ['kohlrabi', 'potato', 'chicken']],
    ['Pumpkin + sweet potato + lamb', ['pumpkin', 'sweet_potato', 'lamb']],
    ['Spinach + potato + turkey', ['spinach', 'potato', 'turkey']],
    ...classicRotation,
  ];

  const rotation =
    goal === 'Boost iron intake'
      ? ironRotation
      : goal === 'Early allergen introduction'
      ? allergenRotation
      : goal === 'Increase variety & textures'
      ? varietyRotation
      : classicRotation;

  // Phase 1: Days 0 to +11 tailored by baby's goal
  let phase1: CalendarEntry[];
  if (goal === 'Boost iron intake') {
    phase1 = [
      makeMiddayMeal(d(0), 'Carrot + zucchini', ['carrot', 'zucchini'], profile, 0, {
        recipeId: 'recipe_carrot_zucchini_puree',
        planRationale: 'Familiar base vegetables with 1 tsp rapeseed oil.',
      }),
      makeMiddayMeal(d(1), 'Carrot + potato + beef', ['carrot', 'potato', 'beef'], profile, 1, {
        recipeId: 'recipe_beef_carrot_puree',
        planRationale: 'Iron Goal: Introduce iron-rich beef early alongside carrot & potato.',
      }),
      makeMiddayMeal(d(2), 'Zucchini + potato + chicken', ['zucchini', 'potato', 'chicken'], profile, 2, {
        planRationale: 'Iron Goal: Lean poultry with familiar zucchini.',
      }),
      makeMiddayMeal(d(3), 'Sweet potato + oats + apple', ['sweet_potato', 'oats', 'apple'], profile, 3, {
        planRationale: 'Iron Goal: Plant iron from oats paired with vitamin-C fruit.',
      }),
      makeMiddayMeal(d(4), 'Spinach + potato + beef', ['spinach', 'potato', 'beef'], profile, 4),
      makeMiddayMeal(d(5), 'Carrot + potato + lamb', ['carrot', 'potato', 'lamb'], profile, 5, {
        recipeId: 'recipe_lamb_veg_puree',
      }),
      makeMiddayMeal(d(6), 'Broccoli + potato + beef', ['broccoli', 'potato', 'beef'], profile, 6),
      makeMiddayMeal(d(7), 'Zucchini + potato + beef', ['zucchini', 'potato', 'beef'], profile, 7, {
        recipeId: 'recipe_beef_potato_zucchini',
      }),
      makeMiddayMeal(d(8), 'Peas + sweet potato + turkey', ['peas', 'sweet_potato', 'turkey'], profile, 8),
      makeMiddayMeal(d(9), 'Millet + pear + apple', ['millet', 'pear', 'apple'], profile, 9, {
        planRationale: 'Iron Goal: Iron-rich millet paired with vitamin-C rich pear.',
      }),
      makeMiddayMeal(d(10), 'Pumpkin + potato + beef', ['pumpkin', 'potato', 'beef'], profile, 10),
      makeMiddayMeal(d(11), 'Carrot + zucchini + potato + beef', ['carrot', 'zucchini', 'potato', 'beef'], profile, 11),
    ];
  } else if (goal === 'Early allergen introduction') {
    phase1 = [
      makeMiddayMeal(d(0), 'Carrot + zucchini', ['carrot', 'zucchini'], profile, 0, {
        recipeId: 'recipe_carrot_zucchini_puree',
        planRationale: 'Familiar base meal with 1 tsp rapeseed oil.',
      }),
      makeMiddayMeal(d(1), 'Carrot + potato', ['carrot', 'potato'], profile, 1),
      makeMiddayMeal(d(2), 'Zucchini + potato + salmon', ['zucchini', 'potato', 'salmon'], profile, 2, {
        isAllergenIntro: true,
        allergenId: 'fish',
        planRationale: 'Allergen Goal: Gentle early introduction of well-cooked salmon.',
      }),
      makeMiddayMeal(d(3), 'Sweet potato + potato + beef', ['sweet_potato', 'potato', 'beef'], profile, 3),
      makeMiddayMeal(d(4), 'Carrot + potato + well-cooked egg', ['carrot', 'potato', 'egg'], profile, 4, {
        isAllergenIntro: true,
        allergenId: 'egg',
        planRationale: 'Allergen Goal: Small amount of fully cooked egg mixed into familiar vegetables.',
      }),
      makeMiddayMeal(d(5), 'Zucchini + potato + beef', ['zucchini', 'potato', 'beef'], profile, 5, {
        recipeId: 'recipe_beef_potato_zucchini',
      }),
      makeMiddayMeal(d(6), 'Oats + wheat cereal + apple', ['oats', 'wheat', 'apple'], profile, 6, {
        isAllergenIntro: true,
        allergenId: 'wheat',
        planRationale: 'Allergen Goal: Gentle introduction of wholegrain wheat & oats.',
      }),
      makeMiddayMeal(d(7), 'Broccoli + potato + chicken', ['broccoli', 'potato', 'chicken'], profile, 7),
      makeMiddayMeal(d(8), 'Sweet potato + thin sesame tahini', ['sweet_potato', 'sesame'], profile, 8, {
        isAllergenIntro: true,
        allergenId: 'sesame',
        planRationale: 'Allergen Goal: Small stir of smooth sesame tahini in warm puree.',
      }),
      makeMiddayMeal(d(9), 'Carrot + potato + salmon', ['carrot', 'potato', 'salmon'], profile, 9, {
        isAllergenIntro: true,
        allergenId: 'fish',
      }),
      makeMiddayMeal(d(10), 'Pumpkin + potato + beef', ['pumpkin', 'potato', 'beef'], profile, 10),
      makeMiddayMeal(d(11), 'Yogurt + steamed apple taste', ['yogurt', 'apple'], profile, 11, {
        isAllergenIntro: true,
        allergenId: 'milk',
        planRationale: 'Allergen Goal: Small taste of plain unsweetened pasteurized yogurt.',
      }),
    ];
  } else if (goal === 'Increase variety & textures') {
    phase1 = [
      makeMiddayMeal(d(0), 'Carrot + zucchini', ['carrot', 'zucchini'], profile, 0, {
        recipeId: 'recipe_carrot_zucchini_puree',
        planRationale: 'Combine familiar vegetables with 1 tsp rapeseed oil.',
      }),
      makeMiddayMeal(d(1), 'Parsnip + potato', ['parsnip', 'potato'], profile, 1, {
        planRationale: 'Variety Goal: Introduce mild parsnip with soft mashed or finger texture.',
      }),
      makeMiddayMeal(d(2), 'Broccoli + potato', ['broccoli', 'potato'], profile, 2, {
        recipeId: 'recipe_potato_broccoli_puree',
      }),
      makeMiddayMeal(d(3), 'Avocado + banana', ['avocado', 'banana'], profile, 3, {
        recipeId: 'recipe_avocado_mash',
        planRationale: 'Variety Goal: Creamy healthy fats & varied flavor.',
      }),
      makeMiddayMeal(d(4), 'Pumpkin + potato + beef', ['pumpkin', 'potato', 'beef'], profile, 4),
      makeMiddayMeal(d(5), 'Cauliflower + potato + chicken', ['cauliflower', 'potato', 'chicken'], profile, 5),
      makeMiddayMeal(d(6), 'Peas + sweet potato + beef', ['peas', 'sweet_potato', 'beef'], profile, 6),
      makeMiddayMeal(d(7), 'Zucchini + potato + salmon', ['zucchini', 'potato', 'salmon'], profile, 7),
      makeMiddayMeal(d(8), 'Kohlrabi + potato + turkey', ['kohlrabi', 'potato', 'turkey'], profile, 8),
      makeMiddayMeal(d(9), 'Carrot + pear + oats', ['carrot', 'pear', 'oats'], profile, 9),
      makeMiddayMeal(d(10), 'Spinach + potato + lamb', ['spinach', 'potato', 'lamb'], profile, 10),
      makeMiddayMeal(d(11), 'Broccoli + sweet potato + beef', ['broccoli', 'sweet_potato', 'beef'], profile, 11),
    ];
  } else {
    phase1 = [
      makeMiddayMeal(d(0), 'Carrot + zucchini', ['carrot', 'zucchini'], profile, 0, {
        recipeId: 'recipe_carrot_zucchini_puree',
        planRationale: 'Combine familiar vegetables with 1 tsp rapeseed oil.',
      }),
      makeMiddayMeal(d(1), 'Carrot + potato', ['carrot', 'potato'], profile, 1, {
        planRationale: 'Introduce potato alongside familiar carrot.',
      }),
      makeMiddayMeal(d(2), 'Zucchini + potato', ['zucchini', 'potato'], profile, 2, {
        recipeId: 'recipe_zucchini_puree',
      }),
      makeMiddayMeal(d(3), 'Carrot + zucchini + potato', ['carrot', 'zucchini', 'potato'], profile, 3),
      makeMiddayMeal(d(4), 'Carrot + potato + beef', ['carrot', 'potato', 'beef'], profile, 4, {
        recipeId: 'recipe_beef_carrot_puree',
        planRationale: 'Add iron-rich beef to complete the Gemüse-Kartoffel-Fleisch-Brei.',
      }),
      makeMiddayMeal(d(5), 'Zucchini + potato + beef', ['zucchini', 'potato', 'beef'], profile, 5, {
        recipeId: 'recipe_beef_potato_zucchini',
      }),
      makeMiddayMeal(d(6), 'Carrot + zucchini + beef + potato', ['carrot', 'zucchini', 'beef', 'potato'], profile, 6),
      makeMiddayMeal(d(7), 'Sweet potato + beef + potato', ['sweet_potato', 'beef', 'potato'], profile, 7),
      makeMiddayMeal(d(8), 'Zucchini + potato + beef', ['zucchini', 'potato', 'beef'], profile, 8, {
        recipeId: 'recipe_beef_potato_zucchini',
      }),
      makeMiddayMeal(d(9), 'Carrot + potato + beef', ['carrot', 'potato', 'beef'], profile, 9, {
        recipeId: 'recipe_beef_carrot_puree',
      }),
      makeMiddayMeal(d(10), 'Sweet potato + potato + beef', ['sweet_potato', 'potato', 'beef'], profile, 10),
      makeMiddayMeal(d(11), 'Carrot + zucchini + potato + beef', ['carrot', 'zucchini', 'potato', 'beef'], profile, 11),
    ];
  }

  const upcomingEntries: CalendarEntry[] = [...phase1];

  // Phase 2: Days +12 to +42
  for (let offset = 12; offset <= 42; offset++) {
    const [title, ids, recipeId] = rotation[(offset - 12) % rotation.length];
    upcomingEntries.push(makeMiddayMeal(d(offset), title, ids, profile, offset, { recipeId }));
  }

  // Phase 3: Days +43 to +73
  for (let offset = 43; offset <= 73; offset++) {
    const date = d(offset);
    const [title, ids, recipeId] = rotation[(offset - 43) % rotation.length];
    upcomingEntries.push(makeMiddayMeal(date, title, ids, profile, offset, { recipeId }));
    upcomingEntries.push(makeDinnerPorridge(date, profile));
    if (offset === 65) {
      upcomingEntries.push(makeSnackPorridge(date, true));
    } else if (offset > 65) {
      upcomingEntries.push(makeSnackPorridge(date, false));
    }
  }

  return upcomingEntries;
}

export function createInitialAppState(profileOverrides?: Partial<BabyProfile>): AppState {
  const todayIso = toISODate(new Date());
  const d = (offset: number) => addDays(todayIso, offset);

  const profile: BabyProfile = {
    name: profileOverrides?.name?.trim() || 'Baby',
    dateOfBirth: profileOverrides?.dateOfBirth || addDays(todayIso, -185),
    mainMilkSource: normalizeMilkSource(profileOverrides?.mainMilkSource),
    feedingApproach: normalizeFeedingApproach(profileOverrides?.feedingApproach),
    goal: normalizeFeedingGoal(profileOverrides?.goal),
  };

  const foodTracking: Record<string, FoodTrackingRecord> = {};
  for (const food of INITIAL_FOODS) {
    foodTracking[food.id] = {
      foodId: food.id,
      introduced: false,
      initialBaselineCount: 0,
      trials: [],
      customNotes: '',
    };
  }

  // Pre-seeded familiar starter foods anchored relative to today
  foodTracking['carrot'] = {
    foodId: 'carrot',
    introduced: true,
    initialBaselineCount: 3,
    trials: [
      {
        id: 'seed_carrot_1',
        date: d(-9),
        outcome: 'accepted',
        texture: 'puree',
        notes: 'First taste of warm carrot puree with rapeseed oil.',
      },
      {
        id: 'seed_carrot_2',
        date: d(-7),
        outcome: 'accepted',
        texture: 'puree',
        notes: 'Ate a few small spoonfuls willingly.',
      },
      {
        id: 'seed_carrot_3',
        date: d(-4),
        outcome: 'loved',
        texture: 'finger_food',
        notes: 'Enjoyed holding a very soft steamed carrot baton.',
      },
    ],
    customNotes: 'Well tolerated on 3 occasions.',
  };

  foodTracking['apple'] = {
    foodId: 'apple',
    introduced: true,
    initialBaselineCount: 3,
    trials: [
      {
        id: 'seed_apple_1',
        date: d(-8),
        outcome: 'accepted',
        texture: 'puree',
        notes: 'Steamed mashed apple taste.',
      },
      {
        id: 'seed_apple_2',
        date: d(-6),
        outcome: 'loved',
        texture: 'puree',
        notes: 'Liked warm steamed apple puree.',
      },
      {
        id: 'seed_apple_3',
        date: d(-3),
        outcome: 'loved',
        texture: 'puree',
        notes: 'A few spoonfuls after milk feed.',
      },
    ],
    customNotes: 'Steamed apple well tolerated (3 times).',
  };

  foodTracking['sweet_potato'] = {
    foodId: 'sweet_potato',
    introduced: true,
    initialBaselineCount: 2,
    trials: [
      {
        id: 'seed_sp_1',
        date: d(-5),
        outcome: 'accepted',
        texture: 'puree',
        notes: 'Smooth steamed sweet potato mash.',
      },
      {
        id: 'seed_sp_2',
        date: d(-1),
        outcome: 'loved',
        texture: 'mashed',
        notes: 'Fork-mashed sweet potato with rapeseed oil.',
      },
    ],
    customNotes: 'Enjoys creamy texture (2 times).',
  };

  foodTracking['zucchini'] = {
    foodId: 'zucchini',
    introduced: true,
    initialBaselineCount: 2,
    trials: [
      {
        id: 'seed_zuc_1',
        date: d(-6),
        outcome: 'accepted',
        texture: 'puree',
        notes: 'Mild steamed zucchini puree.',
      },
      {
        id: 'seed_zuc_2',
        date: d(-2),
        outcome: 'accepted',
        texture: 'finger_food',
        notes: 'Soft peeled zucchini spear.',
      },
    ],
    customNotes: 'Soft peeled zucchini well tolerated (2 times).',
  };

  const allergenTracking: Record<string, AllergenTracking> = {};
  for (const ag of ALLERGEN_GUIDES) {
    allergenTracking[ag.id] = {
      allergenId: ag.id,
      introduced: false,
      toleratedRegularly: false,
      notes: '',
    };
  }

  const upcomingEntries = buildUpcomingScheduleForProfile(profile, todayIso);

  const calendarEntries: CalendarEntry[] = [
    {
      id: `cal_${d(-2)}`,
      date: d(-2),
      mealSlot: 'Midday',
      foodId: 'zucchini',
      foodIds: ['zucchini'],
      customTitle: 'Zucchini',
      texture: 'finger_food',
      isAllergenIntro: false,
      completed: true,
      skipped: false,
      outcome: 'accepted',
      notes: 'Soft peeled steamed zucchini spear.',
      recommendationType: 'practical_suggestion',
    },
    {
      id: `cal_${d(-1)}`,
      date: d(-1),
      mealSlot: 'Midday',
      foodId: 'sweet_potato',
      foodIds: ['sweet_potato'],
      customTitle: 'Sweet potato',
      texture: 'mashed',
      isAllergenIntro: false,
      completed: true,
      skipped: false,
      outcome: 'loved',
      notes: 'Fork-mashed sweet potato with rapeseed oil.',
      recommendationType: 'practical_suggestion',
    },
    ...upcomingEntries,
  ];

  return {
    version: 4,
    onboardingCompleted: false,
    profile,
    calendarEntries,
    foodTracking,
    allergenTracking,
    pediatricianAdvice: {
      peanutAdviceNotes: '',
      discussedDate: '',
      clinicianName: '',
      clearedToIntroduce: 'pending',
    },
    customFoods: [],
    customRecipes: [],
    shoppingList: [],
    favoriteRecipeIds: [],
  };
}

export function createEmptyFoodTracking(customFoods: { id: string }[] = []): Record<string, FoodTrackingRecord> {
  const tracking: Record<string, FoodTrackingRecord> = {};
  for (const food of INITIAL_FOODS) {
    tracking[food.id] = {
      foodId: food.id,
      introduced: false,
      initialBaselineCount: 0,
      trials: [],
      customNotes: '',
    };
  }
  for (const cf of customFoods) {
    tracking[cf.id] = {
      foodId: cf.id,
      introduced: false,
      initialBaselineCount: 0,
      trials: [],
      customNotes: '',
    };
  }
  return tracking;
}

export function createEmptyAllergenTracking(): Record<string, AllergenTracking> {
  const allergenTracking: Record<string, AllergenTracking> = {};
  for (const ag of ALLERGEN_GUIDES) {
    allergenTracking[ag.id] = {
      allergenId: ag.id,
      introduced: false,
      toleratedRegularly: false,
      notes: '',
    };
  }
  return allergenTracking;
}

export function createCleanOnboardingState(
  profileOverrides: Partial<BabyProfile>,
  autoPopulateCalendar: boolean
): AppState {
  const todayIso = toISODate(new Date());
  const profile: BabyProfile = {
    name: profileOverrides.name?.trim() || 'Baby',
    dateOfBirth: profileOverrides.dateOfBirth || addDays(todayIso, -185),
    mainMilkSource: normalizeMilkSource(profileOverrides.mainMilkSource),
    feedingApproach: normalizeFeedingApproach(profileOverrides.feedingApproach),
    goal: normalizeFeedingGoal(profileOverrides.goal),
  };

  return {
    version: 4,
    onboardingCompleted: true,
    profile,
    calendarEntries: autoPopulateCalendar
      ? buildUpcomingScheduleForProfile(profile, todayIso)
      : [],
    foodTracking: createEmptyFoodTracking(),
    allergenTracking: createEmptyAllergenTracking(),
    pediatricianAdvice: {
      peanutAdviceNotes: '',
      discussedDate: '',
      clinicianName: '',
      clearedToIntroduce: 'pending',
    },
    customFoods: [],
    customRecipes: [],
    shoppingList: [],
    milkOnlyDates: [],
    favoriteRecipeIds: [],
    notificationSettings: {
      enabled: false,
      time: '11:00',
    },
  };
}

export function createFreshAppState(): AppState {
  return {
    ...createCleanOnboardingState({}, false),
    onboardingCompleted: false,
  };
}

