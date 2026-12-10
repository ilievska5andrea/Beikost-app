import { CalendarEntry, FoodCategory, FoodItem, RecipeItem } from '../types';

const PHOTO = {
  carrot: '/src/assets/images/photo_carrot_1795332567352.jpg',
  zucchini: '/src/assets/images/photo_zucchini_1795332566897.jpg',
  potato: '/src/assets/images/photo_potato_1795332566638.jpg',
  sweet_potato: '/src/assets/images/photo_sweet_potato_1795332567546.jpg',
  pumpkin: '/src/assets/images/photo_pumpkin_1795332566900.jpg',
  broccoli: '/src/assets/images/photo_broccoli_1795332567222.jpg',
  cauliflower: '/src/assets/images/photo_cauliflower_1795332566509.jpg',
  parsnip: '/src/assets/images/photo_parsnip_1795332566895.jpg',
  beef: '/src/assets/images/photo_beef_1795332568082.jpg',
  poultry: '/src/assets/images/photo_poultry_1795332567221.jpg',
  salmon: '/src/assets/images/photo_salmon_1795332567353.jpg',
  porridge: '/src/assets/images/photo_milk_porridge_1795332567352.jpg',
  fruit_puree: '/src/assets/images/photo_fruit_puree_1796212411499.jpg',
  berries_plum: '/src/assets/images/photo_berries_plum_1796212410281.jpg',
  avocado_banana: '/src/assets/images/photo_avocado_banana_1796212410809.jpg',
  egg_dairy: '/src/assets/images/photo_egg_dairy_1796212412271.jpg',
  legumes: '/src/assets/images/photo_legumes_lentils_1796212410947.jpg',
  nuts_oils_grains: '/src/assets/images/photo_nuts_oils_grains_1796212411588.jpg',
} as const;

/**
 * Complete photographic mapping for all 111 built-in foods.
 */
