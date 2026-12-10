export type TabId = 'today' | 'list' | 'foods' | 'recipes' | 'learn';

export type LearnSubTab = 'plan' | 'allergens' | 'safety' | 'profile';

export type FoodCategory =
  | 'Vegetables'
  | 'Fruits'
  | 'Meat'
  | 'Fish'
  | 'Legumes'
  | 'Cereals & Carbohydrates'
  | 'Dairy'
  | 'Other Foods & Allergens'
  | 'Oils, Herbs & Ingredients';

export type TextureOption = 'puree' | 'mashed' | 'finger_food';

export type MealReactionOutcome =
  | 'not_offered'
  | 'loved'
  | 'accepted'
  | 'mouthed'
  | 'disliked'
  | 'refused'
  | 'gagged'
  | 'coughed'
  | 'possible_reaction';

export type SymptomTag =
  | 'hives_rash'
  | 'mouth_redness'
  | 'vomiting_spitup'
  | 'stool_tummy'
  | 'swelling'
  | 'breathing_wheeze'
  | 'gag_reflex'
  | 'texture_dislike';

export type RecommendationType =
  | 'official_german'
  | 'practical_suggestion'
  | 'optional_idea';

export interface SourceCitation {
  organization: string;
  title: string;
  url: string;
  dateChecked: string;
  type: RecommendationType;
}

export interface CookingMethodGuide {
  method:
    | 'Boiling'
    | 'Steaming'
    | 'Baking'
    | 'Roasting'
    | 'Slow cooking'
    | 'No-cook / Fresh'
    | 'Pan / Stovetop';
  approximateTime: string;
  pieceSizeOrForm: string;
  steps: string;
}

export interface FoodItem {
  id: string;
  nameEn: string;
  nameDe: string;
  category: FoodCategory;
  fromMonth?: string;
  fromMonthNote?: string;
  nutritionalBenefits: string;
  ironInfo: string;
  isGoodIronSource: boolean;
  allergenStatus: string;
  allergenId?: string;
  isCommonAllergen: boolean;
  suitableTextures: TextureOption[];
  defaultTexture: TextureOption;
  preparationSummary: string;
  cookingMethods: CookingMethodGuide[];
  softnessCheck: string;
  serveAsPuree: string;
  serveShreddedOrMinced?: string;
  serveAsFingerFood: string;
  chokingHazards: string;
  recommendationNote: string;
  recommendationType: RecommendationType;
  sources: SourceCitation[];
  isCustom?: boolean;
}

export type DatasetRecipeCategory =
  | 'vegetable_puree'
  | 'meat_lunch'
  | 'fish_lunch'
  | 'vegetarian_lunch'
  | 'fruit_puree'
  | 'breakfast_porridge';

export type RecipeMealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Side / Fruit';

export interface DatasetIngredient {
  food: string;
  quantity: number | string;
  unit: string;
}

export interface DatasetRecipeStorage {
  fridge?: string;
  freezer?: string;
  reheating?: string;
  leftovers?: string;
  isDatasetDefault?: boolean;
}

export interface RecipeItem {
  id: string;
  titleEn: string;
  titleDe: string;
  category: 'Vegetable' | 'Fruit' | 'Iron-Rich' | 'Porridge';
  datasetCategory?: DatasetRecipeCategory;
  datasetCategoryLabel?: string;
  mealTypes?: RecipeMealType[];
  ageMonths?: [number, number];
  prepTimeApprox: string;
  cookTimeApprox: string;
  prepMinutes?: number;
  cookMinutes?: number;
  cookingMethod: string;
  yieldNote: string;
  yieldClarification?: string;
  difficulty?: string;
  ingredients: string[];
  structuredIngredients?: DatasetIngredient[];
  steps: string[];
  textureInstructions: string;
  ageDevelopmentNotes: string;
  storageInstructions: string;
  storageDetails?: DatasetRecipeStorage;
  allergenWarnings: string[];
  allergens?: string[];
  tags?: string[];
  sourceTypeText?: string;
  isOfficialTemplate?: boolean;
  foodIds: string[];
  defaultTexture: TextureOption;
  recommendationType: RecommendationType;
  sources: SourceCitation[];
  isCustom?: boolean;
}

export interface AllergenGuide {
  id: string;
  nameEn: string;
  nameDe: string;
  linkedFoodId: string;
  whyAllergen: string;
  safePreparation: string;
  startingQuantity: string;
  chokingAvoidance: string;
  symptomsToWatch: string[];
  recordingGuidance: string;
  ongoingMaintenance: string;
  specialFamilyNote?: string;
  sources: SourceCitation[];
}

export interface FoodTrialEntry {
  id: string;
  date: string; // YYYY-MM-DD
  outcome: MealReactionOutcome;
  texture: TextureOption;
  symptoms?: SymptomTag[];
  notes: string;
  fromCalendarEntryId?: string;
}

export interface FoodTrackingRecord {
  foodId: string;
  introduced: boolean;
  initialBaselineCount: number;
  trials: FoodTrialEntry[];
  customNotes: string;
}

export interface CalendarEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mealSlot: 'Breakfast' | 'Midday' | 'Dinner' | 'Snack / Taste';
  foodId?: string;
  foodIds?: string[];
  recipeId?: string;
  customTitle?: string;
  texture: TextureOption;
  isAllergenIntro: boolean;
  allergenId?: string;
  completed: boolean;
  skipped: boolean;
  outcome: MealReactionOutcome;
  symptoms?: SymptomTag[];
  notes: string;
  recommendationType: RecommendationType;
  planRationale?: string;
}

export interface BabyProfile {
  name: string;
  dateOfBirth: string; // YYYY-MM-DD
  mainMilkSource: string;
  feedingApproach: string;
  goal: string;
}

export interface PediatricianAdvice {
  peanutAdviceNotes: string;
  discussedDate: string;
  clinicianName: string;
  clearedToIntroduce: 'pending' | 'yes_at_home' | 'yes_supervised' | 'deferred';
}

export interface AllergenTracking {
  allergenId: string;
  introduced: boolean;
  firstIntroducedDate?: string;
  lastOfferedDate?: string;
  toleratedRegularly: boolean;
  notes: string;
}

export type ShoppingCategory =
  | 'Produce'
  | 'Meat & Fish'
  | 'Grains & Pantry'
  | 'Dairy & Chilled'
  | 'Other';

export interface ShoppingItem {
  id: string;
  name: string;
  quantity?: string;
  category: ShoppingCategory;
  foodId?: string;
  checked: boolean;
  addedAt: string;
}

export interface DailyNotificationSettings {
  enabled: boolean;
  time: string; // HH:mm, defaults to '11:00'
  lastNotifiedDate?: string; // YYYY-MM-DD
}

export interface AppState {
  version: number;
  onboardingCompleted?: boolean;
  profile: BabyProfile;
  calendarEntries: CalendarEntry[];
  foodTracking: Record<string, FoodTrackingRecord>;
  allergenTracking: Record<string, AllergenTracking>;
  pediatricianAdvice: PediatricianAdvice;
  customFoods: FoodItem[];
  customRecipes?: RecipeItem[];
  shoppingList: ShoppingItem[];
  milkOnlyDates?: string[];
  favoriteRecipeIds?: string[];
  notificationSettings?: DailyNotificationSettings;
}
