import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { INITIAL_FOODS } from '../../data/foods';
import {
  getFoodPhotoUrl,
  getMealHeroPhoto,
  getRecipePhotoUrl,
} from '../../data/foodImages';
import {
  detectRecipeAllergenIds,
  getRecipeById,
  mergeRecipes,
  RECIPES,
} from '../../data/recipes';
import { createCleanOnboardingState } from '../../data/initialPlan';
import { CalendarEntry, RecipeItem } from '../../types';
import {
  checkAllergenStackingWarning,
  getAllergenExposureHistory,
  getAllergenRotationStatus,
  getAllergensOnDate,
} from '../allergenUtils';
import {
  addDays,
  calculateBabyAge,
  formatGermanDate,
  parseISODate,
  toISODate,
} from '../dateUtils';
import {
  analyzeIronAndNutrients,
  findMatchingRecipeForFoods,
  generateProgressionRecommendations,
} from '../recommendationUtils';
import { extractShoppingItemsForDateRange } from '../shoppingUtils';

describe('Photo & Asset Coverage', () => {
  it('resolves a real local photo file for all 111 built-in foods', () => {
    expect(INITIAL_FOODS.length).toBeGreaterThanOrEqual(111);
    for (const food of INITIAL_FOODS) {
      const url = getFoodPhotoUrl(food.id, food.category, food.nameEn);
      expect(url, `Missing photo URL for food ${food.id}`).toBeTruthy();
      const diskPath = path.join(process.cwd(), url!.replace(/^\//, ''));
      expect(
        fs.existsSync(diskPath),
        `Photo file missing on disk for ${food.id}: ${diskPath}`
      ).toBe(true);
    }
  });

  it('resolves a real local photo file for all 49 built-in recipes', () => {
    expect(RECIPES.length).toBeGreaterThanOrEqual(49);
    for (const recipe of RECIPES) {
      const url = getRecipePhotoUrl(recipe, INITIAL_FOODS);
      expect(url, `Missing photo URL for recipe ${recipe.id}`).toBeTruthy();
      const diskPath = path.join(process.cwd(), url!.replace(/^\//, ''));
      expect(
        fs.existsSync(diskPath),
        `Photo file missing on disk for ${recipe.id}: ${diskPath}`
      ).toBe(true);
    }
  });

  it('resolves fallback photos for custom foods and custom recipes', () => {
    expect(getFoodPhotoUrl('custom_blue_1', 'Fruits', 'Wild Blueberry Bowl')).toContain('berries');
    expect(getFoodPhotoUrl('custom_salmon_1', 'Fish', 'Roasted Trout')).toContain('salmon');

    const customRecipe: RecipeItem = {
      id: 'custom_rec_salmon',
      isCustom: true,
      titleEn: 'Salmon & Sweet Potato Bake',
      titleDe: 'Lachs-Süßkartoffel-Auflauf',
      category: 'Iron-Rich',
      prepTimeApprox: '10 min',
      cookTimeApprox: '20 min',
      cookingMethod: 'Baking',
      yieldNote: '2 portions',
      ingredients: ['Salmon', 'Sweet potato'],
      steps: ['Bake until tender'],
      textureInstructions: 'Flake salmon finely',
      ageDevelopmentNotes: '7+ months',
      storageInstructions: 'Use within 24h',
      allergenWarnings: [],
      foodIds: ['sweet_potato', 'salmon'],
      defaultTexture: 'mashed',
      recommendationType: 'practical_suggestion',
      sources: [],
    };

    const url = getRecipePhotoUrl(customRecipe, INITIAL_FOODS);
    expect(url).toContain('salmon');

    const mealPhoto = getMealHeroPhoto(
      {
        id: 'cal_test_1',
        date: '2026-10-10',
        mealSlot: 'Midday',
        recipeId: customRecipe.id,
        foodIds: [],
        texture: 'mashed',
        isAllergenIntro: true,
        allergenId: 'fish',
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
        recommendationType: 'practical_suggestion',
      },
      INITIAL_FOODS,
      [customRecipe]
    );
    expect(mealPhoto).toBe(url);
  });
});

describe('Recipe & Allergen Detection', () => {
  it('merges custom recipes ahead of built-ins without duplicates', () => {
    const custom: RecipeItem = {
      ...RECIPES[0],
      id: 'custom_pear_mash',
      titleEn: 'Custom Warm Pear',
      isCustom: true,
    };
    const merged = mergeRecipes([custom]);
    expect(merged[0].id).toBe('custom_pear_mash');
    expect(merged.length).toBe(RECIPES.length + 1);
    expect(getRecipeById('custom_pear_mash', [custom])?.titleEn).toBe('Custom Warm Pear');
  });

  it('detects all 8 EU common allergens from strings or linked foods', () => {
    expect(detectRecipeAllergenIds({ id: 'r1', allergens: ['Dairy / Milk'], foodIds: [] })).toContain('milk');
    expect(detectRecipeAllergenIds({ id: 'r2', allergens: ['Hen Egg'], foodIds: [] })).toContain('egg');
    expect(detectRecipeAllergenIds({ id: 'r3', allergens: ['Atlantic Salmon'], foodIds: [] })).toContain('fish');
    expect(detectRecipeAllergenIds({ id: 'r4', allergens: ['Peanut'], foodIds: [] })).toContain('peanut');
    expect(detectRecipeAllergenIds({ id: 'r5', allergens: ['Almond (tree nut)'], foodIds: [] })).toContain('tree_nuts');
    expect(detectRecipeAllergenIds({ id: 'r6', allergens: ['Wheat / Gluten'], foodIds: [] })).toContain('wheat');
    expect(detectRecipeAllergenIds({ id: 'r7', allergens: ['Soy'], foodIds: [] })).toContain('soy');
    expect(detectRecipeAllergenIds({ id: 'r8', allergens: ['Sesame tahini'], foodIds: [] })).toContain('sesame');

    const viaFoodIds = detectRecipeAllergenIds(
      { id: 'custom_multi', allergens: [], foodIds: ['egg', 'sesame'] },
      INITIAL_FOODS
    );
    expect(viaFoodIds).toEqual(expect.arrayContaining(['egg', 'sesame']));
  });
});

describe('Date Utilities', () => {
  it('formats German dates, adds days cleanly, and calculates baby age', () => {
    expect(formatGermanDate('2026-04-09')).toBe('09.04.2026');
    expect(addDays('2026-02-27', 3)).toBe('2026-03-02');
    expect(toISODate(parseISODate('2026-08-15'))).toBe('2026-08-15');

    const age = calculateBabyAge('2026-01-15', '2026-07-20');
    expect(age.months).toBe(6);
    expect(age.days).toBe(5);
    expect(age.isBeforeBirth).toBe(false);

    const unborn = calculateBabyAge('2026-10-01', '2026-09-01');
    expect(unborn.isBeforeBirth).toBe(true);
  });
});

describe('Shopping List Extraction', () => {
  it('extracts custom recipe ingredients and adds midday rapeseed oil once per meal', () => {
    const customRecipe: RecipeItem = {
      id: 'custom_lentil_carrot',
      isCustom: true,
      titleEn: 'Red Lentil & Carrot Mash',
      titleDe: 'Linsen-Karotten-Brei',
      category: 'Iron-Rich',
      prepTimeApprox: '5 min',
      cookTimeApprox: '15 min',
      cookingMethod: 'Boiling',
      yieldNote: '1 portion',
      ingredients: ['Red lentils', 'Carrot'],
      steps: ['Simmer until soft'],
      textureInstructions: 'Mash softly',
      ageDevelopmentNotes: '7+ months',
      storageInstructions: '24h fridge',
      allergenWarnings: [],
      foodIds: ['red_lentils', 'carrot'],
      defaultTexture: 'mashed',
      recommendationType: 'practical_suggestion',
      sources: [],
    };

    const entries: CalendarEntry[] = [
      {
        id: 'e1',
        date: '2026-10-10',
        mealSlot: 'Midday',
        recipeId: customRecipe.id,
        foodId: 'red_lentils',
        foodIds: ['red_lentils', 'carrot'],
        texture: 'mashed',
        isAllergenIntro: false,
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
        recommendationType: 'practical_suggestion',
      },
      {
        id: 'e2',
        date: '2026-10-11',
        mealSlot: 'Dinner',
        recipeId: 'recipe_milk_cereal_porridge',
        foodId: 'milk_porridge',
        foodIds: ['milk_porridge', 'oats', 'apple'],
        texture: 'puree',
        isAllergenIntro: true,
        allergenId: 'milk',
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
        recommendationType: 'official_german',
      },
    ];

    const drafts = extractShoppingItemsForDateRange(
      entries,
      INITIAL_FOODS,
      '2026-10-10',
      3,
      [customRecipe]
    );
    const byFoodId = new Map(drafts.map((d) => [d.foodId, d]));
    expect(byFoodId.get('red_lentils')?.quantity).toBe('1 meal');
    expect(byFoodId.get('carrot')?.quantity).toBe('1 meal');
    expect(byFoodId.get('rapeseed_oil')?.quantity).toBe('1 meal');
    expect(byFoodId.get('milk_porridge')?.quantity).toBe('1 meal');
  });
});

describe('Allergen Stacking, Rotation & Recommendations', () => {
  it('flags two distinct unintroduced allergens on the same date', () => {
    const clean = createCleanOnboardingState({ name: 'Lina' }, false);
    const entries: CalendarEntry[] = [
      {
        id: 'a1',
        date: '2026-10-12',
        mealSlot: 'Midday',
        foodId: 'egg',
        foodIds: ['egg', 'carrot'],
        texture: 'mashed',
        isAllergenIntro: true,
        allergenId: 'egg',
        completed: false,
        skipped: false,
        outcome: 'not_offered',
        notes: '',
        recommendationType: 'official_german',
      },
    ];

    const allergens = getAllergensOnDate('2026-10-12', entries, INITIAL_FOODS);
    expect(allergens).toHaveLength(1);
    expect(allergens[0].allergenId).toBe('egg');

    const conflict = checkAllergenStackingWarning(
      '2026-10-12',
      ['salmon'],
      entries,
      INITIAL_FOODS,
      clean.allergenTracking
    );
    expect(conflict?.hasConflict).toBe(true);
    expect(conflict?.message).toContain('separate days');
  });

  it('tracks allergen rotation status and exposure tolerance', () => {
    const clean = createCleanOnboardingState({ name: 'Lina' }, false);
    const tracking = {
      ...clean.foodTracking,
      egg: {
        foodId: 'egg',
        introduced: true,
        initialBaselineCount: 0,
        customNotes: '',
        trials: [
          { id: 't1', date: '2026-10-01', outcome: 'accepted' as const, texture: 'mashed' as const, notes: '' },
          { id: 't2', date: '2026-10-04', outcome: 'loved' as const, texture: 'mashed' as const, notes: '' },
          { id: 't3', date: '2026-10-08', outcome: 'accepted' as const, texture: 'finger_food' as const, notes: '' },
        ],
      },
    };

    const rotation = getAllergenRotationStatus(
      'egg',
      'egg',
      {
        ...clean.allergenTracking,
        egg: { allergenId: 'egg', introduced: true, toleratedRegularly: true, notes: '' },
      },
      [],
      tracking,
      '2026-10-10',
      INITIAL_FOODS
    );
    expect(rotation.status).toBe('in_rotation');
    expect(rotation.daysSinceLastOffered).toBe(2);

    const exposure = getAllergenExposureHistory('egg', 'egg', INITIAL_FOODS, tracking, []);
    expect(exposure.toleratedCount).toBe(3);
    expect(exposure.repeatedlyTolerated).toBe(true);
  });

  it('matches custom recipes in findMatchingRecipeForFoods and gates peanut recommendations until cleared', () => {
    const custom: RecipeItem = {
      id: 'custom_combo',
      isCustom: true,
      titleEn: 'Avocado Egg Smash',
      titleDe: 'Avocado-Ei',
      category: 'Iron-Rich',
      prepTimeApprox: '5 min',
      cookTimeApprox: '10 min',
      cookingMethod: 'Boiling',
      yieldNote: '1 portion',
      ingredients: ['Avocado', 'Egg'],
      steps: ['Mash together'],
      textureInstructions: 'Smooth mash',
      ageDevelopmentNotes: '7+ months',
      storageInstructions: 'Serve fresh',
      allergenWarnings: ['Egg'],
      foodIds: ['avocado', 'egg'],
      defaultTexture: 'mashed',
      recommendationType: 'practical_suggestion',
      sources: [],
    };

    expect(findMatchingRecipeForFoods(['egg', 'avocado'], [custom])?.id).toBe('custom_combo');

    const clean = createCleanOnboardingState({ name: 'Milo', goal: 'Boost iron intake' }, false);
    const snapshotPending = generateProgressionRecommendations(
      INITIAL_FOODS,
      clean.foodTracking,
      clean.allergenTracking,
      clean.pediatricianAdvice,
      clean.profile,
      '2026-10-10'
    );
    expect(snapshotPending.recommendations.some((r) => r.foodIds.includes('peanut'))).toBe(false);

    const iron = analyzeIronAndNutrients(
      INITIAL_FOODS,
      clean.foodTracking,
      [
        {
          id: 'i1',
          date: '2026-10-09',
          mealSlot: 'Midday',
          foodId: 'beef',
          foodIds: ['beef', 'carrot', 'apple'],
          texture: 'puree',
          isAllergenIntro: false,
          completed: true,
          skipped: false,
          outcome: 'accepted',
          notes: '',
          recommendationType: 'official_german',
        },
      ],
      '2026-10-10'
    );
    expect(iron.hemeIronMealsLast7Days).toBe(1);
    expect(iron.vitaminCPairingsLast7Days).toBe(1);
  });

  it('prioritizes sea fish when none offered in the past 7 days, rotates nutrient vegetables and iron, and writes one-sentence rationales', () => {
    const clean = createCleanOnboardingState({ name: 'Milo', goal: 'Explore variety of foods' }, false);
    const snapshot = generateProgressionRecommendations(
      INITIAL_FOODS,
      clean.foodTracking,
      clean.allergenTracking,
      clean.pediatricianAdvice,
      clean.profile,
      '2026-10-10',
      {
        targetDate: '2026-10-10',
        calendarEntries: [
          {
            id: 'c1',
            date: '2026-10-08',
            mealSlot: 'Midday',
            foodId: 'carrot',
            foodIds: ['carrot', 'potato'],
            texture: 'puree',
            isAllergenIntro: false,
            completed: true,
            skipped: false,
            outcome: 'accepted',
            notes: '',
            recommendationType: 'official_german',
          },
        ],
      }
    );

    expect(snapshot.recommendations.length).toBeGreaterThanOrEqual(4);
    expect(snapshot.recommendations[0].foodIds).toContain('salmon');
    expect(snapshot.recommendations[0].rationale.toLowerCase()).toContain('no fish');
    expect(snapshot.recommendations[0].rationale.toLowerCase()).toContain('german guidelines');

    // Has nutrient vegetable & iron recommendations
    expect(snapshot.recommendations.some((r) => r.priorityTag.includes('Nutrient Vegetable'))).toBe(true);
    expect(snapshot.recommendations.some((r) => r.priorityTag.includes('Iron'))).toBe(true);

    // Every rationale is strictly one sentence
    for (const rec of snapshot.recommendations) {
      const trimmed = rec.rationale.trim();
      expect(trimmed.length).toBeGreaterThan(20);
      expect(trimmed.endsWith('.')).toBe(true);
      const sentences = trimmed.split(/\.\s+(?=[A-Z])/).filter(Boolean);
      expect(sentences.length, `Expected single sentence rationale, got: "${trimmed}"`).toBe(1);
    }
  });

  it('suggests broccoli or nutrient-rich veg with vitamin rationale when carrot/zucchini were just eaten and fish already eaten this week', () => {
    const clean = createCleanOnboardingState({ name: 'Milo' }, false);
    const snapshot = generateProgressionRecommendations(
      INITIAL_FOODS,
      clean.foodTracking,
      clean.allergenTracking,
      clean.pediatricianAdvice,
      clean.profile,
      '2026-10-12',
      {
        targetDate: '2026-10-12',
        calendarEntries: [
          {
            id: 'f1',
            date: '2026-10-09',
            mealSlot: 'Midday',
            foodId: 'salmon',
            foodIds: ['salmon', 'carrot', 'potato'],
            texture: 'mashed',
            isAllergenIntro: true,
            allergenId: 'fish',
            completed: true,
            skipped: false,
            outcome: 'accepted',
            notes: '',
            recommendationType: 'official_german',
          },
          {
            id: 'f2',
            date: '2026-10-11',
            mealSlot: 'Midday',
            foodId: 'beef',
            foodIds: ['beef', 'zucchini', 'potato'],
            texture: 'mashed',
            isAllergenIntro: false,
            completed: true,
            skipped: false,
            outcome: 'loved',
            notes: '',
            recommendationType: 'official_german',
          },
        ],
      }
    );

    const vegRec = snapshot.recommendations.find((r) =>
      r.priorityTag.includes('Nutrient Vegetable')
    );
    expect(vegRec).toBeTruthy();
    expect(vegRec!.foodIds).not.toContain('zucchini');
    expect(vegRec!.rationale.toLowerCase()).toMatch(/vitamin|beta-carotene|folate/);
  });
});
