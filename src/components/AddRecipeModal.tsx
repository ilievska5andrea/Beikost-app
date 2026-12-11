import React, { useMemo, useRef, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { BEIKOSTZEIT_RECIPES_DATASET } from '../data/beikostzeitRecipesDataset';
import { mapIngredientNameToFoodId } from '../data/recipes';
import { GERMAN_SOURCES } from '../data/sources';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { dismissKeyboard, scrollSearchRowIntoView } from '../hooks/useVisualViewport';
import {
  DatasetIngredient,
  FoodItem,
  RecipeItem,
  RecipeMealType,
  TextureOption,
} from '../types';
import { TEXTURE_LABELS } from '../utils/labels';

interface AddRecipeModalProps {
  allFoods: FoodItem[];
  existingRecipes?: RecipeItem[];
  onClose: () => void;
  onSaveRecipe: (
    recipe: RecipeItem
  ) => { ok: boolean; recipe: RecipeItem; duplicate?: boolean } | void;
}

const RECIPE_CATEGORIES: RecipeItem['category'][] = [
  'Vegetable',
  'Fruit',
  'Iron-Rich',
  'Porridge',
];

const MEAL_TYPE_OPTIONS: RecipeMealType[] = [
  'Breakfast',
  'Lunch',
  'Dinner',
  'Side / Fruit',
];

const EU_ALLERGEN_LABELS: string[] = [
  'Milk',
  'Egg',
  'Fish',
  'Gluten / Wheat',
  'Peanut',
  'Tree nuts',
  'Soy',
  'Sesame',
];

function parseIngredientLines(
  rawLines: string[],
  allFoods: FoodItem[]
): {
  ingredients: string[];
  structuredIngredients: DatasetIngredient[];
  inferredFoodIds: string[];
} {
  const cleanLines = rawLines.map((l) => l.trim()).filter(Boolean);
  const structuredIngredients: DatasetIngredient[] = [];
  const inferredFoodIds: string[] = [];

  for (const line of cleanLines) {
    // Support formats like: "Carrot — 100 g", "Carrot: 100g", or "100 g carrot"
    const sepMatch = line.match(/^([^—:\d][^—:]+?)\s*[—:-]\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]+)?$/);
    const leadingQtyMatch = line.match(/^(\d+(?:[.,]\d+)?)\s*(g|ml|tsp|tbsp|pcs|pieces|oz|cup|cups)?\s+(.+)$/i);

    let foodPart = line;
    let qtyNum = 1;
    let unit = 'portion';

    if (sepMatch) {
      foodPart = sepMatch[1].trim();
      qtyNum = Number(sepMatch[2].replace(',', '.')) || 1;
      unit = (sepMatch[3] || '').trim();
    } else if (leadingQtyMatch) {
      qtyNum = Number(leadingQtyMatch[1].replace(',', '.')) || 1;
      unit = (leadingQtyMatch[2] || '').trim();
      foodPart = leadingQtyMatch[3].trim();
    }

    structuredIngredients.push({
      food: foodPart,
      quantity: qtyNum,
      unit,
    });

    const mapped = mapIngredientNameToFoodId(foodPart);
    if (mapped && !inferredFoodIds.includes(mapped)) {
      inferredFoodIds.push(mapped);
    } else {
      const lower = foodPart.toLowerCase();
      const matched = allFoods.find(
        (f) =>
          f.nameEn.toLowerCase() === lower ||
          f.nameDe.toLowerCase() === lower ||
          lower.includes(f.nameEn.toLowerCase())
      );
      if (matched && !inferredFoodIds.includes(matched.id)) {
        inferredFoodIds.push(matched.id);
      }
    }
  }

  return {
    ingredients: cleanLines,
    structuredIngredients,
    inferredFoodIds,
  };
}

