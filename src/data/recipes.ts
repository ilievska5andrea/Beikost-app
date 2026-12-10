import {
  DatasetIngredient,
  DatasetRecipeCategory,
  RecipeItem,
  RecipeMealType,
  TextureOption,
} from '../types';
import {
  BEIKOSTZEIT_RECIPES_DATASET,
  BeikostzeitRawRecipe,
} from './beikostzeitRecipesDataset';
import { GERMAN_SOURCES } from './sources';

export const DATASET_CATEGORY_LABELS: Record<DatasetRecipeCategory, string> = {
  vegetable_puree: 'Vegetable purée',
  meat_lunch: 'Meat lunch',
  fish_lunch: 'Fish lunch',
  vegetarian_lunch: 'Vegetarian lunch',
  fruit_puree: 'Fruit purée',
  breakfast_porridge: 'Breakfast porridge',
};

const DATASET_TO_CORE_CATEGORY: Record<DatasetRecipeCategory, RecipeItem['category']> = {
  vegetable_puree: 'Vegetable',
  meat_lunch: 'Iron-Rich',
  fish_lunch: 'Iron-Rich',
  vegetarian_lunch: 'Iron-Rich',
  fruit_puree: 'Fruit',
  breakfast_porridge: 'Porridge',
};

const DATASET_INGREDIENT_TO_FOOD_ID: Record<string, string> = {
  carrot: 'carrot',
  carrots: 'carrot',
  potato: 'potato',
  potatoes: 'potato',
  'lean beef': 'beef',
  beef: 'beef',
  'rapeseed oil': 'rapeseed_oil',
  'olive oil': 'olive_oil',
  zucchini: 'zucchini',
  'sweet potato': 'sweet_potato',
  broccoli: 'broccoli',
  pumpkin: 'pumpkin',
  kohlrabi: 'kohlrabi',
  cauliflower: 'cauliflower',
  spinach: 'spinach',
  peas: 'peas',
  tomato: 'tomato',
  avocado: 'avocado',
  'chicken breast': 'chicken',
  chicken: 'chicken',
  'turkey breast': 'turkey',
  turkey: 'turkey',
  'lean lamb': 'lamb',
  lamb: 'lamb',
  parsnip: 'parsnip',
  'lean pork': 'pork',
  pork: 'pork',
  salmon: 'salmon',
  'salmon, boneless': 'salmon',
  cod: 'cod',
  'cod, boneless': 'cod',
  pollock: 'pollock',
  oats: 'oats',
  'fine oat flakes': 'oats',
  millet: 'millet',
  'millet flakes': 'millet',
  wheat: 'wheat',
  'wheat semolina': 'semolina',
  semolina: 'semolina',
  rice: 'rice',
  pasta: 'pasta',
  bread: 'bread',
  'whole milk': 'milk_porridge',
  milk: 'milk_porridge',
  yogurt: 'yogurt',
  ricotta: 'ricotta',
  'red lentils': 'red_lentils',
  chickpeas: 'chickpeas',
  egg: 'egg',
  peanut: 'peanut',
  'peanut butter': 'peanut',
  tahini: 'tahini',
  sesame: 'sesame',
  tofu: 'soy',
  almond: 'almond',
  hazelnut: 'hazelnut',
  apple: 'apple',
  'apple purée': 'apple',
  pear: 'pear',
  'ripe pear': 'pear',
  'pear purée': 'pear',
  banana: 'banana',
  'ripe banana': 'banana',
  peach: 'peach',
  'peach purée': 'peach',
  plum: 'plum',
  'ripe plum': 'plum',
  blueberries: 'blueberries',
  strawberry: 'strawberry',
  strawberries: 'strawberry',
  raspberry: 'raspberry',
  raspberries: 'raspberry',
};

export function mapIngredientNameToFoodId(foodName: string): string | undefined {
  return DATASET_INGREDIENT_TO_FOOD_ID[foodName.trim().toLowerCase()];
}

export function formatDatasetIngredientLine(ing: DatasetIngredient): string {
  const qtyPart =
    ing.unit && ing.unit.trim().length > 0
      ? `${ing.quantity} ${ing.unit}`
      : `${ing.quantity}`;
  return `${ing.food} — ${qtyPart}`;
}

export function formatAgeMonthsLabel(ageMonths?: [number, number]): string {
  if (!ageMonths) return 'Beikost stage';
  return `${ageMonths[0]}–${ageMonths[1]} months`;
}

function deriveMealTypesForDataset(raw: BeikostzeitRawRecipe): RecipeMealType[] {
  const types = new Set<RecipeMealType>();
  if (raw.category === 'breakfast_porridge' || raw.tags.includes('breakfast')) {
    types.add('Breakfast');
  }
  if (
    raw.category === 'meat_lunch' ||
    raw.category === 'fish_lunch' ||
    raw.category === 'vegetarian_lunch' ||
    raw.tags.includes('lunch')
  ) {
    types.add('Lunch');
  }
  if (
    raw.category === 'vegetable_puree' ||
    raw.category === 'fruit_puree' ||
    raw.tags.includes('side') ||
    raw.tags.includes('dessert')
  ) {
    types.add('Side / Fruit');
  }
  if (types.size === 0) types.add('Side / Fruit');
  return Array.from(types);
}

function isOfficialDatasetTemplate(sourceType: string): boolean {
  const normalized = sourceType.trim().toLowerCase();
  return normalized === 'german standard meal template';
}

