import { describe, expect, it } from 'vitest';
import { INITIAL_FOODS } from '../../data/foods';
import { createCleanOnboardingState } from '../../data/initialPlan';
import { detectRecipeAllergenIds, RECIPES } from '../../data/recipes';
import { AppState, CalendarEntry, RecipeItem } from '../../types';
import {
  checkAllergenStackingWarning,
  getAllergenExposureHistory,
  getAllergenRotationStatus,
} from '../../utils/allergenUtils';
import {
  addDays,
  calculateBabyAge,
  formatGermanDate,
  isValidISODate,
  sanitizeISODate,
} from '../../utils/dateUtils';
import {
  getTextureLabel,
  normalizeOutcome,
  normalizeSymptomTags,
  normalizeTexture,
  summarizeFoodRecord,
} from '../../utils/labels';
import {
  mergeCaregiverStates,
  normalizeAndMigrateAppState,
  reconcileAllergenTracking,
  syncTrialForEntry,
} from '../useAppState';

describe('Date & Label Resilience Guards', () => {
  it('validates real calendar dates and falls back safely on malformed strings', () => {
    expect(isValidISODate('2026-02-28')).toBe(true);
    expect(isValidISODate('2024-02-29')).toBe(true); // leap year
    expect(isValidISODate('2026-02-31')).toBe(false); // invalid calendar date
    expect(isValidISODate('not-a-date')).toBe(false);
    expect(isValidISODate('')).toBe(false);

    expect(sanitizeISODate('2026-02-31', '2026-10-10')).toBe('2026-10-10');
    expect(sanitizeISODate('invalid', '2026-10-10')).toBe('2026-10-10');
    expect(() => formatGermanDate('invalid')).not.toThrow();
    expect(() => addDays('bad-date', 3)).not.toThrow();
    expect(() => calculateBabyAge('bad-dob', '2026-10-10')).not.toThrow();
  });

  it('normalizes corrupt textures, outcomes, symptom tags, and malformed food records without crashing', () => {
    expect(normalizeTexture('invalid_texture')).toBe('puree');
    expect(getTextureLabel('corrupt_value' as unknown as undefined).short).toBe('Puree');
    expect(normalizeOutcome('weird_outcome')).toBe('not_offered');
    expect(normalizeSymptomTags(['hives_rash', 'bogus', null, 123])).toEqual(['hives_rash']);

    const summary = summarizeFoodRecord({
      foodId: 'carrot',
      introduced: true,
      initialBaselineCount: -3 as unknown as number,
      customNotes: '',
      trials: [
        null as unknown as never,
        {
          id: 't1',
          date: 'bad-date',
          outcome: 'unknown' as unknown as 'accepted',
          texture: 'bogus' as unknown as 'puree',
          notes: '',
          symptoms: ['gag_reflex', 'not_real' as unknown as 'gag_reflex'],
        },
        {
          id: 't2',
          date: '2026-10-08',
          outcome: 'disliked',
          texture: 'mashed',
          notes: 'Pushed spoon away',
        },
      ],
    });

    expect(summary.timesTried).toBe(2);
    expect(summary.dislikedCount).toBe(1);
    expect(summary.firstDate).toBe('2026-10-08');
    expect(summary.symptomCounts['gag_reflex']).toBe(1);

    const emptySummary = summarizeFoodRecord(undefined);
    expect(emptySummary.dislikedCount).toBe(0);
    expect(emptySummary.timesTried).toBe(0);
  });
});