export const FOOD_IMAGE_MAP: Record<string, string> = {
  // Vegetables (core + expanded)
  carrot: PHOTO.carrot,
  zucchini: PHOTO.zucchini,
  sweet_potato: PHOTO.sweet_potato,
  potato: PHOTO.potato,
  pumpkin: PHOTO.pumpkin,
  broccoli: PHOTO.broccoli,
  cauliflower: PHOTO.cauliflower,
  parsnip: PHOTO.parsnip,
  peas: PHOTO.broccoli,
  spinach: PHOTO.broccoli,
  kohlrabi: PHOTO.cauliflower,
  fennel: PHOTO.parsnip,
  bell_pepper: PHOTO.pumpkin,
  green_beans: PHOTO.zucchini,
  aubergine: PHOTO.berries_plum,
  beetroot: PHOTO.berries_plum,
  leek: PHOTO.zucchini,
  celeriac: PHOTO.parsnip,
  asparagus: PHOTO.zucchini,
  brussels_sprouts: PHOTO.broccoli,
  white_cabbage: PHOTO.cauliflower,
  red_cabbage: PHOTO.berries_plum,
  cucumber: PHOTO.zucchini,
  tomato: PHOTO.pumpkin,
  mushrooms: PHOTO.parsnip,
  onion: PHOTO.potato,
  garlic: PHOTO.cauliflower,

  // Fruits (core + expanded)
  apple: PHOTO.fruit_puree,
  pear: PHOTO.fruit_puree,
  banana: PHOTO.avocado_banana,
  avocado: PHOTO.avocado_banana,
  peach: PHOTO.fruit_puree,
  plum: PHOTO.berries_plum,
  blueberries: PHOTO.berries_plum,
  mango: PHOTO.fruit_puree,
  apricot: PHOTO.fruit_puree,
  strawberry: PHOTO.berries_plum,
  raspberry: PHOTO.berries_plum,
  kiwi: PHOTO.avocado_banana,
  watermelon: PHOTO.berries_plum,
  cherries: PHOTO.berries_plum,
  orange: PHOTO.fruit_puree,
  papaya: PHOTO.fruit_puree,
  nectarine: PHOTO.fruit_puree,
  mandarin: PHOTO.fruit_puree,
  grapes: PHOTO.berries_plum,
  blackberries: PHOTO.berries_plum,
  melon: PHOTO.fruit_puree,
  pineapple: PHOTO.fruit_puree,
  pomegranate: PHOTO.berries_plum,

  // Meat & Poultry
  beef: PHOTO.beef,
  chicken: PHOTO.poultry,
  turkey: PHOTO.poultry,
  lamb: PHOTO.beef,
  pork: PHOTO.beef,
  veal: PHOTO.beef,

  // Fish
  salmon: PHOTO.salmon,
  pollock: PHOTO.salmon,
  cod: PHOTO.salmon,
  trout: PHOTO.salmon,
  mackerel: PHOTO.salmon,
  sardines: PHOTO.salmon,
  hake: PHOTO.salmon,

  // Legumes
  red_lentils: PHOTO.legumes,
  green_lentils: PHOTO.legumes,
  chickpeas: PHOTO.legumes,
  white_beans: PHOTO.legumes,
  kidney_beans: PHOTO.legumes,
  black_beans: PHOTO.legumes,
  soybeans: PHOTO.legumes,

  // Cereals & Carbohydrates
  oats: PHOTO.porridge,
  millet: PHOTO.porridge,
  wheat: PHOTO.nuts_oils_grains,
  rice: PHOTO.porridge,
  pasta: PHOTO.nuts_oils_grains,
  spelt: PHOTO.nuts_oils_grains,
  semolina: PHOTO.porridge,
  barley: PHOTO.nuts_oils_grains,
  rye: PHOTO.nuts_oils_grains,
  buckwheat: PHOTO.nuts_oils_grains,
  quinoa: PHOTO.legumes,
  couscous: PHOTO.nuts_oils_grains,
  polenta: PHOTO.porridge,
  bulgur: PHOTO.nuts_oils_grains,
  bread: PHOTO.nuts_oils_grains,

  // Dairy
  yogurt: PHOTO.egg_dairy,
  milk_porridge: PHOTO.porridge,
  cream_cheese: PHOTO.egg_dairy,
  ricotta: PHOTO.egg_dairy,
  cottage_cheese: PHOTO.egg_dairy,
  mild_cheese: PHOTO.egg_dairy,
  butter: PHOTO.egg_dairy,

  // Other Foods & Allergens
  egg: PHOTO.egg_dairy,
  peanut: PHOTO.nuts_oils_grains,
  sesame: PHOTO.nuts_oils_grains,
  soy: PHOTO.legumes,
  tree_nuts: PHOTO.nuts_oils_grains,
  almond: PHOTO.nuts_oils_grains,
  hazelnut: PHOTO.nuts_oils_grains,
  cashew: PHOTO.nuts_oils_grains,
  walnut: PHOTO.nuts_oils_grains,
  tahini: PHOTO.nuts_oils_grains,
  mustard: PHOTO.nuts_oils_grains,

  // Oils, Herbs & Ingredients
  rapeseed_oil: PHOTO.nuts_oils_grains,
  olive_oil: PHOTO.nuts_oils_grains,
  parsley: PHOTO.broccoli,
  basil: PHOTO.broccoli,
  dill: PHOTO.broccoli,
  oregano: PHOTO.broccoli,
  cinnamon: PHOTO.nuts_oils_grains,
  veg_broth_unsalted: PHOTO.carrot,
};

/**
 * Complete photographic mapping for all 49 built-in recipes.
 */
