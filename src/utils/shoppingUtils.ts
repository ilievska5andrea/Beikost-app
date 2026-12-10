import { getRecipeById } from '../data/recipes';
import { CalendarEntry, FoodCategory, FoodItem, RecipeItem, ShoppingCategory } from '../types';
import { addDays } from './dateUtils';

export const SHOPPING_CATEGORIES: ShoppingCategory[] = [
  'Produce',
  'Meat & Fish',
  'Grains & Pantry',
  'Dairy & Chilled',
  'Other',
];

export function mapFoodCategoryToShopping(
  category?: FoodCategory,
  foodId?: string
): ShoppingCategory {
  if (foodId === 'parsley' || foodId === 'basil' || foodId === 'dill') {
    return 'Produce';
  }
  switch (category) {
    case 'Vegetables':
    case 'Fruits':
      return 'Produce';
    case 'Meat':
    case 'Fish':
      return 'Meat & Fish';
    case 'Legumes':
    case 'Cereals & Carbohydrates':
    case 'Oils, Herbs & Ingredients':
      return 'Grains & Pantry';
    case 'Dairy':
      return 'Dairy & Chilled';
    default:
      return 'Other';
  }
}

export function inferShoppingCategoryFromName(name: string): ShoppingCategory {
  const n = name.toLowerCase();
  if (
    /carrot|zucchini|potato|sweet potato|pumpkin|broccoli|cauliflower|parsnip|pea|spinach|kohlrabi|fennel|pepper|paprika|bean|aubergine|beetroot|bete|leek|lauch|celeriac|sellerie|asparagus|spargel|brussels|rosenkohl|cabbage|kohl|cucumber|gurke|tomato|mushroom|pilz|onion|zwiebel|garlic|knoblauch|apple|pear|banana|avocado|peach|plum|berr|mango|apricot|kiwi|melon|cherr|kirsch|orange|papaya|nectarine|mandarin|grape|traube|pineapple|ananas|pomegranate|granatapfel|parsley|petersilie|basil|dill|fruit|veg|karotte|kartoffel|apfel/.test(
      n
    )
  ) {
    return 'Produce';
  }
  if (
    /beef|chicken|turkey|lamb|pork|veal|schwein|kalb|salmon|fish|pollock|cod|kabeljau|trout|forelle|mackerel|makrele|sardine|hake|seehecht|meat|rind|huhn|lachs/.test(
      n
    )
  ) {
    return 'Meat & Fish';
  }
  if (/milk|yogurt|cheese|cream|dairy|ricotta|cottage|hüttenkäse|butter|milch|joghurt/.test(n)) {
    return 'Dairy & Chilled';
  }
  if (
    /oat|millet|wheat|spelt|dinkel|semolina|grieß|barley|gerste|rye|roggen|buckwheat|quinoa|couscous|polenta|bulgur|rice|pasta|bread|brot|lentil|linse|chickpea|kichererbse|kidney|black bean|white bean|soybean|oil|raps|olive|flour|cereal|nut|almond|mandel|hazelnut|cashew|walnut|peanut|sesame|tahini|soy|mustard|senf|cinnamon|zimt|oregano|broth|brühe|hafer|getreide/.test(
      n
    )
  ) {
    return 'Grains & Pantry';
  }
  return 'Other';
}

export interface ShoppingDraftItem {
  name: string;
  quantity?: string;
  category: ShoppingCategory;
  foodId?: string;
}

export function extractShoppingItemsForDateRange(
  calendarEntries: CalendarEntry[],
  allFoods: FoodItem[],
  startDate: string,
  daysCount: number,
  customRecipes?: RecipeItem[]
): ShoppingDraftItem[] {
  const endDate = addDays(startDate, Math.max(0, daysCount - 1));
  const entries = calendarEntries.filter(
    (e) => !e.skipped && e.date >= startDate && e.date <= endDate
  );

  const foodById = new Map(allFoods.map((f) => [f.id, f]));
  const foodMealCounts = new Map<string, number>();
  const customMealCounts = new Map<string, { name: string; count: number }>();
  let rapeseedOilMeals = 0;
  let wholeMilkMeals = 0;

  for (const entry of entries) {
    const ids =
      entry.foodIds && entry.foodIds.length > 0
        ? entry.foodIds
        : entry.recipeId
        ? getRecipeById(entry.recipeId, customRecipes)?.foodIds || []
        : entry.foodId
        ? [entry.foodId]
        : [];

    let countedMilkForEntry = false;
    let countedRapeseedForEntry = false;
    const uniqueIdsInEntry = Array.from(new Set(ids));

    for (const id of uniqueIdsInEntry) {
      if (id === 'milk_porridge') {
        countedMilkForEntry = true;
        continue;
      }
      if (id === 'rapeseed_oil') {
        countedRapeseedForEntry = true;
        continue;
      }
      foodMealCounts.set(id, (foodMealCounts.get(id) || 0) + 1);
    }

    if (entry.mealSlot === 'Midday' || countedRapeseedForEntry) {
      rapeseedOilMeals += 1;
    }

    if (countedMilkForEntry || entry.recipeId === 'recipe_milk_cereal_porridge') {
      wholeMilkMeals += 1;
    }

    if (uniqueIdsInEntry.length === 0 && entry.customTitle) {
      const key = entry.customTitle.trim().toLowerCase();
      const prev = customMealCounts.get(key);
      customMealCounts.set(key, {
        name: prev?.name || entry.customTitle.trim(),
        count: (prev?.count || 0) + 1,
      });
    }
  }

  const formatMeals = (n: number) => (n === 1 ? '1 meal' : `${n} meals`);
  const drafts: ShoppingDraftItem[] = [];

  for (const [id, count] of foodMealCounts.entries()) {
    const food = foodById.get(id);
    if (food) {
      drafts.push({
        name: food.nameEn,
        quantity: formatMeals(count),
        category: mapFoodCategoryToShopping(food.category, food.id),
        foodId: food.id,
      });
    }
  }

  for (const custom of customMealCounts.values()) {
    drafts.push({
      name: custom.name,
      quantity: formatMeals(custom.count),
      category: inferShoppingCategoryFromName(custom.name),
    });
  }

  if (wholeMilkMeals > 0) {
    drafts.push({
      name: 'Whole cow’s milk (3.5% Vollmilch)',
      quantity: formatMeals(wholeMilkMeals),
      category: 'Dairy & Chilled',
      foodId: 'milk_porridge',
    });
  }

  if (rapeseedOilMeals > 0) {
    drafts.push({
      name: 'Rapeseed oil (Rapsöl)',
      quantity: formatMeals(rapeseedOilMeals),
      category: 'Grains & Pantry',
      foodId: 'rapeseed_oil',
    });
  }

  return drafts;
}