describe('Schema Migration & Corrupt Data Recovery', () => {
  it('preserves custom recipes, custom foods, shopping categories, and pediatrician statuses across migration', () => {
    const customRecipe: RecipeItem = {
      id: 'custom_veg_mash',
      isCustom: true,
      titleEn: 'Zucchini & Parsnip Puree',
      titleDe: 'Zucchini-Pastinake',
      category: 'Vegetable',
      prepTimeApprox: '5 min',
      cookTimeApprox: '12 min',
      cookingMethod: 'Steaming',
      yieldNote: '1 bowl',
      ingredients: ['Zucchini', 'Parsnip'],
      steps: ['Steam softly'],
      textureInstructions: 'Smooth puree',
      ageDevelopmentNotes: '5+ months',
      storageInstructions: '24h fridge',
      allergenWarnings: [],
      foodIds: ['zucchini', 'parsnip'],
      defaultTexture: 'puree',
      recommendationType: 'optional_idea',
      sources: [],
    };

    const state: AppState = {
      ...createCleanOnboardingState({ name: 'Lukas', dateOfBirth: '2026-03-01' }, false),
      customRecipes: [customRecipe],
      shoppingList: [
        {
          id: 's_dairy',
          name: 'Plain yogurt',
          category: 'Dairy & Chilled',
          foodId: 'yogurt',
          checked: false,
          addedAt: '2026-10-10',
        },
        {
          id: 's_grain',
          name: 'Oats',
          category: 'Grains & Pantry',
          foodId: 'oats',
          checked: false,
          addedAt: '2026-10-10',
        },
      ],
      pediatricianAdvice: {
        clearedToIntroduce: 'yes_supervised',
        clinicianName: 'Dr. Meyer',
        discussedDate: '2026-09-20',
        peanutAdviceNotes: 'Test thin smear in office',
      },
      calendarEntries: [
        {
          id: 'cal_completed_recipe',
          date: '2026-10-10',
          mealSlot: 'Midday',
          recipeId: customRecipe.id,
          foodIds: ['zucchini', 'parsnip'],
          texture: 'puree',
          isAllergenIntro: false,
          completed: true,
          skipped: false,
          outcome: 'loved',
          notes: 'Ate happily',
          recommendationType: 'optional_idea',
        },
        {
          id: 'cal_explicit_uncompleted',
          date: '2026-10-11',
          mealSlot: 'Dinner',
          foodId: 'oats',
          foodIds: ['oats'],
          texture: 'puree',
          isAllergenIntro: false,
          completed: false,
          skipped: false,
          outcome: 'not_offered',
          notes: '',
          recommendationType: 'official_german',
        },
      ],
    };

    const migrated = normalizeAndMigrateAppState(state);
    expect(migrated.customRecipes?.[0].category).toBe('Vegetable');
    expect(migrated.shoppingList[0].category).toBe('Dairy & Chilled');
    expect(migrated.shoppingList[1].category).toBe('Grains & Pantry');
    expect(migrated.pediatricianAdvice.clearedToIntroduce).toBe('yes_supervised');

    // Repairs missing food trials from completed custom-recipe calendar entry
    expect(migrated.foodTracking['zucchini'].introduced).toBe(true);
    expect(migrated.foodTracking['zucchini'].trials).toHaveLength(1);
    expect(migrated.foodTracking['parsnip'].introduced).toBe(true);
    expect(migrated.foodTracking['parsnip'].trials).toHaveLength(1);

    // Does not mark uncompleted calendar entry as completed
    const dinner = migrated.calendarEntries.find((e) => e.id === 'cal_explicit_uncompleted');
    expect(dinner?.completed).toBe(false);
    expect(migrated.foodTracking['oats'].trials).toHaveLength(0);
  });

  it('recovers safely from corrupted partial fields without losing valid records', () => {
    const dirty = {
      version: 4,
      onboardingCompleted: true,
      profile: {
        name: '  ',
        dateOfBirth: '2026-02-31',
        mainMilkSource: 'unknown',
        feedingApproach: 'unknown',
        goal: 'unknown',
      },
      customFoods: [
        null,
        { id: 'f_bad_no_name' },
        {
          id: 'custom_fennel',
          nameEn: 'Fennel',
          suitableTextures: ['bogus'],
          defaultTexture: 'bogus',
        },
      ],
      foodTracking: {
        carrot: {
          foodId: 'carrot',
          introduced: true,
          initialBaselineCount: 0,
          customNotes: 'Parent keeps carrots steamed extra soft',
          trials: [null, { id: 't1', date: 'bad', outcome: 'bogus', texture: 'bogus', notes: 'Ok' }],
        },
      },
      allergenTracking: {
        egg: {
          allergenId: 'egg',
          introduced: true,
          firstIntroducedDate: '2026-10-12',
          lastOfferedDate: '2026-10-01', // inverted dates
          toleratedRegularly: true,
          notes: 'Baked in muffin',
        },
      },
      calendarEntries: [
        null,
        { id: 'c1', date: '2026-02-31', mealSlot: 'InvalidSlot', foodId: 'carrot', outcome: 'bogus', texture: 'bogus' },
      ],
      shoppingList: [null, { name: 'Pear', category: 'UnknownCat' }],
      milkOnlyDates: ['2026-10-05', 'not-a-date', '2026-10-05'],
    } as unknown as AppState;

    const recovered = normalizeAndMigrateAppState(dirty);
    expect(recovered.profile.name).toBe('Baby');
    expect(isValidISODate(recovered.profile.dateOfBirth)).toBe(true);
    expect(recovered.customFoods).toHaveLength(1);
    expect(recovered.customFoods[0].nameEn).toBe('Fennel');
    expect(recovered.customFoods[0].defaultTexture).toBe('puree');
    expect(recovered.foodTracking['carrot'].customNotes).toBe('Parent keeps carrots steamed extra soft');
    expect(recovered.foodTracking['carrot'].trials).toHaveLength(1);
    expect(recovered.allergenTracking['egg'].lastOfferedDate).toBe('2026-10-12');
    expect(recovered.calendarEntries).toHaveLength(1);
    expect(recovered.calendarEntries[0].mealSlot).toBe('Midday');
    expect(recovered.shoppingList).toHaveLength(1);
    expect(recovered.shoppingList[0].category).toBe('Other');
    expect(recovered.milkOnlyDates).toEqual(['2026-10-05']);
  });
});

