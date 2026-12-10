/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Apple,
  BookOpen,
  Calendar,
  ClipboardList,
  RefreshCw,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { CalendarView } from './components/CalendarView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useAppState } from './hooks/useAppState';
import { useDailyMealNotification } from './hooks/useDailyMealNotification';
import { usePWAInstall } from './hooks/usePWAInstall';
import { usePWAUpdate } from './hooks/usePWAUpdate';
import { useTodayIso } from './hooks/useTodayIso';
import { useVisualViewport } from './hooks/useVisualViewport';
import {
  AllergenGuide,
  CalendarEntry,
  FoodItem,
  LearnSubTab,
  RecipeItem,
  TabId,
  TextureOption,
} from './types';
import { FOOD_IMAGE_MAP } from './data/foodImages';
import { detectRecipeAllergenIds, mapIngredientNameToFoodId } from './data/recipes';
import { calculateBabyAge } from './utils/dateUtils';
import { getDefaultTextureForProfile } from './utils/profileLogic';
import {
  inferShoppingCategoryFromName,
  mapFoodCategoryToShopping,
} from './utils/shoppingUtils';

const AddMealSheet = lazy(() =>
  import('./components/AddMealSheet').then((m) => ({ default: m.AddMealSheet }))
);
const FoodDetailSheet = lazy(() =>
  import('./components/FoodDetailSheet').then((m) => ({ default: m.FoodDetailSheet }))
);
const FoodsView = lazy(() =>
  import('./components/FoodsView').then((m) => ({ default: m.FoodsView }))
);
const LearnView = lazy(() =>
  import('./components/LearnView').then((m) => ({ default: m.LearnView }))
);
const MonthlyPlanEditorSheet = lazy(() =>
  import('./components/MonthlyPlanEditorSheet').then((m) => ({
    default: m.MonthlyPlanEditorSheet,
  }))
);
const OnboardingView = lazy(() =>
  import('./components/OnboardingView').then((m) => ({ default: m.OnboardingView }))
);
const ProfileHistorySheet = lazy(() =>
  import('./components/ProfileHistorySheet').then((m) => ({
    default: m.ProfileHistorySheet,
  }))
);
const QuickEditMealSheet = lazy(() =>
  import('./components/QuickEditMealSheet').then((m) => ({
    default: m.QuickEditMealSheet,
  }))
);
const RecipeDetailSheet = lazy(() =>
  import('./components/RecipeDetailSheet').then((m) => ({
    default: m.RecipeDetailSheet,
  }))
);
const RecipesView = lazy(() =>
  import('./components/RecipesView').then((m) => ({ default: m.RecipesView }))
);
const ShoppingListView = lazy(() =>
  import('./components/ShoppingListView').then((m) => ({
    default: m.ShoppingListView,
  }))
);

function TabLoadingFallback() {
  return (
    <div
      className="py-20 flex items-center justify-center"
      role="status"
      aria-label="Loading view"
    >
      <div className="w-6 h-6 rounded-full border-2 border-[#CBD5E1] border-t-[#161E29] animate-spin" />
    </div>
  );
}

const NAV_ITEMS: { id: TabId; label: string; icon: typeof Calendar }[] = [
  { id: 'today', label: 'Today', icon: Calendar },
  { id: 'list', label: 'List', icon: ClipboardList },
  { id: 'foods', label: 'Foods', icon: Apple },
  { id: 'recipes', label: 'Recipes', icon: UtensilsCrossed },
  { id: 'learn', label: 'Learn', icon: BookOpen },
];

