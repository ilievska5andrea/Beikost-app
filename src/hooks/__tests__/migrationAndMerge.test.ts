import { describe, expect, it } from 'vitest';
import {
  createCleanOnboardingState,
  createFreshAppState,
  createInitialAppState,
} from '../../data/initialPlan';
import { AppState, CalendarEntry, RecipeItem } from '../../types';
import {
  mergeCaregiverStates,
  normalizeAndMigrateAppState,
  syncTrialForEntry,
} from '../useAppState';

describe('State Initialization & Schema Migration', () => {
  it('starts createFreshAppState completely clean at onboarding with zero logs or calendar entries', () => {
    const fresh = createFreshAppState();
    expect(fresh.onboardingCompleted).toBe(false);
    expect(fresh.calendarEntries).toHaveLength(0);
    expect(fresh.customFoods).toHaveLength(0);
    expect(fresh.customRecipes).toHaveLength(0);
    expect(fresh.shoppingList).toHaveLength(0);
    expect(Object.values(fresh.foodTracking).every((r) => !r.introduced && r.trials.length === 0)).toBe(true);
    expect(Object.values(fresh.allergenTracking).every((a) => !a.introduced && !a.toleratedRegularly)).toBe(true);
  });

  it('keeps clean onboarding free of pre-seeded sample trials while initial demo state has them', () => {
    const clean = createCleanOnboardingState({ name: 'Mila' }, true);
    expect(clean.onboardingCompleted).toBe(true);
    expect(clean.foodTracking['carrot'].introduced).toBe(false);
    expect(clean.foodTracking['carrot'].trials).toHaveLength(0);
    expect(clean.calendarEntries.every((e) => !e.completed)).toBe(true);

    const demo = createInitialAppState({ name: 'Leon' });
    expect(demo.foodTracking['carrot'].introduced).toBe(true);
    expect(demo.foodTracking['carrot'].trials.length).toBeGreaterThan(0);
  });

  it('migrates legacy state safely and preserves customRecipes', () => {
    const customRecipe: RecipeItem = {
      id: 'custom_pumpkin_oats',
      isCustom: true,
      titleEn: 'Warm Pumpkin Oats',
      titleDe: 'Kürbis-Haferbrei',
      category: 'Porridge',
      prepTimeApprox: '5 min',
      cookTimeApprox: '10 min',
      cookingMethod: 'Stovetop',
      yieldNote: '1 bowl',
      ingredients: ['Oats', 'Pumpkin'],
      steps: ['Cook oats with soft pumpkin puree'],
      textureInstructions: 'Smooth porridge',
      ageDevelopmentNotes: '6+ months',
      storageInstructions: 'Serve warm',
      allergenWarnings: [],
      foodIds: ['oats', 'pumpkin'],
      defaultTexture: 'puree',
      recommendationType: 'practical_suggestion',
      sources: [],
    };

    const legacy = {
      version: 2,
      profile: {
        name: '  Mia ',
        dateOfBirth: '2026-02-01',
        mainMilkSource: 'Muttermilch / Stillen',
        feedingApproach: 'Nur Brei',
        goal: 'Eisentage stärken',
      },
      calendarEntries: [],
      foodTracking: {},
      allergenTracking: {},
      pediatricianAdvice: {
        peanutAdviceNotes: 'Okay at home',
        discussedDate: '2026-08-01',
        clinicianName: 'Dr. Weber',
        clearedToIntroduce: 'yes_at_home',
      },
      customFoods: [],
      customRecipes: [customRecipe],
      shoppingList: [],
    } as unknown as AppState;

    const migrated = normalizeAndMigrateAppState(legacy);
    expect(migrated.version).toBe(4);
    expect(migrated.profile.name).toBe('Mia');
    expect(migrated.customRecipes).toHaveLength(1);
    expect(migrated.customRecipes?.[0].isCustom).toBe(true);
    expect(migrated.foodTracking['carrot']).toBeDefined();
    expect(migrated.allergenTracking['peanut']).toBeDefined();
  });
});

describe('syncTrialForEntry with Custom Recipes', () => {
  it('adds and removes trials across all foodIds of a custom recipe', () => {
    const customRecipe: RecipeItem = {
      id: 'custom_apple_oats',
      isCustom: true,
      titleEn: 'Apple Oat Mash',
      titleDe: 'Apfel-Hafer-Brei',
      category: 'Porridge',
      prepTimeApprox: '5 min',
      cookTimeApprox: '8 min',
      cookingMethod: 'Boiling',
      yieldNote: '1 bowl',
      ingredients: ['Oats', 'Apple'],
      steps: ['Cook softly'],
      textureInstructions: 'Smooth',
      ageDevelopmentNotes: '6+ months',
      storageInstructions: 'Fresh',
      allergenWarnings: [],
      foodIds: ['oats', 'apple'],
      defaultTexture: 'puree',
      recommendationType: 'practical_suggestion',
      sources: [],
    };

    const clean = createCleanOnboardingState({ name: 'Noah' }, false);
    const completedEntry: CalendarEntry = {
      id: 'cal_custom_1',
      date: '2026-10-10',
      mealSlot: 'Breakfast',
      recipeId: customRecipe.id,
      texture: 'puree',
      isAllergenIntro: false,
      completed: true,
      skipped: false,
      outcome: 'loved',
      notes: 'Ate eagerly',
      recommendationType: 'practical_suggestion',
    };

    const afterComplete = syncTrialForEntry(
      clean.foodTracking,
      completedEntry,
      true,
      [customRecipe]
    );
    expect(afterComplete['oats'].introduced).toBe(true);
    expect(afterComplete['oats'].trials).toHaveLength(1);
    expect(afterComplete['apple'].trials).toHaveLength(1);

    const afterUndo = syncTrialForEntry(
      afterComplete,
      { ...completedEntry, completed: false, outcome: 'not_offered' },
      false,
      [customRecipe]
    );
    expect(afterUndo['oats'].trials).toHaveLength(0);
    expect(afterUndo['apple'].trials).toHaveLength(0);
  });
});