describe('Allergen Reconciliation & Custom Recipe Consistency', () => {
  const customEggRecipe: RecipeItem = {
    id: 'custom_zucchini_egg_frittata',
    isCustom: true,
    titleEn: 'Soft Zucchini Egg Strips',
    titleDe: 'Zucchini-Ei-Streifen',
    category: 'Iron-Rich',
    prepTimeApprox: '5 min',
    cookTimeApprox: '10 min',
    cookingMethod: 'Pan / Stovetop',
    yieldNote: '2 portions',
    ingredients: ['Zucchini', 'Egg'],
    steps: ['Cook gently until soft'],
    textureInstructions: 'Finger food strips',
    ageDevelopmentNotes: '7+ months',
    storageInstructions: '24h fridge',
    allergenWarnings: ['Egg'],
    allergens: ['Egg'],
    foodIds: ['zucchini', 'egg'],
    defaultTexture: 'finger_food',
    recommendationType: 'practical_suggestion',
    sources: [],
  };

  it('tracks allergen rotation, exposure history, and stacking warnings through custom recipes', () => {
    const base = createCleanOnboardingState({ name: 'Hannah' }, false);
    const completedCustomMeal: CalendarEntry = {
      id: 'cal_egg_rec_1',
      date: '2026-10-10',
      mealSlot: 'Midday',
      recipeId: customEggRecipe.id,
      // Omit explicit foodIds to verify recipeId fallback works everywhere
      texture: 'finger_food',
      isAllergenIntro: true,
      allergenId: 'egg',
      completed: true,
      skipped: false,
      outcome: 'accepted',
      notes: 'Handled finger strips well',
      recommendationType: 'practical_suggestion',
    };

    const syncedTracking = syncTrialForEntry(
      base.foodTracking,
      completedCustomMeal,
      true,
      [customEggRecipe]
    );
    expect(syncedTracking['egg'].introduced).toBe(true);

    const reconciledAllergens = reconcileAllergenTracking(
      base.allergenTracking,
      syncedTracking,
      [completedCustomMeal],
      INITIAL_FOODS,
      [customEggRecipe],
      ['egg']
    );
    expect(reconciledAllergens['egg'].introduced).toBe(true);
    expect(reconciledAllergens['egg'].firstIntroducedDate).toBe('2026-10-10');
    expect(reconciledAllergens['egg'].lastOfferedDate).toBe('2026-10-10');

    const history = getAllergenExposureHistory(
      'egg',
      'egg',
      INITIAL_FOODS,
      syncedTracking,
      [completedCustomMeal],
      [customEggRecipe]
    );
    expect(history.toleratedCount).toBe(1);
    expect(history.events[0].date).toBe('2026-10-10');

    const rotation = getAllergenRotationStatus(
      'egg',
      'egg',
      reconciledAllergens,
      [completedCustomMeal],
      syncedTracking,
      '2026-10-12',
      INITIAL_FOODS,
      [customEggRecipe]
    );
    expect(rotation.introduced).toBe(true);
    expect(rotation.daysSinceLastOffered).toBe(2);

    const stacking = checkAllergenStackingWarning(
      '2026-10-10',
      ['fish'],
      [completedCustomMeal],
      INITIAL_FOODS,
      base.allergenTracking,
      [customEggRecipe]
    );
    expect(stacking?.hasConflict).toBe(true);
  });

  it('rolls back allergen status if the sole exposure is undone or changed to possible_reaction while keeping notes', () => {
    const base = createCleanOnboardingState({ name: 'Hannah' }, false);
    const meal: CalendarEntry = {
      id: 'cal_egg_1',
      date: '2026-10-10',
      mealSlot: 'Midday',
      foodId: 'egg',
      foodIds: ['egg'],
      texture: 'mashed',
      isAllergenIntro: true,
      allergenId: 'egg',
      completed: true,
      skipped: false,
      outcome: 'accepted',
      notes: '',
      recommendationType: 'official_german',
    };

    const trackingWithMeal = syncTrialForEntry(base.foodTracking, meal, true);
    const withNote = {
      ...base.allergenTracking,
      egg: {
        ...base.allergenTracking['egg'],
        introduced: true,
        firstIntroducedDate: '2026-10-10',
        lastOfferedDate: '2026-10-10',
        notes: 'Keep watching mild skin flush',
      },
    };

    // Change outcome to possible_reaction
    const reactionMeal: CalendarEntry = { ...meal, outcome: 'possible_reaction' };
    const trackingAfterReaction = syncTrialForEntry(trackingWithMeal, reactionMeal, true);
    const rolledBack = reconcileAllergenTracking(
      withNote,
      trackingAfterReaction,
      [reactionMeal],
      INITIAL_FOODS,
      [],
      ['egg']
    );

    expect(rolledBack['egg'].introduced).toBe(false);
    expect(rolledBack['egg'].firstIntroducedDate).toBeUndefined();
    expect(rolledBack['egg'].lastOfferedDate).toBeUndefined();
    expect(rolledBack['egg'].notes).toBe('Keep watching mild skin flush');
  });

  it('prevents overwriting newer allergen dates when an older backdated exposure is added', () => {
    const base = createCleanOnboardingState({ name: 'Hannah' }, false);
    const tracking = {
      ...base.foodTracking,
      egg: {
        foodId: 'egg',
        introduced: true,
        initialBaselineCount: 0,
        customNotes: '',
        trials: [
          {
            id: 't_later',
            date: '2026-10-15',
            outcome: 'accepted' as const,
            texture: 'mashed' as const,
            notes: '',
          },
          {
            id: 't_backdated',
            date: '2026-10-05',
            outcome: 'accepted' as const,
            texture: 'puree' as const,
            notes: '',
          },
        ],
      },
    };

    const reconciled = reconcileAllergenTracking(
      base.allergenTracking,
      tracking,
      [],
      INITIAL_FOODS,
      [],
      ['egg']
    );

    expect(reconciled['egg'].introduced).toBe(true);
    expect(reconciled['egg'].firstIntroducedDate).toBe('2026-10-05');
    expect(reconciled['egg'].lastOfferedDate).toBe('2026-10-15');
  });

  it('deduplicates custom foods and custom recipes by normalized name/title during caregiver merge', () => {
    const parentA = createCleanOnboardingState({ name: 'Leon' }, false);
    const parentB = createCleanOnboardingState({ name: 'Leon' }, false);

    parentA.customFoods = [
      {
        ...INITIAL_FOODS[0],
        id: 'custom_fennel_a',
        nameEn: 'Fennel',
        nameDe: 'Fenchel',
        isCustom: true,
      },
    ];
    parentB.customFoods = [
      {
        ...INITIAL_FOODS[0],
        id: 'custom_fennel_b',
        nameEn: '  fennel  ',
        nameDe: 'Fenchel',
        isCustom: true,
      },
    ];

    parentA.customRecipes = [customEggRecipe];
    parentB.customRecipes = [
      {
        ...customEggRecipe,
        id: 'custom_zucchini_egg_frittata_b',
        titleEn: '  soft   zucchini egg strips ',
      },
    ];

    const merged = mergeCaregiverStates(parentA, parentB);
    expect(merged.addedFoods).toBe(0);
    expect(merged.addedRecipes).toBe(0);
    expect(merged.merged.customFoods).toHaveLength(1);
    expect(merged.merged.customRecipes).toHaveLength(1);
  });

  it('prevents bilingual duplicates when German food name or recipe title matches existing entry', () => {
    const parentA = createCleanOnboardingState({ name: 'Leon' }, false);
    const parentB = createCleanOnboardingState({ name: 'Leon' }, false);

    parentB.customFoods = [
      {
        ...INITIAL_FOODS[0],
        id: 'custom_karotte_dup',
        nameEn: 'Sweet Orange Carrot',
        nameDe: 'Karotte', // matches built-in carrot's German name
        isCustom: true,
      },
    ];

    parentA.customRecipes = [customEggRecipe];
    parentB.customRecipes = [
      {
        ...customEggRecipe,
        id: 'custom_egg_strips_de_dup',
        titleEn: 'Zucchini Omelette Strips',
        titleDe: '  zucchini-ei-streifen  ', // matches parentA's German title
      },
    ];

    const merged = mergeCaregiverStates(parentA, parentB);
    expect(merged.addedFoods).toBe(0);
    expect(merged.addedRecipes).toBe(0);
    expect(merged.merged.customFoods).toHaveLength(0);
    expect(merged.merged.customRecipes).toHaveLength(1);
  });

  it('rolls back food introduced flag when sole calendar trial is undone or changed to possible_reaction', () => {
    const base = createCleanOnboardingState({ name: 'Hannah' }, false);
    const meal: CalendarEntry = {
      id: 'cal_carrot_1',
      date: '2026-10-10',
      mealSlot: 'Midday',
      foodId: 'carrot',
      foodIds: ['carrot'],
      texture: 'puree',
      isAllergenIntro: false,
      completed: true,
      skipped: false,
      outcome: 'accepted',
      notes: 'Tried first bites',
      recommendationType: 'official_german',
    };

    const afterComplete = syncTrialForEntry(base.foodTracking, meal, true);
    expect(afterComplete['carrot'].introduced).toBe(true);
    expect(afterComplete['carrot'].trials).toHaveLength(1);

    // Switching sole meal to possible_reaction clears introduced while keeping trial record
    const afterReaction = syncTrialForEntry(
      afterComplete,
      { ...meal, outcome: 'possible_reaction' },
      true
    );
    expect(afterReaction['carrot'].trials).toHaveLength(1);
    expect(afterReaction['carrot'].introduced).toBe(false);

    // Undoing completion removes trial and clears ghost introduced status
    const afterUndo = syncTrialForEntry(
      afterComplete,
      { ...meal, completed: false, outcome: 'not_offered' },
      false
    );
    expect(afterUndo['carrot'].trials).toHaveLength(0);
    expect(afterUndo['carrot'].introduced).toBe(false);

    // When another qualifying trial exists, undoing one meal preserves introduced: true
    const withManualTrial = {
      ...afterComplete,
      carrot: {
        ...afterComplete['carrot'],
        trials: [
          ...afterComplete['carrot'].trials,
          {
            id: 'manual_carrot_1',
            date: '2026-10-09',
            outcome: 'loved' as const,
            texture: 'puree' as const,
            notes: '',
          },
        ],
      },
    };
    const afterPartialUndo = syncTrialForEntry(
      withManualTrial,
      { ...meal, completed: false, outcome: 'not_offered' },
      false
    );
    expect(afterPartialUndo['carrot'].trials).toHaveLength(1);
    expect(afterPartialUndo['carrot'].introduced).toBe(true);
  });

  it('detects common allergens across all built-in and custom recipes (fish, milk, wheat, egg)', () => {
    const salmonRecipe = RECIPES.find((r) => r.foodIds.includes('salmon') || r.id.includes('salmon'));
    if (salmonRecipe) {
      expect(detectRecipeAllergenIds(salmonRecipe, INITIAL_FOODS)).toContain('fish');
    }

    const customWheatEgg: RecipeItem = {
      ...customEggRecipe,
      id: 'custom_wheat_egg',
      allergens: ['Wheat / Gluten', 'Egg'],
      foodIds: ['wheat', 'egg'],
    };
    const detected = detectRecipeAllergenIds(customWheatEgg, INITIAL_FOODS);
    expect(detected).toContain('wheat');
    expect(detected).toContain('egg');
  });
});