export const RECIPE_IMAGE_MAP: Record<string, string> = {
  // Legacy recipes (19)
  recipe_carrot_puree: PHOTO.carrot,
  recipe_zucchini_puree: PHOTO.zucchini,
  recipe_sweet_potato_puree: PHOTO.sweet_potato,
  recipe_carrot_zucchini_puree: PHOTO.carrot,
  recipe_potato_broccoli_puree: PHOTO.broccoli,
  recipe_pumpkin_puree: PHOTO.pumpkin,
  recipe_avocado_mash: PHOTO.avocado_banana,
  recipe_beef_carrot_puree: PHOTO.beef,
  recipe_beef_potato_zucchini: PHOTO.beef,
  recipe_chicken_sweet_potato: PHOTO.poultry,
  recipe_lamb_veg_puree: PHOTO.beef,
  recipe_shredded_meat: PHOTO.beef,
  recipe_milk_cereal_porridge: PHOTO.porridge,
  recipe_oat_porridge: PHOTO.porridge,
  recipe_fruit_cereal_porridge: PHOTO.porridge,
  recipe_pear_apple_puree: PHOTO.fruit_puree,
  recipe_peach_banana_mash: PHOTO.fruit_puree,
  recipe_blueberry_apple_mash: PHOTO.berries_plum,
  recipe_avocado_banana_fruit: PHOTO.avocado_banana,

  // Dataset recipes (30)
  veg_carrot_zucchini: PHOTO.carrot,
  veg_carrot_zucchini_potato: PHOTO.zucchini,
  veg_sweet_potato_zucchini: PHOTO.sweet_potato,
  veg_carrot_broccoli: PHOTO.broccoli,
  veg_pumpkin_potato: PHOTO.pumpkin,
  beef_carrot_potato: PHOTO.beef,
  beef_zucchini_potato: PHOTO.beef,
  beef_broccoli_potato: PHOTO.beef,
  lamb_carrot_potato: PHOTO.beef,
  chicken_kohlrabi_potato: PHOTO.poultry,
  turkey_sweet_potato_zucchini: PHOTO.poultry,
  lamb_zucchini_potato: PHOTO.beef,
  pork_parsnip_potato: PHOTO.beef,
  chicken_carrot_potato: PHOTO.poultry,
  salmon_carrot_potato: PHOTO.salmon,
  cod_broccoli_potato: PHOTO.salmon,
  salmon_zucchini_potato: PHOTO.salmon,
  veg_oat_carrot_potato: PHOTO.nuts_oils_grains,
  veg_oat_broccoli_potato: PHOTO.nuts_oils_grains,
  veg_millet_pumpkin_potato: PHOTO.legumes,
  fruit_apple: PHOTO.fruit_puree,
  fruit_pear: PHOTO.fruit_puree,
  fruit_apple_pear: PHOTO.fruit_puree,
  fruit_banana_pear: PHOTO.avocado_banana,
  fruit_peach_pear: PHOTO.fruit_puree,
  fruit_apple_plum: PHOTO.berries_plum,
  breakfast_oat_apple: PHOTO.porridge,
  breakfast_semolina_peach: PHOTO.porridge,
  breakfast_millet_pear: PHOTO.porridge,
  breakfast_oat_banana: PHOTO.porridge,
};

const CATEGORY_FALLBACK_PHOTO: Record<FoodCategory, string> = {
  Vegetables: PHOTO.carrot,
  Fruits: PHOTO.fruit_puree,
  Meat: PHOTO.beef,
  Fish: PHOTO.salmon,
  Legumes: PHOTO.legumes,
  'Cereals & Carbohydrates': PHOTO.nuts_oils_grains,
  Dairy: PHOTO.egg_dairy,
  'Other Foods & Allergens': PHOTO.nuts_oils_grains,
  'Oils, Herbs & Ingredients': PHOTO.nuts_oils_grains,
};

export function getFoodPhotoUrl(
  foodId?: string,
  category?: FoodCategory,
  nameHint?: string
): string | null {
  if (foodId && FOOD_IMAGE_MAP[foodId]) {
    return FOOD_IMAGE_MAP[foodId];
  }
  const lower = (nameHint || foodId || '').toLowerCase();
  if (lower) {
    if (lower.includes('berry') || lower.includes('plum') || lower.includes('cherry')) {
      return PHOTO.berries_plum;
    }
    if (lower.includes('avocado') || lower.includes('banana')) {
      return PHOTO.avocado_banana;
    }
    if (lower.includes('egg') || lower.includes('yogurt') || lower.includes('cheese')) {
      return PHOTO.egg_dairy;
    }
    if (lower.includes('lentil') || lower.includes('chickpea') || lower.includes('bean')) {
      return PHOTO.legumes;
    }
    if (lower.includes('salmon') || lower.includes('fish') || lower.includes('cod') || lower.includes('trout')) {
      return PHOTO.salmon;
    }
    if (lower.includes('chicken') || lower.includes('turkey')) {
      return PHOTO.poultry;
    }
    if (lower.includes('beef') || lower.includes('lamb') || lower.includes('pork')) {
      return PHOTO.beef;
    }
    if (lower.includes('porridge') || lower.includes('oat') || lower.includes('millet')) {
      return PHOTO.porridge;
    }
  }
  if (category && CATEGORY_FALLBACK_PHOTO[category]) {
    return CATEGORY_FALLBACK_PHOTO[category];
  }
  return null;
}