describe('Caregiver Merge', () => {
  it('merges partner meals, food trials, allergen dates, shopping items, and custom recipes without duplicates', () => {
    const parentA = createCleanOnboardingState({ name: 'Leon' }, false);
    const parentB = createCleanOnboardingState({ name: 'Leon' }, false);

    parentA.calendarEntries = [
      {
        id: 'meal_shared',
        date: '2026-10-10',
        mealSlot: 'Midday',
        foodId: 'carrot',
        foodIds: ['carrot'],
        texture: 'puree',
        isAllergenIntro: false,
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
        recommendationType: 'official_german',
      },
    ];

    parentB.calendarEntries = [
      // Same meal ID already logged by partner B
      {
        id: 'meal_shared',
        date: '2026-10-10',
        mealSlot: 'Midday',
        foodId: 'carrot',
        foodIds: ['carrot'],
        texture: 'puree',
        isAllergenIntro: false,
        completed: true,
        skipped: false,
        outcome: 'loved',
        notes: 'Finished whole bowl with dad',
        recommendationType: 'official_german',
      },
      // New dinner meal added by partner B
      {
        id: 'meal_partner_new',
        date: '2026-10-10',
        mealSlot: 'Dinner',
        foodId: 'oats',
        foodIds: ['oats'],
        texture: 'puree',
        isAllergenIntro: false,
        completed: true,
        skipped: false,
        outcome: 'accepted',
        notes: '',
        recommendationType: 'official_german',
      },
    ];

    parentB.foodTracking['egg'] = {
      foodId: 'egg',
      introduced: true,
      initialBaselineCount: 0,
      customNotes: 'Well cooked omelet strip',
      trials: [
        {
          id: 'trial_partner_egg',
          date: '2026-10-10',
          outcome: 'accepted',
          texture: 'finger_food',
          notes: '',
        },
      ],
    };

    parentB.allergenTracking['egg'] = {
      allergenId: 'egg',
      introduced: true,
      firstIntroducedDate: '2026-10-10',
      lastOfferedDate: '2026-10-10',
      toleratedRegularly: false,
      notes: 'No skin redness',
    };

    parentA.shoppingList = [
      {
        id: 's1',
        name: 'Carrot',
        category: 'Produce',
        foodId: 'carrot',
        checked: false,
        addedAt: '2026-10-09',
      },
    ];
    parentB.shoppingList = [
      // Duplicate carrot should not be re-added
      {
        id: 's_dup',
        name: 'Carrot',
        category: 'Produce',
        foodId: 'carrot',
        checked: false,
        addedAt: '2026-10-10',
      },
      {
        id: 's2',
        name: 'Salmon',
        category: 'Meat & Fish',
        foodId: 'salmon',
        checked: false,
        addedAt: '2026-10-10',
      },
    ];

    parentB.customRecipes = [
      {
        id: 'custom_partner_rec',
        isCustom: true,
        titleEn: 'Dad Lentil Soup',
        titleDe: 'Linsensuppe',
        category: 'Iron-Rich',
        prepTimeApprox: '5 min',
        cookTimeApprox: '15 min',
        cookingMethod: 'Boiling',
        yieldNote: '1 bowl',
        ingredients: ['Red lentils'],
        steps: ['Cook softly'],
        textureInstructions: 'Mash softly',
        ageDevelopmentNotes: '7+ months',
        storageInstructions: '24h fridge',
        allergenWarnings: [],
        foodIds: ['red_lentils'],
        defaultTexture: 'mashed',
        recommendationType: 'practical_suggestion',
        sources: [],
      },
    ];

    const res = mergeCaregiverStates(parentA, parentB);
    expect(res.addedMeals).toBe(1);
    expect(res.addedTrials).toBe(3);
    expect(res.addedShopping).toBe(1);
    expect(res.addedRecipes).toBe(1);

    const updatedShared = res.merged.calendarEntries.find((e) => e.id === 'meal_shared');
    expect(updatedShared?.completed).toBe(true);
    expect(updatedShared?.outcome).toBe('loved');

    expect(res.merged.foodTracking['carrot'].introduced).toBe(true);
    expect(res.merged.foodTracking['carrot'].trials).toHaveLength(1);
    expect(res.merged.foodTracking['oats'].introduced).toBe(true);
    expect(res.merged.foodTracking['oats'].trials).toHaveLength(1);
    expect(res.merged.foodTracking['egg'].introduced).toBe(true);
    expect(res.merged.allergenTracking['egg'].firstIntroducedDate).toBe('2026-10-10');
    expect(res.merged.shoppingList).toHaveLength(2);
    expect(res.merged.customRecipes).toHaveLength(1);
  });
});