export const AddRecipeModal: React.FC<AddRecipeModalProps> = ({
  allFoods,
  existingRecipes = [],
  onClose,
  onSaveRecipe,
}) => {
  useModalBehavior(true, onClose);

  const [titleEn, setTitleEn] = useState('');
  const [titleDe, setTitleDe] = useState('');
  const [category, setCategory] = useState<RecipeItem['category']>('Vegetable');
  const [mealTypes, setMealTypes] = useState<RecipeMealType[]>(['Lunch']);
  const [minMonth, setMinMonth] = useState(6);
  const [maxMonth, setMaxMonth] = useState(12);
  const [prepMinutes, setPrepMinutes] = useState(5);
  const [cookMinutes, setCookMinutes] = useState(15);
  const [defaultTexture, setDefaultTexture] = useState<TextureOption>('puree');
  const [yieldNote, setYieldNote] = useState('1–2 baby portions');
  const [ingredientsText, setIngredientsText] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [textureGuidance, setTextureGuidance] = useState('');
  const [selectedFoodIds, setSelectedFoodIds] = useState<string[]>([]);
  const [foodSearch, setFoodSearch] = useState('');
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const foodSearchRowRef = useRef<HTMLDivElement>(null);

  const matchingFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    const list = q
      ? allFoods.filter(
          (f) =>
            f.nameEn.toLowerCase().includes(q) ||
            f.nameDe.toLowerCase().includes(q) ||
            f.category.toLowerCase().includes(q)
        )
      : allFoods.slice(0, 18);
    return list.slice(0, 24);
  }, [allFoods, foodSearch]);

  const toggleFoodId = (foodId: string) => {
    dismissKeyboard();
    setSelectedFoodIds((prev) =>
      prev.includes(foodId) ? prev.filter((id) => id !== foodId) : [...prev, foodId]
    );
  };

  const toggleMealType = (mt: RecipeMealType) => {
    setMealTypes((prev) => {
      if (prev.includes(mt)) {
        return prev.length > 1 ? prev.filter((x) => x !== mt) : prev;
      }
      return [...prev, mt];
    });
  };

  const toggleAllergen = (label: string) => {
    setSelectedAllergens((prev) =>
      prev.includes(label) ? prev.filter((a) => a !== label) : [...prev, label]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = titleEn.trim();
    if (!cleanTitle) {
      setErrorMsg('Please enter a recipe title.');
      return;
    }

    const norm = (val: string) => val.trim().replace(/\s+/g, ' ').toLowerCase();
    const cleanDe = titleDe.trim();
    const candidateKeys = [norm(cleanTitle), ...(cleanDe ? [norm(cleanDe)] : [])];
    const dupTitle = existingRecipes.find((r) => {
      const rKeys = [norm(r.titleEn), norm(r.titleDe || '')].filter(Boolean);
      return rKeys.some((k) => candidateKeys.includes(k));
    });
    if (dupTitle) {
      setErrorMsg(`"${dupTitle.titleEn}" already exists in your Recipes library.`);
      return;
    }

    const parsedIng = parseIngredientLines(ingredientsText.split('\n'), allFoods);
    const mergedFoodIds = Array.from(
      new Set([...selectedFoodIds, ...parsedIng.inferredFoodIds])
    );

    const foodById = new Map(allFoods.map((f) => [f.id, f]));
    const fallbackIngredientLines =
      parsedIng.ingredients.length > 0
        ? parsedIng.ingredients
        : mergedFoodIds
            .map((id) => foodById.get(id)?.nameEn)
            .filter((name): name is string => !!name);

    if (fallbackIngredientLines.length === 0) {
      setErrorMsg('Add at least one ingredient line or link a food below.');
      return;
    }

    const parsedSteps = stepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const finalSteps =
      parsedSteps.length > 0
        ? parsedSteps
        : [
            'Wash, peel, and chop ingredients into even pieces.',
            'Steam or simmer without added salt or sugar until completely soft.',
            'Blend, mash, or serve in soft strips appropriate for baby’s readiness.',
          ];

    const autoAllergens = new Set(selectedAllergens);
    for (const fid of mergedFoodIds) {
      const f = foodById.get(fid);
      if (f?.isCommonAllergen && f.allergenId) {
        if (f.allergenId === 'milk') autoAllergens.add('Milk');
        else if (f.allergenId === 'egg') autoAllergens.add('Egg');
        else if (f.allergenId === 'fish') autoAllergens.add('Fish');
        else if (f.allergenId === 'wheat') autoAllergens.add('Gluten / Wheat');
        else if (f.allergenId === 'peanut') autoAllergens.add('Peanut');
        else if (f.allergenId === 'tree_nuts') autoAllergens.add('Tree nuts');
        else if (f.allergenId === 'soy') autoAllergens.add('Soy');
        else if (f.allergenId === 'sesame') autoAllergens.add('Sesame');
      }
    }

    const allergenList = Array.from(autoAllergens);
    const safeMin = Math.min(minMonth, maxMonth);
    const safeMax = Math.max(minMonth, maxMonth);
    const cleanPrep = Math.max(0, Math.round(prepMinutes));
    const cleanCook = Math.max(0, Math.round(cookMinutes));

    const newRecipe: RecipeItem = {
      id: `custom_recipe_${Date.now()}`,
      titleEn: cleanTitle,
      titleDe: titleDe.trim(),
      category,
      datasetCategoryLabel: 'Custom recipe',
      mealTypes,
      ageMonths: [safeMin, safeMax],
      prepTimeApprox: `${cleanPrep} min`,
      cookTimeApprox: `${cleanCook} min`,
      prepMinutes: cleanPrep,
      cookMinutes: cleanCook,
      cookingMethod: cleanCook === 0 ? 'No-cook / Fresh' : 'Steaming / Simmering',
      yieldNote: yieldNote.trim() || '1–2 baby portions',
      yieldClarification: BEIKOSTZEIT_RECIPES_DATASET.recipe_rules.portion_sizes,
      difficulty: 'easy',
      ingredients: fallbackIngredientLines,
      structuredIngredients:
        parsedIng.structuredIngredients.length > 0
          ? parsedIng.structuredIngredients
          : undefined,
      steps: finalSteps,
      textureInstructions:
        textureGuidance.trim() ||
        'Serve smooth initially, progressing to softly mashed or squishable finger pieces as skills develop.',
      ageDevelopmentNotes: `${safeMin}–${safeMax} months (custom parent recipe; adjust texture to baby readiness).`,
      storageInstructions:
        'Cool quickly, refrigerate in a sealed container up to 24 hours, or freeze portions up to 2 months.',
      storageDetails: {
        fridge: 'Cool quickly, cover and refrigerate; use within 24 hours.',
        freezer: 'Freeze portions promptly at -18°C for up to 2 months.',
        reheating: 'Defrost in fridge and reheat thoroughly once only; check temperature.',
        leftovers: BEIKOSTZEIT_RECIPES_DATASET.storage.leftovers,
        isDatasetDefault: true,
      },
      allergenWarnings:
        allergenList.length > 0
          ? allergenList
          : ['No intentionally included EU-regulated allergens.'],
      allergens: allergenList,
      tags: ['custom'],
      sourceTypeText: 'Custom parent recipe',
      isOfficialTemplate: false,
      foodIds: mergedFoodIds,
      defaultTexture,
      recommendationType: 'optional_idea',
      sources: [GERMAN_SOURCES.practicalPrep],
      isCustom: true,
    };

    const saveResult = onSaveRecipe(newRecipe);
    if (saveResult && saveResult.ok === false) {
      setErrorMsg(`"${saveResult.recipe.titleEn}" already exists in your Recipes library.`);
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-x-0 top-0 h-[var(--vvh,100dvh)] z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add custom recipe"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl max-h-[calc(var(--vvh,100dvh)-0.5rem)] sm:max-h-[92dvh] flex flex-col bg-white sm:rounded-3xl rounded-t-3xl border border-[#E2E8F0] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0">
          <h2 className="text-base sm:text-lg font-bold text-[#161E29]">Add Custom Recipe</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add recipe dialog"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F1F5F9]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-3.5 flex-1">
          {errorMsg && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 text-xs font-medium text-[#991B1B]">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#5B6472] mb-1">
                Recipe Name (English) *
              </label>
              <input
                type="text"
                required
                value={titleEn}
                onChange={(e) => {
                  setTitleEn(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="e.g. Red Lentil & Carrot Mash"
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm text-[#161E29]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5B6472] mb-1">
                German Name (optional)
              </label>
              <input
                type="text"
                value={titleDe}
                onChange={(e) => setTitleDe(e.target.value)}
                placeholder="e.g. Rote-Linsen-Karotten-Brei"
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm text-[#161E29]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-[#5B6472] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as RecipeItem['category'])}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-2.5 text-base sm:text-sm text-[#161E29]"
              >
                {RECIPE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5B6472] mb-1">Texture</label>
              <select
                value={defaultTexture}
                onChange={(e) => setDefaultTexture(e.target.value as TextureOption)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-2.5 text-base sm:text-sm text-[#161E29]"
              >
                <option value="puree">{TEXTURE_LABELS.puree.short}</option>
                <option value="mashed">{TEXTURE_LABELS.mashed.short}</option>
                <option value="finger_food">{TEXTURE_LABELS.finger_food.short}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5B6472] mb-1">Prep (min)</label>
              <input
                type="number"
                min={0}
                max={120}
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(Number(e.target.value) || 0)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5B6472] mb-1">Cook (min)</label>
              <input
                type="number"
                min={0}
                max={240}
                value={cookMinutes}
                onChange={(e) => setCookMinutes(Number(e.target.value) || 0)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#5B6472] mb-1">
                Best Meal Time
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {MEAL_TYPE_OPTIONS.map((mt) => {
                  const active = mealTypes.includes(mt);
                  return (
                    <button
                      key={mt}
                      type="button"
                      onClick={() => toggleMealType(mt)}
                      className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-[#F7F8FA] text-[#334155] border-[#E2E8F0]'
                      }`}
                    >
                      {mt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6472] mb-1">
                    Min Age (mo)
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={24}
                    value={minMonth}
                    onChange={(e) => setMinMonth(Number(e.target.value) || 6)}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6472] mb-1">
                    Max Age (mo)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={36}
                    value={maxMonth}
                    onChange={(e) => setMaxMonth(Number(e.target.value) || 12)}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6472] mb-1">Yield</label>
                <input
                  type="text"
                  value={yieldNote}
                  onChange={(e) => setYieldNote(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm"
                />
              </div>
            </div>
          </div>

          {/* Link ingredients to Food Library for automatic tasting logs, photos & allergen checks */}
          <div className="space-y-2 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#161E29]">
                Link Foods ({selectedFoodIds.length} picked)
              </span>
              <span className="text-[11px] text-[#5B6472]">Tracks intake &amp; photo automatically</span>
            </div>
            <div ref={foodSearchRowRef} className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                enterKeyHint="search"
                value={foodSearch}
                onChange={(e) => setFoodSearch(e.target.value)}
                onFocus={() => scrollSearchRowIntoView(foodSearchRowRef.current)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Search foods (e.g. Carrot, Lentils, Oats)..."
                className="w-full min-h-[40px] pl-9 pr-9 rounded-xl border border-[#CBD5E1] bg-white text-base sm:text-sm"
              />
              {foodSearch.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setFoodSearch('')}
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#161E29]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div onTouchMove={dismissKeyboard} className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {matchingFoods.map((food) => {
                const picked = selectedFoodIds.includes(food.id);
                return (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => toggleFoodId(food.id)}
                    className={`min-h-[34px] px-2.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1 transition-colors ${
                      picked
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {picked && <Check className="w-3 h-3" />}
                    <span>{food.nameEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5B6472] mb-1">
              Ingredients &amp; Amounts (one per line)
            </label>
            <textarea
              rows={3}
              value={ingredientsText}
              onChange={(e) => {
                setIngredientsText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={'Carrot — 80 g\nRed lentils — 30 g\nRapeseed oil — 8 g'}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5B6472] mb-1">
              Preparation Steps (one step per line)
            </label>
            <textarea
              rows={3}
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              placeholder={'Peel and dice the carrots.\nSimmer carrots and lentils until very soft.\nBlend or mash and stir in rapeseed oil.'}
              className="w-full rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5B6472] mb-1">
              Texture Note (optional)
            </label>
            <input
              type="text"
              value={textureGuidance}
              onChange={(e) => setTextureGuidance(e.target.value)}
              placeholder="e.g. Smooth puree at first, gradually mash coarser"
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[#5B6472]">
              Common EU Allergens Present (optional)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EU_ALLERGEN_LABELS.map((label) => {
                const active = selectedAllergens.includes(label);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleAllergen(label)}
                    className={`min-h-[34px] px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#B45309] text-white border-[#B45309]'
                        : 'bg-[#F7F8FA] text-[#334155] border-[#CBD5E1]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-white flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#5B6472]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 min-h-[48px] rounded-xl bg-[#161E29] hover:bg-[#243041] text-white text-sm font-semibold transition-colors"
          >
            Save Recipe
          </button>
        </div>
      </form>
    </div>
  );
};