function AppContent() {
  useVisualViewport();
  const {
    state,
    storageWarning,
    dismissStorageWarning,
    allFoods,
    customRecipes,
    allRecipes,
    updateProfile,
    completeOnboarding,
    toggleEntryCompleted,
    updateEntryOutcome,
    updateEntryTexture,
    updateEntryMealSlot,
    updateEntryNotes,
    replaceEntryFood,
    moveEntryToDate,
    skipEntry,
    unskipEntry,
    deleteEntry,
    addCalendarEntry,
    setDayMilkOnly,
    copyEntryToDates,
    clearMonthUncompleted,
    logManualFoodTrial,
    toggleFoodIntroduced,
    updateFoodCustomNotes,
    addCustomFood,
    addCustomRecipe,
    deleteCustomRecipe,
    updateAllergenTracking,
    updatePediatricianAdvice,
    exportBackupJson,
    importBackupJson,
    mergeBackupJson,
    addShoppingItem,
    populateShoppingItems,
    toggleShoppingItem,
    updateShoppingItem,
    deleteShoppingItem,
    clearCheckedShoppingItems,
    clearAllShoppingItems,
    updateNotificationSettings,
    toggleFavoriteRecipe,
    resetToInitialPlan,
  } = useAppState();

  const {
    updateAvailable,
    isUpdating,
    applyUpdate,
    dismissUpdate,
  } = usePWAUpdate();

  const {
    isInstallable: canInstallApp,
    isInstalled: isStandaloneApp,
    isAndroid,
  } = usePWAInstall();

  const [installBannerDismissed, setInstallBannerDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('beikostzeit_install_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (
      !state.onboardingCompleted ||
      typeof navigator === 'undefined' ||
      !navigator.onLine ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      const uniqueUrls = Array.from(new Set(Object.values(FOOD_IMAGE_MAP)));
      void Promise.allSettled(
        uniqueUrls.map((url) => fetch(url, { credentials: 'same-origin' }))
      );
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [state.onboardingCompleted]);

  const {
    permission: notificationPermission,
    capability: notificationCapability,
    todayPayload: todayNotificationPreview,
    inAppReminder,
    dismissInAppReminder,
    toggleNotifications,
    triggerTestNotification,
  } = useDailyMealNotification({
    enabled: state.notificationSettings?.enabled ?? false,
    time: state.notificationSettings?.time || '11:00',
    lastNotifiedDate: state.notificationSettings?.lastNotifiedDate,
    profile: state.profile,
    calendarEntries: state.calendarEntries,
    allFoods,
    customRecipes,
    onUpdateSettings: updateNotificationSettings,
  });

  const [activeTab, setActiveTab] = useState<TabId>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('tab');
      if (param && ['today', 'list', 'foods', 'recipes', 'learn'].includes(param)) {
        return param as TabId;
      }
    } catch {
      // Ignore query parsing fallback
    }
    return 'today';
  });
  const todayIso = useTodayIso();
  const [learnSubTab, setLearnSubTab] = useState<LearnSubTab>('plan');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const prevTodayIsoRef = useRef(todayIso);

  useEffect(() => {
    if (prevTodayIsoRef.current !== todayIso) {
      if (selectedDate === prevTodayIsoRef.current) {
        setSelectedDate(todayIso);
      }
      prevTodayIsoRef.current = todayIso;
    }
  }, [todayIso, selectedDate]);

  const [detailFood, setDetailFood] = useState<FoodItem | null>(null);
  const [detailRecipe, setDetailRecipe] = useState<RecipeItem | null>(null);
  const [quickEditEntryId, setQuickEditEntryId] = useState<string | null>(null);
  const [addMealDate, setAddMealDate] = useState<string | null>(null);
  const [showProfileHistory, setShowProfileHistory] = useState(false);
  const [showMonthlyEditor, setShowMonthlyEditor] = useState(false);
  const [calendarSetupMode, setCalendarSetupMode] = useState(false);
  const [safetyFocus, setSafetyFocus] = useState<'emergency' | null>(null);

  const foodById = useMemo(
    () => new Map(allFoods.map((f) => [f.id, f])),
    [allFoods]
  );

  const shoppingUncheckedCount = useMemo(
    () => (state.shoppingList || []).filter((i) => !i.checked).length,
    [state.shoppingList]
  );

  const currentAge = useMemo(
    () => calculateBabyAge(state.profile.dateOfBirth, todayIso),
    [state.profile.dateOfBirth, todayIso]
  );

  const quickEditEntry: CalendarEntry | undefined = useMemo(
    () => state.calendarEntries.find((e) => e.id === quickEditEntryId),
    [quickEditEntryId, state.calendarEntries]
  );

  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    if (tab !== 'learn') setSafetyFocus(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSafetyEmergency = () => {
    setDetailFood(null);
    setDetailRecipe(null);
    setShowProfileHistory(false);
    setSafetyFocus('emergency');
    setLearnSubTab('safety');
    setActiveTab('learn');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddFoodToCalendar = (
    food: FoodItem,
    date: string,
    texture: TextureOption,
    mealSlot: CalendarEntry['mealSlot'] = 'Midday'
  ) => {
    addCalendarEntry({
      date,
      mealSlot,
      foodId: food.id,
      texture,
      isAllergenIntro: food.isCommonAllergen,
      allergenId: food.allergenId,
      completed: false,
      skipped: false,
      outcome: 'not_offered',
      notes: '',
      recommendationType: food.recommendationType,
    });
    setSelectedDate(date);
  };

  const handleAddRecipeToCalendar = (
    recipe: RecipeItem,
    date: string,
    texture: TextureOption,
    mealSlot?: CalendarEntry['mealSlot']
  ) => {
    const inferredSlot: CalendarEntry['mealSlot'] =
      mealSlot ||
      (recipe.mealTypes?.includes('Breakfast')
        ? 'Breakfast'
        : recipe.mealTypes?.includes('Lunch')
        ? 'Midday'
        : recipe.category === 'Porridge'
        ? 'Dinner'
        : recipe.mealTypes?.includes('Side / Fruit')
        ? 'Snack / Taste'
        : 'Midday');

    const detectedAllergenIds = detectRecipeAllergenIds(recipe, allFoods);
    const detectedAllergenId = detectedAllergenIds[0];

    addCalendarEntry({
      date,
      mealSlot: inferredSlot,
      recipeId: recipe.id,
      foodId: recipe.foodIds[0],
      foodIds: recipe.foodIds,
      texture,
      isAllergenIntro:
        detectedAllergenIds.length > 0 || (recipe.allergens?.length ?? 0) > 0,
      allergenId: detectedAllergenId,
      completed: false,
      skipped: false,
      outcome: 'not_offered',
      notes: '',
      recommendationType: recipe.recommendationType,
    });
    setSelectedDate(date);
  };

  const handleScheduleAllergen = (allergen: AllergenGuide, date: string) => {
    const linkedFood = foodById.get(allergen.linkedFoodId);
    addCalendarEntry({
      date,
      mealSlot: 'Midday',
      foodId: allergen.linkedFoodId,
      texture: getDefaultTextureForProfile(
        state.profile,
        linkedFood?.suitableTextures,
        'puree'
      ),
      isAllergenIntro: true,
      allergenId: allergen.id,
      completed: false,
      skipped: false,
      outcome: 'not_offered',
      notes: '',
      recommendationType: 'official_german',
      planRationale: `Optional allergen introduction: ${allergen.nameEn}. ${allergen.startingQuantity}`,
    });
    setSelectedDate(date);
  };

  const handleAddFoodToShoppingList = (food: FoodItem) => {
    return addShoppingItem({
      name: food.nameEn,
      category: mapFoodCategoryToShopping(food.category, food.id),
      foodId: food.id,
    });
  };

  const handleAddRecipeIngredientsToList = (recipe: RecipeItem) => {
    if (recipe.structuredIngredients && recipe.structuredIngredients.length > 0) {
      const drafts: {
        name: string;
        quantity?: string;
        category: ReturnType<typeof mapFoodCategoryToShopping>;
        foodId?: string;
      }[] = [];

      for (const ing of recipe.structuredIngredients) {
        if (ing.food.trim().toLowerCase() === 'water') continue;
        const mappedFoodId = mapIngredientNameToFoodId(ing.food);
        const matchedFood = mappedFoodId ? foodById.get(mappedFoodId) : undefined;
        const qtyStr =
          ing.unit && ing.unit.trim().length > 0
            ? `${ing.quantity} ${ing.unit}`
            : String(ing.quantity);

        drafts.push({
          name: matchedFood ? matchedFood.nameEn : ing.food,
          quantity: qtyStr,
          category: matchedFood
            ? mapFoodCategoryToShopping(matchedFood.category, matchedFood.id)
            : inferShoppingCategoryFromName(ing.food),
          foodId: matchedFood?.id,
        });
      }
      return populateShoppingItems(drafts);
    }

    const drafts: {
      name: string;
      category: ReturnType<typeof mapFoodCategoryToShopping>;
      foodId?: string;
    }[] = recipe.foodIds
      .map((id) => foodById.get(id))
      .filter((f): f is FoodItem => !!f)
      .map((f) => ({
        name: f.nameEn,
        category: mapFoodCategoryToShopping(f.category, f.id),
        foodId: f.id,
      }));
    if (recipe.category !== 'Porridge' && !recipe.foodIds.includes('rapeseed_oil')) {
      drafts.push({
        name: 'Rapeseed oil (Rapsöl)',
        category: 'Grains & Pantry',
        foodId: 'rapeseed_oil',
      });
    }
    return populateShoppingItems(drafts);
  };

  if (!state.onboardingCompleted) {
    return (
      <>
        <OfflineIndicator />
        <Suspense fallback={<TabLoadingFallback />}>
          <OnboardingView
            onComplete={(opts) => {
              completeOnboarding(opts);
              setSelectedDate(todayIso);
              if (!opts.autoPopulateCalendar) {
                setCalendarSetupMode(true);
                setShowMonthlyEditor(true);
              }
            }}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#161E29]">
      <OfflineIndicator />

      {storageWarning && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-950 flex items-center justify-between gap-3 print:hidden"
        >
          <div className="flex items-center gap-2 max-w-6xl mx-auto flex-1">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{storageWarning}</span>
          </div>
          <button
            type="button"
            onClick={dismissStorageWarning}
            className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-amber-100 flex items-center justify-center text-amber-800 shrink-0"
            aria-label="Dismiss storage warning"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {updateAvailable && (
        <div
          role="status"
          className="bg-[#161E29] text-white px-4 py-2 text-xs flex items-center justify-between gap-3 print:hidden"
        >
          <div className="max-w-6xl mx-auto flex-1 flex items-center justify-between gap-3">
            <span className="font-medium">A new version of Beikostzeit is ready.</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => void applyUpdate()}
                className="min-h-[34px] px-3 rounded-lg bg-white text-[#161E29] font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                <span>{isUpdating ? 'Updating…' : 'Reload'}</span>
              </button>
              <button
                type="button"
                onClick={dismissUpdate}
                className="min-h-[34px] min-w-[34px] rounded-lg hover:bg-white/10 flex items-center justify-center text-white/80"
                aria-label="Dismiss update notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Top Bar (Hidden on mobile so Today's food image reaches the very top edge) */}
      <header className="hidden md:block sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] print:hidden">
        <div className="max-w-6xl mx-auto h-full px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => switchTab('today')}
            className="text-lg font-bold tracking-tight text-[#161E29] whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity"
          >
            Beikostzeit
          </button>

          <nav className="flex items-center gap-6 text-sm font-medium text-[#5B6472]">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 inline-flex items-center gap-1.5 ${
                  activeTab === item.id
                    ? 'text-[#161E29] border-[#161E29] font-semibold'
                    : 'border-transparent hover:text-[#161E29]'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'list' && shoppingUncheckedCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-[#5B6472]">
                    ({shoppingUncheckedCount})
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setShowProfileHistory(true)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#161E29] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              aria-label="Open baby profile, history, and backup"
            >
              <User className="w-3.5 h-3.5 text-[#161E29]" />
              <span>
                {state.profile.name} · {currentAge.shortLabel}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Content Area */}
      <main
        className={`flex-1 w-full pb-24 md:pb-10 ${
          activeTab === 'today'
            ? ''
            : 'max-w-5xl mx-auto px-4 pt-4 md:px-6 md:pt-6'
        }`}
      >
        {activeTab === 'today' && (
          <CalendarView
            profile={state.profile}
            calendarEntries={state.calendarEntries}
            allFoods={allFoods}
            customRecipes={customRecipes}
            foodTracking={state.foodTracking}
            allergenTracking={state.allergenTracking}
            pediatricianAdvice={state.pediatricianAdvice}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onToggleCompleted={toggleEntryCompleted}
            onUpdateOutcome={updateEntryOutcome}
            onUpdateTexture={updateEntryTexture}
            onUpdateNotes={updateEntryNotes}
            onUnskipEntry={unskipEntry}
            onOpenFoodDetail={(food) => setDetailFood(food)}
            onOpenQuickEdit={(entry) => setQuickEditEntryId(entry.id)}
            onOpenAddMeal={(date) => setAddMealDate(date)}
            onOpenSafetyEmergency={handleOpenSafetyEmergency}
            onOpenRecipeDetail={(recipe) => setDetailRecipe(recipe)}
            onOpenMonthlyEditor={() => setShowMonthlyEditor(true)}
            onOpenProfile={() => setShowProfileHistory(true)}
            onQuickScheduleFood={handleAddFoodToCalendar}
            onQuickScheduleRecipe={handleAddRecipeToCalendar}
            onQuickScheduleEntry={(entry) => {
              addCalendarEntry(entry);
              setSelectedDate(entry.date);
            }}
            milkOnlyDates={state.milkOnlyDates || []}
            onSetDayMilkOnly={setDayMilkOnly}
            inAppMealReminder={inAppReminder}
            onDismissInAppReminder={dismissInAppReminder}
          />
        )}

        {activeTab === 'list' && (
          <Suspense fallback={<TabLoadingFallback />}>
            <ShoppingListView
              babyName={state.profile.name}
              items={state.shoppingList || []}
              calendarEntries={state.calendarEntries}
              allFoods={allFoods}
              customRecipes={customRecipes}
              selectedDate={selectedDate}
              onAddItem={addShoppingItem}
              onPopulateItems={populateShoppingItems}
              onToggleItem={toggleShoppingItem}
              onUpdateItem={updateShoppingItem}
              onDeleteItem={deleteShoppingItem}
              onClearChecked={clearCheckedShoppingItems}
              onClearAll={clearAllShoppingItems}
            />
          </Suspense>
        )}

        {activeTab === 'foods' && (
          <Suspense fallback={<TabLoadingFallback />}>
            <FoodsView
              profile={state.profile}
              allFoods={allFoods}
              foodTracking={state.foodTracking}
              calendarEntries={state.calendarEntries}
              allergenTracking={state.allergenTracking}
              pediatricianAdvice={state.pediatricianAdvice}
              onSelectFood={(food) => setDetailFood(food)}
              onAddCustomFood={addCustomFood}
            />
          </Suspense>
        )}

        {activeTab === 'recipes' && (
          <Suspense fallback={<TabLoadingFallback />}>
            <RecipesView
              profile={state.profile}
              recipes={allRecipes}
              allFoods={allFoods}
              favoriteRecipeIds={state.favoriteRecipeIds || []}
              onToggleFavorite={toggleFavoriteRecipe}
              onSelectRecipe={(recipe) => setDetailRecipe(recipe)}
              onAddCustomRecipe={addCustomRecipe}
            />
          </Suspense>
        )}

        {activeTab === 'learn' && (
          <Suspense fallback={<TabLoadingFallback />}>
            <LearnView
              subTab={learnSubTab}
              onChangeSubTab={(sub) => {
                setLearnSubTab(sub);
                if (sub !== 'safety') setSafetyFocus(null);
              }}
              profile={state.profile}
              calendarEntries={state.calendarEntries}
              allFoods={allFoods}
              foodTracking={state.foodTracking}
              allergenTracking={state.allergenTracking}
              pediatricianAdvice={state.pediatricianAdvice}
              onUpdateAllergenTracking={updateAllergenTracking}
              onUpdatePediatricianAdvice={updatePediatricianAdvice}
              onScheduleAllergen={handleScheduleAllergen}
              onLogTrial={logManualFoodTrial}
              onOpenSafetyEmergency={handleOpenSafetyEmergency}
              onOpenProfileModal={() => setShowProfileHistory(true)}
              safetyFocus={safetyFocus}
            />
          </Suspense>
        )}
      </main>

      {/* Mobile Android / PWA Install Bar (hidden automatically once installed) */}
      {!isStandaloneApp &&
        !installBannerDismissed &&
        (canInstallApp || isAndroid) &&
        !detailFood &&
        !detailRecipe &&
        !addMealDate &&
        !quickEditEntry &&
        !showProfileHistory &&
        !showMonthlyEditor && (
          <div className="md:hidden fixed bottom-20 left-3 right-3 z-30 max-w-md mx-auto bg-white/95 backdrop-blur-md border border-[#CBD5E1] rounded-2xl shadow-lg px-3.5 py-2.5 flex items-center justify-between gap-2.5 print:hidden">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#161E29] truncate">
                Install Beikostzeit App
              </div>
              <div className="text-[11px] text-[#5B6472] truncate">
                Add to your Android home screen for offline use
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <PWAInstallButton compact label="Install" />
              <button
                type="button"
                onClick={() => {
                  setInstallBannerDismissed(true);
                  try {
                    sessionStorage.setItem('beikostzeit_install_banner_dismissed', '1');
                  } catch {
                    // Ignore private mode errors
                  }
                }}
                className="min-h-[40px] min-w-[40px] rounded-xl text-[#5B6472] hover:bg-[#F1F5F9] flex items-center justify-center"
                aria-label="Dismiss install prompt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

      {/* Fixed Floating 5-Tab Bottom Dock (Today · List · Foods · Recipes · Learn) */}
      <nav
        aria-label="Primary Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pb-safe pointer-events-none print:hidden"
      >
        <div className="pointer-events-auto max-w-md mx-auto bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-2xl shadow-lg shadow-slate-900/5 grid grid-cols-5 h-16 items-center px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`min-h-[48px] px-1 flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors relative ${
                  isActive
                    ? 'text-[#161E29]'
                    : 'text-[#64748B] hover:text-[#161E29]'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className={`w-[20px] h-[20px] ${
                      isActive ? 'stroke-[2.4]' : 'stroke-[1.7]'
                    }`}
                  />
                  {item.id === 'list' && shoppingUncheckedCount > 0 && (
                    <span className="ml-0.5 text-[9px] font-mono tabular-nums font-bold text-[#161E29]">
                      {shoppingUncheckedCount}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[11px] leading-tight whitespace-nowrap ${
                    isActive ? 'font-bold text-[#161E29]' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Detail Sheets (lazy-loaded on demand) */}
      <Suspense fallback={null}>
        {quickEditEntry && (
          <QuickEditMealSheet
            key={quickEditEntry.id}
            profile={state.profile}
            entry={quickEditEntry}
            dayEntries={state.calendarEntries.filter((e) => e.date === quickEditEntry.date)}
            allFoods={allFoods}
            customRecipes={customRecipes}
            foodTracking={state.foodTracking}
            onClose={() => setQuickEditEntryId(null)}
            onReplaceFood={(entryId, opts) => replaceEntryFood(entryId, opts)}
            onAddEntry={(newEntry) => {
              addCalendarEntry(newEntry, { autoCombineSameSlot: false });
              setSelectedDate(newEntry.date);
            }}
            onMoveToDate={(entryId, targetDate) => {
              moveEntryToDate(entryId, targetDate);
              setSelectedDate(targetDate);
            }}
            onSkipDay={(entryId, shiftLaterDays) => skipEntry(entryId, shiftLaterDays)}
            onChangeMealSlot={(entryId, slot) => updateEntryMealSlot(entryId, slot)}
            onMarkMilkOnly={() => setDayMilkOnly(quickEditEntry.date, true)}
            onAddIngredientsToList={populateShoppingItems}
            onDelete={(entryId) => deleteEntry(entryId)}
          />
        )}

        {addMealDate && (
          <AddMealSheet
            key={addMealDate}
            profile={state.profile}
            date={addMealDate}
            existingSlots={state.calendarEntries
              .filter((e) => e.date === addMealDate && !e.skipped)
              .map((e) => e.mealSlot)}
            calendarEntries={state.calendarEntries}
            allergenTracking={state.allergenTracking}
            pediatricianAdvice={state.pediatricianAdvice}
            isMilkOnlyDay={(state.milkOnlyDates || []).includes(addMealDate)}
            allFoods={allFoods}
            customRecipes={customRecipes}
            foodTracking={state.foodTracking}
            onClose={() => setAddMealDate(null)}
            onAdd={(entry, options) => {
              addCalendarEntry(entry, options);
              setSelectedDate(entry.date);
            }}
            onSetMilkOnly={() => {
              setDayMilkOnly(addMealDate, true);
              setSelectedDate(addMealDate);
            }}
          />
        )}

        {showProfileHistory && (
          <ProfileHistorySheet
            profile={state.profile}
            allFoods={allFoods}
            customRecipes={customRecipes}
            foodTracking={state.foodTracking}
            calendarEntries={state.calendarEntries}
            allergenTracking={state.allergenTracking}
            pediatricianAdvice={state.pediatricianAdvice}
            onClose={() => setShowProfileHistory(false)}
            onUpdateProfile={updateProfile}
            onSelectFood={(food) => setDetailFood(food)}
            onExportBackup={exportBackupJson}
            onImportBackup={importBackupJson}
            onMergeBackup={mergeBackupJson}
            onResetPlan={(mode) => {
              resetToInitialPlan(mode);
              setSelectedDate(todayIso);
              setShowProfileHistory(false);
            }}
            notificationSettings={state.notificationSettings}
            notificationPermission={notificationPermission}
            notificationInIframe={notificationCapability.inIframe}
            todayNotificationPreview={todayNotificationPreview}
            onToggleNotifications={toggleNotifications}
            onUpdateNotificationTime={(newTime) =>
              updateNotificationSettings({ time: newTime })
            }
            onTestNotification={triggerTestNotification}
          />
        )}

        {showMonthlyEditor && (
          <MonthlyPlanEditorSheet
            profile={state.profile}
            initialDate={selectedDate}
            isSetupMode={calendarSetupMode}
            calendarEntries={state.calendarEntries}
            allFoods={allFoods}
            customRecipes={customRecipes}
            foodTracking={state.foodTracking}
            allergenTracking={state.allergenTracking}
            pediatricianAdvice={state.pediatricianAdvice}
            milkOnlyDates={state.milkOnlyDates || []}
            onClose={() => {
              setShowMonthlyEditor(false);
              setCalendarSetupMode(false);
            }}
            onSelectDate={(iso) => setSelectedDate(iso)}
            onAddEntry={addCalendarEntry}
            onReplaceEntry={replaceEntryFood}
            onMoveEntry={moveEntryToDate}
            onCopyEntryToDates={copyEntryToDates}
            onDeleteEntry={deleteEntry}
            onClearMonthUncompleted={clearMonthUncompleted}
            onSetDayMilkOnly={setDayMilkOnly}
            onOpenFoodDetail={(food) => setDetailFood(food)}
            onOpenRecipeDetail={(recipe) => setDetailRecipe(recipe)}
          />
        )}

        {detailFood && (
          <FoodDetailSheet
            key={detailFood.id}
            profile={state.profile}
            food={detailFood}
            record={state.foodTracking[detailFood.id]}
            pediatricianAdvice={state.pediatricianAdvice}
            calendarEntries={state.calendarEntries}
            allergenTracking={state.allergenTracking}
            allFoods={allFoods}
            onClose={() => setDetailFood(null)}
            onToggleIntroduced={toggleFoodIntroduced}
            onLogTrial={logManualFoodTrial}
            onUpdateNotes={updateFoodCustomNotes}
            onAddToCalendar={handleAddFoodToCalendar}
            onAddToShoppingList={handleAddFoodToShoppingList}
            onOpenSafety={() => {
              setDetailFood(null);
              setLearnSubTab('safety');
              switchTab('learn');
            }}
          />
        )}

        {detailRecipe && (
          <RecipeDetailSheet
            key={detailRecipe.id}
            profile={state.profile}
            recipe={detailRecipe}
            allFoods={allFoods}
            calendarEntries={state.calendarEntries}
            isFavorite={(state.favoriteRecipeIds || []).includes(detailRecipe.id)}
            onToggleFavorite={() => toggleFavoriteRecipe(detailRecipe.id)}
            onClose={() => setDetailRecipe(null)}
            onAddToCalendar={handleAddRecipeToCalendar}
            onAddIngredientsToList={handleAddRecipeIngredientsToList}
            onUpdateOutcome={updateEntryOutcome}
            onUpdateNotes={updateEntryNotes}
            onDeleteCustomRecipe={(recipeId) => {
              deleteCustomRecipe(recipeId);
              setDetailRecipe(null);
            }}
          />
        )}
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