export function getRecipePhotoUrl(
  recipe?: Pick<RecipeItem, 'id' | 'category' | 'foodIds' | 'titleEn'>,
  allFoods?: FoodItem[]
): string | null {
  if (!recipe) return null;
  if (RECIPE_IMAGE_MAP[recipe.id]) {
    return RECIPE_IMAGE_MAP[recipe.id];
  }

  const foodById = allFoods ? new Map(allFoods.map((f) => [f.id, f])) : undefined;
  const ids = recipe.foodIds || [];
  const priorityProtein = ['salmon', 'cod', 'trout', 'pollock', 'beef', 'lamb', 'pork', 'chicken', 'turkey', 'egg'];
  for (const pid of priorityProtein) {
    if (ids.includes(pid) && FOOD_IMAGE_MAP[pid]) {
      return FOOD_IMAGE_MAP[pid];
    }
  }

  const nonOilFoodId = ids.find((id) => id !== 'potato' && id !== 'rapeseed_oil' && id !== 'olive_oil');
  if (nonOilFoodId) {
    const food = foodById?.get(nonOilFoodId);
    const url = getFoodPhotoUrl(nonOilFoodId, food?.category, food?.nameEn);
    if (url) return url;
  }

  for (const id of ids) {
    const food = foodById?.get(id);
    const url = getFoodPhotoUrl(id, food?.category, food?.nameEn);
    if (url) return url;
  }

  switch (recipe.category) {
    case 'Vegetable':
      return PHOTO.carrot;
    case 'Fruit':
      return PHOTO.fruit_puree;
    case 'Iron-Rich':
      return PHOTO.beef;
    case 'Porridge':
      return PHOTO.porridge;
    default:
      return PHOTO.carrot;
  }
}

export function getMealHeroPhoto(
  entry: CalendarEntry,
  allFoods: FoodItem[],
  customRecipes?: RecipeItem[]
): string | null {
  if (entry.recipeId && RECIPE_IMAGE_MAP[entry.recipeId]) {
    return RECIPE_IMAGE_MAP[entry.recipeId];
  }

  const customRecipe = entry.recipeId
    ? customRecipes?.find((r) => r.id === entry.recipeId)
    : undefined;
  if (customRecipe) {
    const recipePhoto = getRecipePhotoUrl(customRecipe, allFoods);
    if (recipePhoto) return recipePhoto;
  }

  const ids =
    entry.foodIds && entry.foodIds.length > 0
      ? entry.foodIds
      : entry.foodId
      ? [entry.foodId]
      : [];

  const foodById = new Map(allFoods.map((f) => [f.id, f]));

  const priorityProtein = ['salmon', 'pollock', 'cod', 'trout', 'beef', 'lamb', 'pork', 'chicken', 'turkey', 'egg'];
  for (const pid of priorityProtein) {
    if (ids.includes(pid)) {
      const food = foodById.get(pid);
      const url = getFoodPhotoUrl(pid, food?.category, food?.nameEn);
      if (url) return url;
    }
  }

  const primaryNonPotato = ids.find((id) => id !== 'potato' && id !== 'rapeseed_oil');
  if (primaryNonPotato) {
    const food = foodById.get(primaryNonPotato);
    const url = getFoodPhotoUrl(primaryNonPotato, food?.category, food?.nameEn);
    if (url) return url;
  }

  for (const id of ids) {
    const food = foodById.get(id);
    const url = getFoodPhotoUrl(id, food?.category, food?.nameEn);
    if (url) return url;
  }

  if (entry.customTitle) {
    return getFoodPhotoUrl(undefined, undefined, entry.customTitle);
  }

  return null;
}