function mapDatasetRecipeToRecipeItem(raw: BeikostzeitRawRecipe): RecipeItem {
  const mappedIds = Array.from(
    new Set(
      raw.ingredients
        .map((ing) => mapIngredientNameToFoodId(ing.food))
        .filter((id): id is string => !!id)
    )
  );

  // Order hero protein / main ingredient first for card icons & hero photo matching
  const heroPriority = [
    'beef',
    'lamb',
    'chicken',
    'turkey',
    'pork',
    'salmon',
    'cod',
    'oats',
    'millet',
    'semolina',
    'pumpkin',
    'sweet_potato',
    'carrot',
    'zucchini',
    'broccoli',
    'apple',
    'pear',
    'peach',
    'banana',
    'plum',
  ];
  const prioritizedFoodIds = [
    ...heroPriority.filter((id) => mappedIds.includes(id)),
    ...mappedIds.filter((id) => !heroPriority.includes(id)),
  ];

  const isOfficial = isOfficialDatasetTemplate(raw.source_type);
  const allergenWarnings =
    raw.allergens.length > 0
      ? raw.allergens
      : ['No intentionally included EU-regulated allergens.'];

  const storageDetails = raw.storage
    ? {
        fridge: raw.storage.fridge,
        freezer: raw.storage.freezer,
        reheating: raw.storage.reheating,
        leftovers: BEIKOSTZEIT_RECIPES_DATASET.storage.leftovers,
        isDatasetDefault: false,
      }
    : {
        fridge: BEIKOSTZEIT_RECIPES_DATASET.storage.refrigerator,
        freezer: BEIKOSTZEIT_RECIPES_DATASET.storage.freezer,
        reheating: BEIKOSTZEIT_RECIPES_DATASET.storage.reheating,
        leftovers: BEIKOSTZEIT_RECIPES_DATASET.storage.leftovers,
        isDatasetDefault: true,
      };

  const storageSummaryParts = [
    storageDetails.fridge,
    storageDetails.freezer,
    storageDetails.reheating,
  ].filter(Boolean);

  const inferredTexture: TextureOption = raw.texture_guidance
    .toLowerCase()
    .includes('soft mash')
    ? 'mashed'
    : 'puree';

  return {
    id: raw.id,
    titleEn: raw.title,
    titleDe: '',
    category: DATASET_TO_CORE_CATEGORY[raw.category],
    datasetCategory: raw.category,
    datasetCategoryLabel: DATASET_CATEGORY_LABELS[raw.category],
    mealTypes: deriveMealTypesForDataset(raw),
    ageMonths: raw.age_months,
    prepTimeApprox: `${raw.prep_time_minutes} min`,
    cookTimeApprox: `${raw.cook_time_minutes} min`,
    prepMinutes: raw.prep_time_minutes,
    cookMinutes: raw.cook_time_minutes,
    cookingMethod: raw.cook_time_minutes === 0 ? 'No-cook / Fresh' : 'Simmering / Steaming',
    yieldNote: raw.yield,
    yieldClarification: BEIKOSTZEIT_RECIPES_DATASET.recipe_rules.portion_sizes,
    difficulty: raw.difficulty,
    ingredients: raw.ingredients.map(formatDatasetIngredientLine),
    structuredIngredients: raw.ingredients,
    steps: raw.method,
    textureInstructions: raw.texture_guidance,
    ageDevelopmentNotes:
      raw.category === 'fruit_puree'
        ? `${formatAgeMonthsLabel(raw.age_months)} — ${BEIKOSTZEIT_RECIPES_DATASET.recipe_rules.fruit}`
        : `${formatAgeMonthsLabel(raw.age_months)}`,
    storageInstructions: storageSummaryParts.join(' '),
    storageDetails,
    allergenWarnings,
    allergens: raw.allergens,
    tags: raw.tags,
    sourceTypeText: raw.source_type,
    isOfficialTemplate: isOfficial,
    foodIds: prioritizedFoodIds,
    defaultTexture: inferredTexture,
    recommendationType: isOfficial ? 'official_german' : 'practical_suggestion',
    sources: [],
  };
}

const LEGACY_RECIPES: RecipeItem[] = [
  // ==================== VEGETABLE RECIPES ====================
  {
    id: 'recipe_carrot_puree',
    titleEn: 'Simple Carrot Puree',
    titleDe: 'Karottenbrei (Startbrei)',
    category: 'Vegetable',
    datasetCategory: 'vegetable_puree',
    datasetCategoryLabel: 'Vegetable purée',
    mealTypes: ['Lunch', 'Side / Fruit'],
    ageMonths: [5, 7],
    prepTimeApprox: '5 min',
    cookTimeApprox: '12–16 min (practical estimate)',
    prepMinutes: 5,
    cookMinutes: 14,
    cookingMethod: 'Steaming or boiling',
    yieldNote: 'Prep batch ~100 g (reference ingredient ratio)',
    yieldClarification:
      'Ingredient weights show preparation proportions (~100 g total), NOT what your baby is expected to finish in one sitting. Early tastes may only be 1–3 teaspoons; always stop when your baby turns away or closes their mouth.',
    ingredients: [
      '100 g peeled carrots (approx. 1 medium carrot), sliced into 1 cm coins',
      '1 tsp (approx. 5 g) cold-pressed rapeseed oil (Rapsöl) — stir in just before serving',
      '2–3 tbsp warm cooking water (as needed for smoothness)',
    ],
    steps: [
      'Wash, peel, and slice carrot into 1 cm uniform pieces.',
      'Steam or simmer in minimal unsalted water covered for ~12–16 min until pieces squash effortlessly between thumb and forefinger.',
      'Transfer carrots with 2 tbsp warm cooking water into a blender or mash finely.',
      'Stir in 1 tsp rapeseed oil just before serving (if freezing portions, freeze plain puree and stir fresh oil in after thawing/reheating).',
    ],
    textureInstructions:
      'Smooth, flowing spoonable puree; adjust thickness with warm cooking water or expressed breast milk.',
    ageDevelopmentNotes:
      'Starter single-vegetable puree between the 5th and 7th month when readiness cues appear; adapt quantity strictly to your baby’s appetite.',
    storageInstructions:
      'Refrigerate covered in a clean container and use promptly (within ~24 hours), or freeze freshly cooked plain puree in small portions at -18 °C for up to 2 months (kindergesundheit-info.de / BIÖG). Thaw quickly, reheat thoroughly once per BZfE hygiene guidance, stir in fresh rapeseed oil after reheating, and discard leftovers.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['vegetables', 'carrot', 'starter'],
    sourceTypeText: 'Official German starter complementary food recommendation',
    isOfficialTemplate: true,
    foodIds: ['carrot'],
    defaultTexture: 'puree',
    recommendationType: 'official_german',
    sources: [
      GERMAN_SOURCES.gesundInsLebenPlan,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
      GERMAN_SOURCES.bzfeHygiene,
      GERMAN_SOURCES.practicalPrep,
    ],
  },
  {
    id: 'recipe_zucchini_puree',
    titleEn: 'Zucchini & Potato Puree',
    titleDe: 'Zucchini-Kartoffel-Brei',
    category: 'Vegetable',
    datasetCategory: 'vegetable_puree',
    datasetCategoryLabel: 'Vegetable purée',
    mealTypes: ['Lunch', 'Side / Fruit'],
    ageMonths: [5, 9],
    prepTimeApprox: '5 min',
    cookTimeApprox: '12–15 min (practical estimate)',
    prepMinutes: 5,
    cookMinutes: 14,
    cookingMethod: 'Steaming or boiling',
    yieldNote: 'Prep batch ~140 g (reference ingredient ratio)',
    yieldClarification:
      'These gram weights keep the watery zucchini and starchy potato balanced (~140 g batch). Your baby may only eat a few spoonfuls—there is no target amount to finish.',
    ingredients: [
      '100 g zucchini, washed and diced (peel if skin is thick)',
      '40 g peeled floury potato, cut into 1.5 cm cubes',
      '1 tsp rapeseed oil (Rapsöl)',
    ],
    steps: [
      'Steam or simmer potato cubes first for 6 minutes.',
      'Add zucchini chunks and cook another 6–8 minutes until both squash effortlessly between thumb and forefinger.',
      'Drain excess liquid (zucchini holds plenty of water), mash potato with fork and blend/mash zucchini together to avoid gluey potato texture.',
      'Stir in 1 tsp rapeseed oil before serving warm.',
    ],
    textureInstructions: 'Creamy soft puree (potato gives gentle body to watery zucchini).',
    ageDevelopmentNotes:
      'Gentle combination once ready for two vegetables together; no mandatory waiting period required between known vegetables.',
    storageInstructions:
      'Chill rapidly and use within 24 hours in the fridge, or freeze at -18 °C for up to 2 months (kindergesundheit-info.de / BIÖG; note: thawed potato purees can slightly separate—stir briskly with fresh rapeseed oil after reheating).',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['vegetables', 'zucchini', 'potato'],
    sourceTypeText: 'Practical variation',
    isOfficialTemplate: false,
    foodIds: ['zucchini', 'potato'],
    defaultTexture: 'puree',
    recommendationType: 'practical_suggestion',
    sources: [
      GERMAN_SOURCES.bzfeBeikost,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
      GERMAN_SOURCES.bzfeHygiene,
      GERMAN_SOURCES.practicalPrep,
    ],
  },
  {
    id: 'recipe_sweet_potato_puree',
    titleEn: 'Sweet Potato Puree',
    titleDe: 'Süßkartoffelbrei',
    category: 'Vegetable',
    datasetCategory: 'vegetable_puree',
    datasetCategoryLabel: 'Vegetable purée',
    mealTypes: ['Side / Fruit'],
    ageMonths: [5, 10],
    prepTimeApprox: '5 min',
    cookTimeApprox: '10–14 min (practical estimate)',
    prepMinutes: 5,
    cookMinutes: 12,
    cookingMethod: 'Steaming or boiling',
    yieldNote: 'Prep batch ~120 g (reference ingredient ratio)',
    yieldClarification:
      'Ingredient weights describe a small prep batch (~120 g) that blends cleanly without overheating a blender—offer only as much as your baby shows interest in eating.',
    ingredients: [
      '120 g peeled sweet potato, cut into 2 cm cubes',
      '1 tsp rapeseed oil (Rapsöl)',
      '2–3 tbsp warm water or expressed breast milk',
    ],
    steps: [
      'Steam or simmer sweet potato cubes in unsalted water for ~10–14 min until completely fork-tender.',
      'Mash smoothly with a fork or blend briefly with warm cooking water or breast milk.',
      'Stir in 1 tsp rapeseed oil and check temperature on wrist.',
    ],
    textureInstructions:
      'Silky mash or smooth puree; easy to leave slightly textured as your baby’s chewing skills progress.',
    ageDevelopmentNotes: 'Naturally sweet taste well accepted early on.',
    storageInstructions:
      'Keep covered in fridge up to 24 hours or freeze plain puree at -18 °C up to 2 months (kindergesundheit-info.de / BIÖG); stir fresh rapeseed oil in after reheating once.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['vegetables', 'sweet_potato', 'side'],
    sourceTypeText: 'Practical variation',
    isOfficialTemplate: false,
    foodIds: ['sweet_potato'],
    defaultTexture: 'puree',
    recommendationType: 'practical_suggestion',
    sources: [
      GERMAN_SOURCES.bzfeBeikost,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
      GERMAN_SOURCES.practicalPrep,
    ],
  },
  {
    id: 'recipe_carrot_zucchini_puree',
    titleEn: 'Carrot & Zucchini Puree',
    titleDe: 'Karotten-Zucchini-Brei',
    category: 'Vegetable',
    datasetCategory: 'vegetable_puree',
    datasetCategoryLabel: 'Vegetable purée',
    mealTypes: ['Side / Fruit'],
    ageMonths: [5, 9],
    prepTimeApprox: '5 min',
    cookTimeApprox: '12–16 min (practical estimate)',
    prepMinutes: 5,
    cookMinutes: 14,
    cookingMethod: 'Steaming',
    yieldNote: 'Prep batch ~140 g (reference ingredient ratio)',
    yieldClarification:
      'Shows ingredient proportions (~140 g batch), not an expected single-sitting portion for your baby.',
    ingredients: [
      '80 g peeled carrots, sliced thinly (1 cm)',
      '60 g zucchini, diced (1.5 cm)',
      '1 tsp rapeseed oil (Rapsöl)',
    ],
    steps: [
      'Steam carrots first for 7 minutes.',
      'Add zucchini on top and steam another 6–8 minutes until carrot slices squash completely flat between thumb and forefinger.',
      'Blend smoothly using only as much cooking liquid as needed, then stir in 1 tsp rapeseed oil.',
    ],
    textureInstructions:
      'Smooth mild puree; great way to pair foods your baby has already tried.',
    ageDevelopmentNotes: 'Ideal repeat-food meal using already-tolerated vegetables.',
    storageInstructions:
      'Refrigerate covered up to 24 hours or freeze at -18 °C up to 2 months (kindergesundheit-info.de / BIÖG). Stir fresh oil in after thawing/reheating once.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['vegetables', 'carrot', 'zucchini'],
    sourceTypeText: 'Practical variation',
    isOfficialTemplate: false,
    foodIds: ['carrot', 'zucchini'],
    defaultTexture: 'puree',
    recommendationType: 'practical_suggestion',
    sources: [
      GERMAN_SOURCES.bzfeBeikost,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
      GERMAN_SOURCES.practicalPrep,
    ],
  },
  {
    id: 'recipe_potato_broccoli_puree',
    titleEn: 'Potato & Broccoli Puree',
    titleDe: 'Kartoffel-Brokkoli-Brei',
    category: 'Vegetable',
    datasetCategory: 'vegetable_puree',
    datasetCategoryLabel: 'Vegetable purée',
    mealTypes: ['Side / Fruit', 'Lunch'],
    ageMonths: [6, 12],
    prepTimeApprox: '6 min',
    cookTimeApprox: '14–16 min (practical estimate)',
    prepMinutes: 6,
    cookMinutes: 15,
    cookingMethod: 'Steaming or boiling',
    yieldNote: 'Prep batch ~150 g (reference ingredient ratio)',
    yieldClarification:
      'Ingredient weights indicate a ~150 g cooking batch ratio; serve a small responsive portion and save the rest.',
    ingredients: [
      '80 g broccoli florets (trimmed stems)',
      '70 g peeled potato, cut into 1.5 cm cubes',
      '1 tsp rapeseed oil (Rapsöl)',
      '2–3 tbsp cooking water',
    ],
    steps: [
      'Cook potato cubes for 7 minutes first.',
      'Add broccoli florets and steam/simmer another 7–9 minutes until broccoli stems squash effortlessly between thumb and forefinger.',
      'Mash potato and finely chop/blend broccoli together with cooking water and 1 tsp rapeseed oil.',
    ],
    textureInstructions:
      'Smooth or gently mashed; optionally reserve 1 whole soft steamed broccoli floret on the side for finger-food exploration.',
    ageDevelopmentNotes: 'Combines spoon-fed vitamin-C-rich mash with optional BLW floret grip.',
    storageInstructions:
      'Refrigerate covered up to 24 hours; broccoli flavor intensifies when frozen, so fridge-fresh is best.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['vegetables', 'potato', 'broccoli'],
    sourceTypeText: 'Practical variation',
    isOfficialTemplate: false,
    foodIds: ['potato', 'broccoli'],
    defaultTexture: 'mashed',
    recommendationType: 'practical_suggestion',
    sources: [GERMAN_SOURCES.bzfeBeikost, GERMAN_SOURCES.practicalPrep],
  },
  {
    id: 'recipe_pumpkin_puree',
    titleEn: 'Creamy Pumpkin Puree',
    titleDe: 'Kürbisbrei',
    category: 'Vegetable',
    datasetCategory: 'vegetable_puree',
    datasetCategoryLabel: 'Vegetable purée',
    mealTypes: ['Side / Fruit'],
    ageMonths: [5, 10],
    prepTimeApprox: '7 min',
    cookTimeApprox: '12–15 min (practical estimate)',
    prepMinutes: 7,
    cookMinutes: 14,
    cookingMethod: 'Steaming or boiling',
    yieldNote: 'Prep batch ~120 g (reference ingredient ratio)',
    yieldClarification:
      'Ingredient weights reflect a small prep batch (~120 g), not a required amount for one feeding.',
    ingredients: [
      '120 g peeled pumpkin (Hokkaido or Butternut), seeds removed, 2 cm cubes',
      '1 tsp rapeseed oil (Rapsöl)',
      '1–2 tbsp warm cooking water',
    ],
    steps: [
      'Steam or simmer pumpkin cubes until completely soft (fork slides in without resistance).',
      'Puree or fork-mash with warm cooking water and stir in 1 tsp rapeseed oil.',
    ],
    textureInstructions: 'Velvety smooth puree or thick mash.',
    ageDevelopmentNotes:
      'Mild autumn/winter vegetable base that pairs easily with potato and beef/chicken.',
    storageInstructions:
      'Refrigerate up to 24 hours or freeze at -18 °C up to 2 months (kindergesundheit-info.de / BIÖG). Stir fresh rapeseed oil in after thawing/reheating once.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['vegetables', 'pumpkin'],
    sourceTypeText: 'Practical variation',
    isOfficialTemplate: false,
    foodIds: ['pumpkin'],
    defaultTexture: 'puree',
    recommendationType: 'practical_suggestion',
    sources: [
      GERMAN_SOURCES.bzfeBeikost,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
      GERMAN_SOURCES.practicalPrep,
    ],
  },
  {
    id: 'recipe_avocado_mash',
    titleEn: 'Quick Avocado Mash',
    titleDe: 'Zerdrückte Avocado',
    category: 'Vegetable',
    datasetCategory: 'vegetable_puree',
    datasetCategoryLabel: 'Vegetable purée',
    mealTypes: ['Side / Fruit'],
    ageMonths: [6, 12],
    prepTimeApprox: '3 min',
    cookTimeApprox: '0 min (no cooking)',
    prepMinutes: 3,
    cookMinutes: 0,
    cookingMethod: 'No-cook / Fresh',
    yieldNote: '1 small taste (~30–50 g)',
    yieldClarification:
      'Represents a small preparation amount (~30–50 g); babies often eat only 1–2 spoons.',
    ingredients: [
      '1/4 to 1/2 ripe, yielding avocado (skin & pit removed)',
      '1–2 tsp expressed breast milk or warm water (to loosen if needed)',
    ],
    steps: [
      'Wash avocado skin, halve, remove pit, and scoop out ripe creamy flesh (discard any firm parts).',
      'Fork-mash thoroughly until smooth or softly lumpy.',
      'Loosen with a teaspoon of breast milk or water if thick, and serve immediately.',
    ],
    textureInstructions:
      'Creamy fork-mashed texture; easy to load onto a pre-loaded baby spoon.',
    ageDevelopmentNotes: 'Zero-cook healthy fats option for busy days.',
    storageInstructions:
      'Best served immediately as avocado browns quickly; discard leftovers after meal.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['vegetables', 'avocado', 'no_cook'],
    sourceTypeText: 'Optional feeding idea',
    isOfficialTemplate: false,
    foodIds: ['avocado'],
    defaultTexture: 'mashed',
    recommendationType: 'optional_idea',
    sources: [GERMAN_SOURCES.practicalPrep],
  },

  // ==================== IRON-RICH RECIPES ====================
  {
    id: 'recipe_beef_carrot_puree',
    titleEn: 'Beef, Potato & Carrot Puree',
    titleDe: 'Gemüse-Kartoffel-Fleisch-Brei (Karotte & Rind)',
    category: 'Iron-Rich',
    datasetCategory: 'meat_lunch',
    datasetCategoryLabel: 'Meat lunch',
    mealTypes: ['Lunch'],
    ageMonths: [5, 12],
    prepTimeApprox: '8 min',
    cookTimeApprox: '22–28 min (practical estimate)',
    prepMinutes: 8,
    cookMinutes: 25,
    cookingMethod: 'Simmering / Steaming',
    yieldNote: 'Official German midday recipe ratio (~190 g total batch)',
    yieldClarification:
      'Ingredient weights (100 g veg : 50 g potato : 25–30 g meat) show the nutrient balance/batch recipe—NOT a quota your baby must eat. Many babies eat only 50–100 g early on; follow hunger and fullness cues.',
    ingredients: [
      '100 g peeled carrots, 1 cm slices',
      '50 g peeled potato, 1.5 cm cubes',
      '25–30 g lean boneless beef (e.g., Rinderfilet / Rinderhüfte), finely diced (1 cm)',
      '1 tsp (5 g) rapeseed oil (Rapsöl) — stir in after reheating/before serving',
      '2–3 tbsp unsalted cooking liquid (or add 1.5 tbsp vitamin-C-rich mild fruit puree/juice per German standard recipe)',
    ],
    steps: [
      'Place finely diced lean beef in a small pot with ~120 ml unsalted water and simmer gently covered for 10 minutes.',
      'Add carrots and potato cubes and continue simmering/steaming covered for 12–16 minutes until carrots squash flat and beef is 100% cooked through (no pink, tender).',
      'Blend everything together with a little cooking liquid until smooth (or finely textured as tolerated).',
      'Stir in 1 tsp rapeseed oil just before serving warm (if freezing extras, leave oil out and stir in fresh after thawing).',
    ],
    textureInstructions:
      'Smooth or fine-textured midday puree. Keep moist so meat is never dry or fibrous.',
    ageDevelopmentNotes:
      'Classic official German Beikost midday meal (Gemüse-Kartoffel-Fleisch-Brei). Let your baby guide how many spoonfuls they want.',
    storageInstructions:
      'Cool rapidly and refrigerate for max 24 hours, or freeze plain portions at -18 °C for up to 2 months (kindergesundheit-info.de / BIÖG; conservative 4–6 weeks if preferring shorter meat storage). Reheat thoroughly once until steaming (BZfE), cool, stir smooth with fresh rapeseed oil.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['beef', 'iron_source', 'lunch'],
    sourceTypeText: 'German standard meal template',
    isOfficialTemplate: true,
    foodIds: ['beef', 'carrot', 'potato'],
    defaultTexture: 'puree',
    recommendationType: 'official_german',
    sources: [
      GERMAN_SOURCES.gesundInsLebenPlan,
      GERMAN_SOURCES.bzfeBeikost,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
      GERMAN_SOURCES.bzfeHygiene,
    ],
  },
  {
    id: 'recipe_beef_potato_zucchini',
    titleEn: 'Beef, Potato & Zucchini Puree',
    titleDe: 'Rindfleisch-Kartoffel-Zucchini-Brei',
    category: 'Iron-Rich',
    datasetCategory: 'meat_lunch',
    datasetCategoryLabel: 'Meat lunch',
    mealTypes: ['Lunch'],
    ageMonths: [6, 12],
    prepTimeApprox: '8 min',
    cookTimeApprox: '22–26 min (practical estimate)',
    prepMinutes: 8,
    cookMinutes: 24,
    cookingMethod: 'Simmering',
    yieldNote: 'German midday recipe ratio (~190 g batch)',
    yieldClarification:
      'Shows balanced preparation proportions (~190 g total batch), NOT an expected single-sitting intake for your baby.',
    ingredients: [
      '100 g zucchini, diced (peeled if tough)',
      '50 g peeled potato, 1.5 cm cubes',
      '25–30 g lean boneless beef, finely diced (1 cm)',
      '1 tsp (5 g) rapeseed oil (Rapsöl)',
    ],
    steps: [
      'Simmer finely diced beef in ~100 ml unsalted water covered for 10 minutes.',
      'Add potato cubes for 6 minutes, then add zucchini for the final 6–8 minutes until vegetables are soft and beef is completely cooked through.',
      'Drain excess watery liquid into a cup (add back only as needed), blend until smooth, and stir in 1 tsp rapeseed oil.',
    ],
    textureInstructions: 'Smooth iron-rich puree; potato keeps zucchini from separating.',
    ageDevelopmentNotes:
      'Builds directly on familiar vegetables (zucchini) while adding iron-rich beef.',
    storageInstructions:
      'Refrigerate covered max 24 hours or freeze at -18 °C up to 2 months (kindergesundheit-info.de / BIÖG). Reheat once until steaming and stir in fresh rapeseed oil.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['beef', 'iron_source', 'lunch'],
    sourceTypeText: 'German standard meal template',
    isOfficialTemplate: true,
    foodIds: ['beef', 'potato', 'zucchini'],
    defaultTexture: 'puree',
    recommendationType: 'official_german',
    sources: [
      GERMAN_SOURCES.gesundInsLebenPlan,
      GERMAN_SOURCES.bzfeBeikost,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
    ],
  },
  {
    id: 'recipe_chicken_sweet_potato',
    titleEn: 'Chicken & Sweet Potato Puree',
    titleDe: 'Hühnchen-Süßkartoffel-Brei',
    category: 'Iron-Rich',
    datasetCategory: 'meat_lunch',
    datasetCategoryLabel: 'Meat lunch',
    mealTypes: ['Lunch'],
    ageMonths: [6, 12],
    prepTimeApprox: '7 min',
    cookTimeApprox: '16–20 min (practical estimate)',
    prepMinutes: 7,
    cookMinutes: 18,
    cookingMethod: 'Simmering / Poaching',
    yieldNote: 'Prep batch ~160 g (reference ingredient ratio)',
    yieldClarification:
      'Ingredient weights show balanced preparation ratios (~160 g total); offer a small baby-led amount without urging finishing.',
    ingredients: [
      '120 g peeled sweet potato, 1.5 cm cubes',
      '30 g boneless, skinless chicken thigh or breast, 1 cm dice (checked for cartilage)',
      '1 tsp (5 g) rapeseed oil (Rapsöl)',
    ],
    steps: [
      'Simmer chicken dice and sweet potato together in ~120 ml unsalted water covered for 15–18 minutes.',
      'Cut open the largest chicken piece to verify zero pink remains and juices are clear; check sweet potato squashes effortlessly.',
      'Blend with enough cooking water for a creamy consistency and stir in 1 tsp rapeseed oil.',
    ],
    textureInstructions:
      'Creamy, slightly sweet savory puree (thigh meat stays moister and richer in iron than breast).',
    ageDevelopmentNotes: 'Great iron/zinc poultry variation in the midday meal rotation.',
    storageInstructions:
      'Cool rapidly; fridge max 24 hours or freeze plain puree at -18 °C up to 2 months (kindergesundheit-info.de / BIÖG).',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['chicken', 'iron_source', 'lunch'],
    sourceTypeText: 'German standard meal template',
    isOfficialTemplate: true,
    foodIds: ['chicken', 'sweet_potato'],
    defaultTexture: 'puree',
    recommendationType: 'official_german',
    sources: [
      GERMAN_SOURCES.gesundInsLebenPlan,
      GERMAN_SOURCES.bzfeBeikost,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
    ],
  },
  {
    id: 'recipe_lamb_veg_puree',
    titleEn: 'Lamb & Vegetable Puree',
    titleDe: 'Lamm-Gemüse-Brei',
    category: 'Iron-Rich',
    datasetCategory: 'meat_lunch',
    datasetCategoryLabel: 'Meat lunch',
    mealTypes: ['Lunch'],
    ageMonths: [6, 12],
    prepTimeApprox: '8 min',
    cookTimeApprox: '22–28 min (practical estimate)',
    prepMinutes: 8,
    cookMinutes: 25,
    cookingMethod: 'Simmering',
    yieldNote: 'Prep batch ~180 g (reference ingredient ratio)',
    yieldClarification:
      'Weights represent the cooked batch ratio (~180 g); babies typically take small fractions per sitting early on.',
    ingredients: [
      '90 g peeled carrot or pumpkin, 1.5 cm cubes',
      '50 g peeled potato or sweet potato, 1.5 cm cubes',
      '25–30 g lean boneless lamb (fat/gristle trimmed), 1 cm dice',
      '1 tsp (5 g) rapeseed oil (Rapsöl)',
    ],
    steps: [
      'Simmer diced lamb in ~120 ml unsalted water covered for 10 minutes.',
      'Add carrot/pumpkin and potato cubes; simmer covered 12–16 minutes until vegetables squash flat and lamb is completely cooked through (zero pink).',
      'Blend smoothly with a splash of cooking water and stir in 1 tsp rapeseed oil.',
    ],
    textureInstructions: 'Smooth savory puree.',
    ageDevelopmentNotes: 'High-iron meat alternative to beef.',
    storageInstructions:
      'Refrigerate covered max 24 hours or freeze plain puree at -18 °C up to 2 months (kindergesundheit-info.de / BIÖG).',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['lamb', 'iron_source', 'lunch'],
    sourceTypeText: 'Practical variation',
    isOfficialTemplate: false,
    foodIds: ['lamb', 'carrot', 'potato'],
    defaultTexture: 'puree',
    recommendationType: 'practical_suggestion',
    sources: [
      GERMAN_SOURCES.gesundInsLebenPlan,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
      GERMAN_SOURCES.practicalPrep,
    ],
  },
  {
    id: 'recipe_shredded_meat',
    titleEn: 'Boneless Slow-Cooked Shredded Meat (BLW)',
    titleDe: 'Butterweich geschmortes Zupffleisch (ohne Knochen)',
    category: 'Iron-Rich',
    datasetCategory: 'meat_lunch',
    datasetCategoryLabel: 'Meat lunch',
    mealTypes: ['Lunch'],
    ageMonths: [7, 12],
    prepTimeApprox: '10 min',
    cookTimeApprox: '3–4 hours low simmer/slow cooker (practical estimate)',
    prepMinutes: 10,
    cookMinutes: 210,
    cookingMethod: 'Slow cooking / Braising',
    yieldNote: 'Multi-portion batch (150 g raw meat — freeze in small tastes)',
    yieldClarification:
      'Uses 150 g meat solely so the pot braises evenly—portion into tiny 20–30 g tastes or 1–2 soft shredded strands/strips per meal.',
    ingredients: [
      '150 g boneless, skinless beef chuck OR boneless chicken thighs (all visible fat, gristle, and bone checked/removed)',
      '150 ml unsalted water or mild homemade unsalted vegetable broth',
      '1 small carrot & 1 small parsnip (for natural aroma while braising)',
      '1–2 tsp rapeseed oil (to moisten when serving)',
    ],
    steps: [
      'Verify 100% boneless meat with clean fingers; trim tough sinew/gristle.',
      'Place meat, carrot, parsnip, and unsalted water in a slow cooker or heavy lidded Dutch oven.',
      'Cook on LOW (3–4 hours) or very low oven (140°C covered for ~2.5–3 hours) until meat pulls apart effortlessly with two forks and is thoroughly cooked throughout.',
      'Shred into soft, short, moist strands (or slice wide soft strips across the grain) and toss with a spoonful of warm braising liquid and rapeseed oil.',
    ],
    textureInstructions:
      'Very moist, tender shredded meat strands for finger-food self-feeding or mixed into mashed potato. Never serve dry chunks.',
    ageDevelopmentNotes:
      'Ideal way to serve iron-rich meat in a combined BLW + spoon-fed approach without choking risk from dry chunks or bones.',
    storageInstructions:
      'Chill promptly; freeze in small ~25 g portions with a spoonful of braising broth at -18 °C for up to 2 months (kindergesundheit-info.de / BIÖG) so meat stays moist upon reheating.',
    allergenWarnings: [
      'No common top allergens. Strictly verify 0% bone fragments or gristle.',
    ],
    allergens: [],
    tags: ['beef', 'chicken', 'iron_source', 'lunch', 'blw'],
    sourceTypeText: 'Practical variation',
    isOfficialTemplate: false,
    foodIds: ['beef', 'chicken', 'carrot', 'parsnip'],
    defaultTexture: 'finger_food',
    recommendationType: 'practical_suggestion',
    sources: [
      GERMAN_SOURCES.gesundInsLebenPlan,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
      GERMAN_SOURCES.practicalPrep,
    ],
  },

  // ==================== PORRIDGE RECIPES ====================
  {
    id: 'recipe_milk_cereal_porridge',
    titleEn: 'Evening Milk-Cereal Porridge (Milch-Getreide-Brei)',
    titleDe: 'Abendbrei: Milch-Getreide-Brei',
    category: 'Porridge',
    datasetCategoryLabel: 'Porridge',
    mealTypes: ['Dinner'],
    ageMonths: [6, 12],
    prepTimeApprox: '3 min',
    cookTimeApprox: '4–6 min (practical estimate)',
    prepMinutes: 3,
    cookMinutes: 5,
    cookingMethod: 'Stovetop simmering',
    yieldNote: 'German evening porridge ratio (~180–200 g cooked)',
    yieldClarification:
      'Matches the standard German full-meal recipe ratio (~180–200 g cooked)—your baby does not need to eat the entire bowl; offer according to hunger cues alongside breast/bottle feeds.',
    ingredients: [
      '150–180 ml pasteurized whole cow’s milk (3.5% fat) — OR expressed breast milk / infant formula',
      '20 g fine rolled oats (zarte Haferflocken) or baby whole-grain semolina (Vollkorngrieß)',
      '20 g (approx. 1.5 tbsp) mild fruit puree (e.g., steamed mashed apple or pear for vitamin C)',
      'No added sugar, salt, or honey',
    ],
    steps: [
      'Pour milk into a small saucepan and bring gently to a low simmer while stirring.',
      'Whisk in 20 g oats or semolina and simmer on low heat for 3–5 minutes until soft and creamy (note: if using breast milk, cook oats in a splash of water first and stir warm breast milk in after cooling slightly so breast milk properties are preserved).',
      'Remove from heat, let cool slightly, and stir in 1.5 tbsp apple or pear puree.',
    ],
    textureInstructions:
      'Smooth warm spoonable porridge (or cooled into sliceable baked/firm porridge fingers when self-feeding).',
    ageDevelopmentNotes:
      'Official German 2nd complementary meal (Abendbrei), typically added once midday complementary feeding is established. Cow’s milk is used cooked in porridge only—never as a drink before 12 months.',
    storageInstructions: 'Prepare fresh before serving; discard warmed leftovers after the meal.',
    allergenWarnings: [
      'Contains Milk (if using cow’s milk). Contains Gluten if using wheat/spelt semolina.',
    ],
    allergens: ['Milk', 'Cereals containing gluten (oats/wheat)'],
    tags: ['dinner', 'porridge', 'milk', 'oats'],
    sourceTypeText: 'German standard milk-cereal porridge template',
    isOfficialTemplate: true,
    foodIds: ['milk_porridge', 'oats', 'apple'],
    defaultTexture: 'puree',
    recommendationType: 'official_german',
    sources: [GERMAN_SOURCES.gesundInsLebenPlan, GERMAN_SOURCES.bzfeBeikost],
  },
  {
    id: 'recipe_oat_porridge',
    titleEn: 'Simple Oat Porridge (Dairy-Free Option)',
    titleDe: 'Einfacher Haferbrei (mit Wasser oder Muttermilch)',
    category: 'Porridge',
    datasetCategoryLabel: 'Porridge',
    mealTypes: ['Breakfast', 'Dinner'],
    ageMonths: [5, 12],
    prepTimeApprox: '2 min',
    cookTimeApprox: '4–6 min (practical estimate)',
    prepMinutes: 2,
    cookMinutes: 5,
    cookingMethod: 'Stovetop simmering',
    yieldNote: 'Prep batch ~150 g (reference ingredient ratio)',
    yieldClarification:
      'Prepares a smooth batch (~150 g) that thickens evenly in a small pot; let your baby’s appetite decide the portion eaten.',
    ingredients: [
      '20 g fine rolled oats (zarte Haferflocken) or Schmelzflocken',
      '140 ml drinking water (or 100 ml water + 40 ml expressed breast milk stirred in after cooking)',
      '1 tsp rapeseed oil (Rapsöl) or 1–2 tbsp mashed banana/steamed apple',
    ],
    steps: [
      'Simmer oats in water over low heat for 4–5 minutes, stirring continuously until creamy.',
      'Remove from heat; stir in rapeseed oil (if making plain/savory) or mashed fruit / breast milk.',
      'Check temperature before offering.',
    ],
    textureInstructions: 'Soft creamy porridge; easily pre-loaded onto a baby spoon.',
    ageDevelopmentNotes: 'Iron-rich oat base great before cow’s milk is introduced or on dairy-free days.',
    storageInstructions: 'Prepare fresh for best texture; refrigerate plain cooked oats up to 24 hours max.',
    allergenWarnings: [
      'Check oat packaging if strict gluten-free is desired; oats naturally pair well alongside early cereal exposure.',
    ],
    allergens: ['Cereals containing gluten (oats)'],
    tags: ['breakfast', 'dinner', 'oats', 'dairy_free'],
    sourceTypeText: 'Practical variation',
    isOfficialTemplate: false,
    foodIds: ['oats'],
    defaultTexture: 'puree',
    recommendationType: 'practical_suggestion',
    sources: [GERMAN_SOURCES.bzfeBeikost, GERMAN_SOURCES.practicalPrep],
  },
  {
    id: 'recipe_fruit_cereal_porridge',
    titleEn: 'Afternoon Fruit-Cereal Porridge (Getreide-Obst-Brei)',
    titleDe: 'Nachmittagsbrei: Getreide-Obst-Brei',
    category: 'Porridge',
    datasetCategoryLabel: 'Porridge',
    mealTypes: ['Side / Fruit'],
    ageMonths: [7, 12],
    prepTimeApprox: '5 min',
    cookTimeApprox: '4–5 min (practical estimate)',
    prepMinutes: 5,
    cookMinutes: 4,
    cookingMethod: 'Stovetop simmering (dairy-free)',
    yieldNote: 'German afternoon recipe ratio (~190 g cooked)',
    yieldClarification:
      'Ingredient ratio balances oats/millet, water, fruit, and rapeseed oil (~190 g total)—this is a reference recipe batch, not a required amount to finish.',
    ingredients: [
      '20 g fine oat flakes or baby millet flakes (Hafer- oder Hirseflocken)',
      '90–100 ml water',
      '80–100 g steamed mashed apple, pear, or peach (vitamin-C-rich)',
      '1 tsp (5 g) cold-pressed rapeseed oil (Rapsöl)',
    ],
    steps: [
      'Bring water to a gentle simmer, stir in oat or millet flakes, and cook 3–4 minutes until soft and thick.',
      'Remove from heat and cool slightly.',
      'Stir in steamed/mashed fruit puree and 1 tsp rapeseed oil.',
    ],
    textureInstructions:
      'Smooth or softly textured dairy-free porridge (keeping milk out of this meal allows the vitamin C in fruit to maximize plant iron absorption from oats/millet!).',
    ageDevelopmentNotes:
      'Official German 3rd complementary meal (Nachmittagsbrei), typically added gradually once baby is accustomed to earlier meals—adapt fruit texture (mashed/soft) to readiness.',
    storageInstructions: 'Best made fresh; refrigerate covered max 24 hours.',
    allergenWarnings: ['No dairy/milk; check cereal used.'],
    allergens: ['Cereals containing gluten (oats)'],
    tags: ['afternoon', 'oats', 'millet', 'fruit', 'dairy_free'],
    sourceTypeText: 'German standard afternoon fruit-cereal porridge template',
    isOfficialTemplate: true,
    foodIds: ['oats', 'millet', 'apple', 'pear'],
    defaultTexture: 'puree',
    recommendationType: 'official_german',
    sources: [GERMAN_SOURCES.gesundInsLebenPlan, GERMAN_SOURCES.bzfeBeikost],
  },

  // ==================== FRUIT RECIPES & MASHES ====================
  {
    id: 'recipe_pear_apple_puree',
    titleEn: 'Steamed Pear & Apple Puree',
    titleDe: 'Birnen-Apfel-Mus (gedämpft)',
    category: 'Fruit',
    datasetCategory: 'fruit_puree',
    datasetCategoryLabel: 'Fruit purée',
    mealTypes: ['Side / Fruit'],
    ageMonths: [5, 12],
    prepTimeApprox: '4 min',
    cookTimeApprox: '6–8 min (practical estimate)',
    prepMinutes: 4,
    cookMinutes: 7,
    cookingMethod: 'Steaming or light poaching',
    yieldNote: 'Prep batch ~100 g (no added sugar)',
    yieldClarification:
      'Ingredient weights prepare ~100 g soft steamed fruit mash; serve a few teaspoons alone, alongside porridge, or atop oats/millet to boost plant iron absorption.',
    ingredients: [
      '50 g ripe sweet pear, peeled, cored, sliced thinly',
      '50 g mild sweet apple (e.g., Elstar or Gala), peeled, cored, sliced thinly',
      '2 tbsp water (for gentle steaming)',
    ],
    steps: [
      'Peel and core apple and pear; slice thinly so they soften evenly.',
      'Steam or simmer covered in 2 tbsp unsalted water for 6–8 minutes until pieces squash effortlessly between thumb and forefinger.',
      'Mash with a fork or blend briefly until smooth (reserve a few soft steamed slices for finger-food practice if ready).',
    ],
    textureInstructions:
      'Silky mild fruit puree or fork-mashed compote without added sugar, honey, or lemon juice needed.',
    ageDevelopmentNotes:
      'Steaming hard raw apple and firm pear turns them safely soft between the 5th and 7th month whenever readiness cues appear.',
    storageInstructions:
      'Refrigerate covered up to 24 hours or freeze small portions at -18 °C up to 2 months (kindergesundheit-info.de / BIÖG).',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['fruit', 'apple', 'pear', 'dessert'],
    sourceTypeText: 'Simple fruit variation',
    isOfficialTemplate: false,
    foodIds: ['pear', 'apple'],
    defaultTexture: 'puree',
    recommendationType: 'practical_suggestion',
    sources: [
      GERMAN_SOURCES.bzfeBeikost,
      GERMAN_SOURCES.kindergesundheitInfoStorage,
      GERMAN_SOURCES.practicalPrep,
    ],
  },
  {
    id: 'recipe_peach_banana_mash',
    titleEn: 'Ripe Peach & Banana Mash',
    titleDe: 'Pfirsich-Bananen-Mus',
    category: 'Fruit',
    datasetCategory: 'fruit_puree',
    datasetCategoryLabel: 'Fruit purée',
    mealTypes: ['Side / Fruit'],
    ageMonths: [6, 12],
    prepTimeApprox: '3 min',
    cookTimeApprox: '0 min (no cooking when ripe)',
    prepMinutes: 3,
    cookMinutes: 0,
    cookingMethod: 'No-cook / Fresh',
    yieldNote: '1 small taste (~60–80 g)',
    yieldClarification:
      'Shows a small two-fruit taste portion; offer a spoonful or finger-food strips according to your baby’s appetite.',
    ingredients: [
      '1/2 very ripe soft peach, peeled and pitted (steam 3 min if slightly firm)',
      '1/3 ripe yellow banana',
    ],
    steps: [
      'Wash and peel ripe peach completely (remove pit). If peach feels at all firm, steam slices 3–4 minutes until soft.',
      'Fork-mash peach and ripe banana together until smooth or softly lumpy.',
      'Serve fresh immediately.',
    ],
    textureInstructions:
      'Naturally sweet, creamy mash; pairs well swirled into plain yogurt or oat porridge.',
    ageDevelopmentNotes: 'Vitamin-C-rich fresh fruit mash for warm days or quick snack/tasting moments.',
    storageInstructions: 'Best served immediately as mashed banana browns rapidly; discard leftovers.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['fruit', 'peach', 'banana', 'no_cook'],
    sourceTypeText: 'Simple fruit variation',
    isOfficialTemplate: false,
    foodIds: ['peach', 'banana'],
    defaultTexture: 'mashed',
    recommendationType: 'optional_idea',
    sources: [GERMAN_SOURCES.bzfeBeikost, GERMAN_SOURCES.practicalPrep],
  },
  {
    id: 'recipe_blueberry_apple_mash',
    titleEn: 'Crushed Blueberries & Steamed Apple',
    titleDe: 'Zerdrückte Heidelbeeren mit Apfel',
    category: 'Fruit',
    datasetCategory: 'fruit_puree',
    datasetCategoryLabel: 'Fruit purée',
    mealTypes: ['Side / Fruit'],
    ageMonths: [6, 12],
    prepTimeApprox: '4 min',
    cookTimeApprox: '5–7 min (practical estimate)',
    prepMinutes: 4,
    cookMinutes: 6,
    cookingMethod: 'Steaming & flattening berries',
    yieldNote: 'Prep batch ~80 g',
    yieldClarification:
      'Prepares a ~80 g batch; flatten/mash EVERY whole blueberry thoroughly so no intact round berry skin poses a choking hazard.',
    ingredients: [
      '60 g peeled apple slices, steamed until fork-soft',
      '20 g washed fresh or thawed blueberries, completely squashed/mashed',
    ],
    steps: [
      'Steam peeled apple slices 6–7 minutes until very soft.',
      'Wash blueberries thoroughly and press/mash every single berry flat with a fork or blend together with the warm apple.',
      'Mix until evenly purple and smooth; serve lukewarm.',
    ],
    textureInstructions: 'Smooth or soft mashed puree with zero intact round blueberries.',
    ageDevelopmentNotes: 'Antioxidant- and vitamin-C-rich fruit blend once individual fruits are tolerated.',
    storageInstructions: 'Refrigerate covered up to 24 hours; discard warmed leftovers.',
    allergenWarnings: [
      'No common top allergens. Always squash/mash round blueberries flat before serving.',
    ],
    allergens: [],
    tags: ['fruit', 'blueberries', 'apple'],
    sourceTypeText: 'Simple fruit variation',
    isOfficialTemplate: false,
    foodIds: ['blueberries', 'apple'],
    defaultTexture: 'puree',
    recommendationType: 'optional_idea',
    sources: [GERMAN_SOURCES.bzfeBeikost, GERMAN_SOURCES.practicalPrep],
  },
  {
    id: 'recipe_avocado_banana_fruit',
    titleEn: 'Creamy Avocado & Banana Blend',
    titleDe: 'Avocado-Bananen-Creme',
    category: 'Fruit',
    datasetCategory: 'fruit_puree',
    datasetCategoryLabel: 'Fruit purée',
    mealTypes: ['Side / Fruit'],
    ageMonths: [6, 12],
    prepTimeApprox: '3 min',
    cookTimeApprox: '0 min (no cooking)',
    prepMinutes: 3,
    cookMinutes: 0,
    cookingMethod: 'No-cook / Fresh',
    yieldNote: '1 small serving (~60 g)',
    yieldClarification:
      'Provides energy-dense healthy fats from avocado balanced with ripe banana sweetness—babies may eat just 2–4 spoonfuls.',
    ingredients: [
      '1/4 ripe yielding avocado, pit and skin removed',
      '1/3 ripe banana',
    ],
    steps: [
      'Scoop ripe avocado flesh cleanly from the skin (check for any firm spots).',
      'Mash avocado and ripe banana together thoroughly with a fork until silky.',
      'Serve on a pre-loaded baby spoon or spread thinly onto soft unsalted toast strips if practicing BLW.',
    ],
    textureInstructions:
      'Thick, velvety mash that clings gently to baby spoons for self-feeding practice.',
    ageDevelopmentNotes: 'Nutrient-dense, no-cook fruit pairing.',
    storageInstructions: 'Prepare right before serving; avocado and banana oxidize quickly.',
    allergenWarnings: ['No common top allergens.'],
    allergens: [],
    tags: ['fruit', 'avocado', 'banana', 'no_cook'],
    sourceTypeText: 'Optional feeding idea',
    isOfficialTemplate: false,
    foodIds: ['avocado', 'banana'],
    defaultTexture: 'mashed',
    recommendationType: 'optional_idea',
    sources: [GERMAN_SOURCES.practicalPrep],
  },
];

const DATASET_RECIPES: RecipeItem[] = BEIKOSTZEIT_RECIPES_DATASET.recipes.map(
  mapDatasetRecipeToRecipeItem
);

// Combine and deduplicate strictly by recipe.id
const combinedMap = new Map<string, RecipeItem>();
for (const r of [...LEGACY_RECIPES, ...DATASET_RECIPES]) {
  if (!combinedMap.has(r.id)) {
    combinedMap.set(r.id, r);
  }
}

export const RECIPES: RecipeItem[] = Array.from(combinedMap.values());

export const RECIPE_BY_ID: ReadonlyMap<string, RecipeItem> = new Map(
  RECIPES.map((recipe) => [recipe.id, recipe])
);

export function mergeRecipes(customRecipes?: RecipeItem[]): RecipeItem[] {
  if (!customRecipes || customRecipes.length === 0) return RECIPES;
  const seen = new Set<string>();
  const combined: RecipeItem[] = [];
  for (const r of customRecipes) {
    if (!seen.has(r.id)) {
      seen.add(r.id);
      combined.push(r);
    }
  }
  for (const r of RECIPES) {
    if (!seen.has(r.id)) {
      seen.add(r.id);
      combined.push(r);
    }
  }
  return combined;
}

export function getRecipeById(
  recipeId?: string,
  customRecipes?: RecipeItem[]
): RecipeItem | undefined {
  if (!recipeId) return undefined;
  const builtIn = RECIPE_BY_ID.get(recipeId);
  if (builtIn) return builtIn;
  return customRecipes?.find((r) => r.id === recipeId);
}

export function detectRecipeAllergenIds(
  recipe: Pick<RecipeItem, 'id' | 'allergens' | 'foodIds'>,
  allFoods?: { id: string; isCommonAllergen: boolean; allergenId?: string }[]
): string[] {
  const found = new Set<string>();
  if (recipe.id === 'recipe_milk_cereal_porridge') {
    found.add('milk');
  }
  const allergenStrings = (recipe.allergens || []).map((a) => a.toLowerCase());
  for (const s of allergenStrings) {
    if (s.includes('milk') || s.includes('dairy')) found.add('milk');
    if (s.includes('fish') || s.includes('salmon') || s.includes('cod') || s.includes('pollock')) found.add('fish');
    if (s.includes('wheat') || s.includes('gluten') || s.includes('spelt') || s.includes('semolina')) found.add('wheat');
    if (s.includes('egg')) found.add('egg');
    if (s.includes('peanut')) found.add('peanut');
    if (s.includes('tree nut') || s.includes('almond') || s.includes('hazelnut') || s.includes('cashew') || s.includes('walnut')) found.add('tree_nuts');
    if (s.includes('soy')) found.add('soy');
    if (s.includes('sesame') || s.includes('tahini')) found.add('sesame');
  }
  if (allFoods && recipe.foodIds?.length) {
    const byId = new Map(allFoods.map((f) => [f.id, f]));
    for (const fId of recipe.foodIds) {
      const f = byId.get(fId);
      if (f?.isCommonAllergen && f.allergenId) {
        found.add(f.allergenId);
      }
    }
  }
  return Array.from(found);
}

export function getFoodCombinationKey(foodIds: string[]): string {
  const unique = Array.from(new Set(foodIds.filter(Boolean))).sort();
  return unique.join('__');
}

export const RECIPE_BY_FOOD_KEY: ReadonlyMap<string, RecipeItem> = (() => {
  const map = new Map<string, RecipeItem>();
  for (const recipe of RECIPES) {
    const key = getFoodCombinationKey(recipe.foodIds);
    if (key && !map.has(key)) {
      map.set(key, recipe);
    }
  }
  return map;
})();
