import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  Copy,
  LayoutGrid,
  Plus,
  Search,
  ShoppingBasket,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { CalendarEntry, FoodCategory, FoodItem, RecipeItem, ShoppingCategory, ShoppingItem } from '../types';
import {
  extractShoppingItemsForDateRange,
  inferShoppingCategoryFromName,
  mapFoodCategoryToShopping,
  SHOPPING_CATEGORIES,
} from '../utils/shoppingUtils';
import { FoodIcon } from './FoodIcon';
import { dismissKeyboard, scrollSearchRowIntoView } from '../hooks/useVisualViewport';

interface ShoppingListViewProps {
  babyName?: string;
  items: ShoppingItem[];
  calendarEntries: CalendarEntry[];
  allFoods: FoodItem[];
  customRecipes?: RecipeItem[];
  selectedDate: string;
  onAddItem: (item: {
    name: string;
    quantity?: string;
    category?: ShoppingCategory;
    foodId?: string;
  }) => boolean;
  onPopulateItems: (
    items: {
      name: string;
      quantity?: string;
      category?: ShoppingCategory;
      foodId?: string;
    }[]
  ) => number;
  onToggleItem: (id: string) => void;
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<ShoppingItem, 'name' | 'quantity' | 'category'>>
  ) => void;
  onDeleteItem: (id: string) => void;
  onClearChecked: () => void;
  onClearAll: () => void;
}

const QUICK_PICK_CATEGORIES: ('All' | FoodCategory)[] = [
  'All',
  'Vegetables',
  'Fruits',
  'Meat',
  'Fish',
  'Legumes',
  'Cereals & Carbohydrates',
  'Dairy',
  'Other Foods & Allergens',
  'Oils, Herbs & Ingredients',
];

const CORE_PANTRY_STAPLES = new Set([
  'rapeseed_oil',
  'carrot',
  'potato',
  'sweet_potato',
  'zucchini',
  'oats',
  'apple',
  'beef',
]);

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({
  items,
  calendarEntries,
  allFoods,
  customRecipes,
  selectedDate,
  onAddItem,
  onPopulateItems,
  onToggleItem,
  onUpdateItem,
  onDeleteItem,
  onClearChecked,
  onClearAll,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [qtyInput, setQtyInput] = useState('');
  const [showQuickPick, setShowQuickPick] = useState(false);
  const [quickPickSearch, setQuickPickSearch] = useState('');
  const [quickPickCategory, setQuickPickCategory] = useState<'All' | FoodCategory>('All');
  const [showQuickPickFilters, setShowQuickPickFilters] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [editingQtyId, setEditingQtyId] = useState<string | null>(null);
  const [editingQtyDraft, setEditingQtyDraft] = useState('');
  const manualTextareaRef = useRef<HTMLTextAreaElement>(null);
  const quickPickSearchRowRef = useRef<HTMLDivElement>(null);

  const uncheckedItems = useMemo(() => items.filter((i) => !i.checked), [items]);
  const checkedItems = useMemo(() => items.filter((i) => i.checked), [items]);

  const groupedUnchecked = useMemo(() => {
    const map: Record<ShoppingCategory, ShoppingItem[]> = {
      Produce: [],
      'Meat & Fish': [],
      'Grains & Pantry': [],
      'Dairy & Chilled': [],
      Other: [],
    };
    for (const item of uncheckedItems) {
      const cat = map[item.category] ? item.category : 'Other';
      map[cat].push(item);
    }
    return map;
  }, [uncheckedItems]);

  const foodUsageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of calendarEntries) {
      if (entry.skipped) continue;
      const ids =
        entry.foodIds && entry.foodIds.length > 0
          ? entry.foodIds
          : entry.foodId
          ? [entry.foodId]
          : [];
      for (const id of ids) {
        counts.set(id, (counts.get(id) || 0) + 1);
      }
    }
    return counts;
  }, [calendarEntries]);

  const quickPickFoods = useMemo(() => {
    const q = quickPickSearch.trim().toLowerCase();
    const filtered = allFoods.filter((f) => {
      if (quickPickCategory !== 'All' && f.category !== quickPickCategory) return false;
      if (!q) return true;
      return (
        f.nameEn.toLowerCase().includes(q) ||
        f.nameDe.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
    return [...filtered].sort((a, b) => {
      const freqA = foodUsageCounts.get(a.id) || 0;
      const freqB = foodUsageCounts.get(b.id) || 0;
      const scoreA = freqA * 2 + (CORE_PANTRY_STAPLES.has(a.id) ? 1 : 0);
      const scoreB = freqB * 2 + (CORE_PANTRY_STAPLES.has(b.id) ? 1 : 0);
      return scoreB - scoreA;
    });
  }, [allFoods, foodUsageCounts, quickPickCategory, quickPickSearch]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => {
      setFeedback((cur) => (cur === msg ? null : cur));
    }, 2400);
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameInput.trim();
    if (!clean) return;
    const matchedFood = allFoods.find(
      (f) =>
        f.nameEn.toLowerCase() === clean.toLowerCase() ||
        f.nameDe.toLowerCase() === clean.toLowerCase()
    );
    const category = matchedFood
      ? mapFoodCategoryToShopping(matchedFood.category, matchedFood.id)
      : inferShoppingCategoryFromName(clean);

    const added = onAddItem({
      name: clean,
      quantity: qtyInput.trim() || undefined,
      category,
      foodId: matchedFood?.id,
    });
    if (added) {
      setNameInput('');
      setQtyInput('');
      setConfirmClearAll(false);
    } else {
      showToast(`"${clean}" is already on your list.`);
    }
  };

  const handleFillRange = (daysCount: number, label: string) => {
    const drafts = extractShoppingItemsForDateRange(
      calendarEntries,
      allFoods,
      selectedDate,
      daysCount,
      customRecipes
    );
    if (drafts.length === 0) {
      showToast(`No meals scheduled for ${label.toLowerCase()}.`);
      return;
    }
    const count = onPopulateItems(drafts);
    if (count === 0) {
      showToast(`${label} items are already up to date.`);
    } else {
      showToast(`Added ${count} item${count === 1 ? '' : 's'} from ${label.toLowerCase()}.`);
    }
  };

  const buildShoppingCopyText = () => {
    const sourceItems = uncheckedItems.length > 0 ? uncheckedItems : items;
    if (sourceItems.length === 0) return '';

    const lines: string[] = [];
    for (const cat of SHOPPING_CATEGORIES) {
      const catItems = sourceItems.filter(
        (item) => (SHOPPING_CATEGORIES.includes(item.category) ? item.category : 'Other') === cat
      );
      if (catItems.length === 0) continue;
      if (lines.length > 0) lines.push('');
      lines.push(`${cat}:`);
      for (const item of catItems) {
        lines.push(`- ${item.name}${item.quantity ? ` (${item.quantity})` : ''}`);
      }
    }
    return lines.join('\n');
  };

  const copyTextWithFallback = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall back to execCommand below
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.top = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyList = async () => {
    const text = buildShoppingCopyText();
    if (!text) return;

    const count = uncheckedItems.length > 0 ? uncheckedItems.length : items.length;
    const copied = await copyTextWithFallback(text);
    if (copied) {
      setManualCopyText(null);
      setCopiedRecently(true);
      setTimeout(() => setCopiedRecently(false), 2000);
      showToast(`Copied ${count} item${count === 1 ? '' : 's'}.`);
    } else {
      setManualCopyText(text);
    }
  };

  const isFoodOnUncheckedList = (foodId: string, name: string) =>
    uncheckedItems.some(
      (i) => i.foodId === foodId || i.name.toLowerCase() === name.toLowerCase()
    );

  return (
    <div className="space-y-4">
      {/* Clean Header & Add Controls */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-[#161E29] truncate">Shopping List</h1>
            {items.length > 0 && (
              <div className="text-xs text-[#5B6472] font-mono tabular-nums">
                {uncheckedItems.length} to buy
                {checkedItems.length > 0 ? ` · ${checkedItems.length} done` : ''}
              </div>
            )}
          </div>

          {items.length > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyList}
                aria-label={copiedRecently ? 'Copied shopping list' : 'Copy shopping list'}
                title={copiedRecently ? 'Copied' : 'Copy shopping list'}
                className={`min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center transition-colors ${
                  copiedRecently
                    ? 'bg-[#16A34A] text-white'
                    : 'bg-[#161E29] text-white hover:bg-[#243041]'
                }`}
              >
                {copiedRecently ? (
                  <Check className="w-4 h-4 stroke-[2.5]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              {confirmClearAll ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClearAll(false);
                    }}
                    className="min-h-[42px] px-3 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold"
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#CBD5E1] text-[#5B6472]"
                    aria-label="Cancel clear"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="min-h-[42px] min-w-[42px] rounded-xl border border-[#CBD5E1] bg-white text-[#5B6472] hover:text-[#B91C1C] hover:border-[#FECACA] flex items-center justify-center transition-colors"
                  aria-label="Clear shopping list"
                  title="Clear list"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {feedback && (
          <div className="rounded-xl bg-[#EEF2F6] border border-[#161E29]/15 px-3.5 py-2 text-xs font-medium text-[#161E29]">
            {feedback}
          </div>
        )}

        {manualCopyText !== null && (
          <div className="rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#161E29]">Copy shopping list</span>
              <button
                type="button"
                onClick={() => setManualCopyText(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#5B6472] hover:text-[#161E29]"
                aria-label="Close copy box"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              ref={manualTextareaRef}
              readOnly
              rows={Math.min(8, Math.max(3, manualCopyText.split('\n').length))}
              value={manualCopyText}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-lg border border-[#CBD5E1] bg-white p-2.5 text-xs font-mono text-[#161E29] focus:outline-none focus:ring-2 focus:ring-[#161E29]"
            />
          </div>
        )}

        <form onSubmit={handleManualAdd} className="space-y-2.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Add item (e.g. Carrots)..."
              aria-label="Shopping item name"
              className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm text-[#161E29] focus:outline-none focus:ring-2 focus:ring-[#161E29]"
            />
            <input
              type="text"
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              placeholder="Qty"
              aria-label="Quantity"
              className="w-20 min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-2.5 text-base sm:text-sm text-[#161E29] focus:outline-none focus:ring-2 focus:ring-[#161E29]"
            />
            <button
              type="submit"
              disabled={!nameInput.trim()}
              aria-label="Add item"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#161E29] text-white inline-flex items-center justify-center hover:bg-[#243041] disabled:opacity-40 shrink-0 transition-colors"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => handleFillRange(1, 'Today')}
              className="min-h-[40px] px-2 rounded-xl border border-[#E2E8F0] bg-[#F7F8FA] hover:bg-[#F1F5F9] text-xs font-semibold text-[#161E29] inline-flex items-center justify-center gap-1.5"
            >
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Today</span>
            </button>
            <button
              type="button"
              onClick={() => handleFillRange(7, 'Next 7 days')}
              className="min-h-[40px] px-2 rounded-xl border border-[#E2E8F0] bg-[#F7F8FA] hover:bg-[#F1F5F9] text-xs font-semibold text-[#161E29] inline-flex items-center justify-center gap-1.5"
            >
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">7 Days</span>
            </button>
            <button
              type="button"
              onClick={() => setShowQuickPick((v) => !v)}
              className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                showQuickPick
                  ? 'bg-[#161E29] text-white border-[#161E29]'
                  : 'border-[#E2E8F0] bg-[#F7F8FA] hover:bg-[#F1F5F9] text-[#161E29]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Quick Pick</span>
            </button>
          </div>
        </form>
      </section>

      {/* Visual Quick-Pick Tiles (Full Food Library) */}
      {showQuickPick && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#161E29]">
              Quick Pick ({quickPickFoods.length})
            </span>
            <button
              type="button"
              onClick={() => setShowQuickPick(false)}
              className="text-xs font-semibold text-[#5B6472] hover:text-[#161E29] px-2 py-1"
            >
              Done
            </button>
          </div>

          <div ref={quickPickSearchRowRef} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                enterKeyHint="search"
                value={quickPickSearch}
                onChange={(e) => setQuickPickSearch(e.target.value)}
                onFocus={() => scrollSearchRowIntoView(quickPickSearchRowRef.current)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Search foods..."
                aria-label="Search Quick Pick foods"
                className="w-full min-h-[40px] pl-9 pr-9 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] text-base sm:text-sm text-[#161E29] focus:outline-none focus:ring-2 focus:ring-[#161E29]"
              />
              {quickPickSearch.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setQuickPickSearch('')}
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#161E29]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowQuickPickFilters((v) => !v)}
              aria-expanded={showQuickPickFilters}
              aria-label="Filter Quick Pick categories"
              title="Filter categories"
              className={`min-h-[40px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors ${
                showQuickPickFilters || quickPickCategory !== 'All'
                  ? 'bg-[#161E29] text-white border-[#161E29]'
                  : 'bg-[#F7F8FA] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              {quickPickCategory !== 'All' && (
                <span className="text-xs font-mono tabular-nums font-bold">1</span>
              )}
            </button>
          </div>

          {!showQuickPickFilters && quickPickCategory !== 'All' && (
            <div className="flex items-center justify-between gap-2 text-xs text-[#334155] bg-[#F7F8FA] rounded-xl px-3 py-1.5">
              <span className="truncate">
                Category: <strong className="text-[#161E29]">{quickPickCategory}</strong>
              </span>
              <button
                type="button"
                onClick={() => setQuickPickCategory('All')}
                className="text-xs font-semibold text-[#161E29] underline shrink-0"
              >
                Reset
              </button>
            </div>
          )}

          {showQuickPickFilters && (
            <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap gap-1.5">
              {QUICK_PICK_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setQuickPickCategory(cat)}
                  className={`min-h-[34px] px-2.5 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors ${
                    quickPickCategory === cat
                      ? 'bg-[#161E29] text-white border-[#161E29]'
                      : 'bg-white text-[#5B6472] border-[#E2E8F0] hover:bg-[#F7F8FA]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {quickPickFoods.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#5B6472]">No foods found.</div>
          ) : (
            <div
              onTouchMove={dismissKeyboard}
              className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 max-h-80 overflow-y-auto pr-0.5"
            >
              {quickPickFoods.map((food) => {
                const onList = isFoodOnUncheckedList(food.id, food.nameEn);
                const isStaple =
                  (foodUsageCounts.get(food.id) || 0) >= 2 || CORE_PANTRY_STAPLES.has(food.id);
                return (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => {
                      dismissKeyboard();
                      if (onList) {
                        const match = uncheckedItems.find(
                          (i) =>
                            i.foodId === food.id ||
                            i.name.toLowerCase() === food.nameEn.toLowerCase()
                        );
                        if (match) onDeleteItem(match.id);
                      } else {
                        onAddItem({
                          name: food.nameEn,
                          category: mapFoodCategoryToShopping(food.category, food.id),
                          foodId: food.id,
                        });
                      }
                    }}
                    className={`min-h-[96px] p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-center transition-colors relative ${
                      onList
                        ? 'bg-[#161E29] border-[#161E29] text-white'
                        : 'bg-[#F7F8FA] border-[#E2E8F0] text-[#161E29] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {isStaple && !onList && (
                      <Star
                        className="w-3 h-3 text-[#B45309] fill-[#F59E0B] absolute top-2 left-2"
                        aria-label="Frequent staple"
                      />
                    )}
                    {onList && (
                      <Check className="w-3.5 h-3.5 text-white absolute top-2 right-2" />
                    )}
                    <FoodIcon foodId={food.id} category={food.category} size="sm" />
                    <div className="w-full min-w-0">
                      <div className="text-[11px] font-semibold truncate">{food.nameEn}</div>
                      {food.nameDe && food.nameDe !== food.nameEn && (
                        <div
                          className={`text-[10px] truncate ${
                            onList ? 'text-white/70' : 'text-[#64748B]'
                          }`}
                        >
                          {food.nameDe}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Empty State or Grouped List */}
      {items.length === 0 ? (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-[#F7F8FA] flex items-center justify-center mx-auto">
            <ShoppingBasket className="w-5 h-5 text-[#5B6472]" />
          </div>
          <div className="text-sm font-semibold text-[#161E29]">Your shopping list is empty</div>
        </section>
      ) : (
        <div className="space-y-3">
          {SHOPPING_CATEGORIES.map((category) => {
            const group = groupedUnchecked[category];
            if (group.length === 0) return null;
            return (
              <section
                key={category}
                className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden"
              >
                <div className="px-4 py-2 bg-[#F7F8FA]/80 border-b border-[#E2E8F0] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#5B6472]">{category}</span>
                  <span className="text-xs font-mono tabular-nums text-[#5B6472]">
                    {group.length}
                  </span>
                </div>
                <div className="divide-y divide-[#E2E8F0]">
                  {group.map((item) => {
                    const isEditingQty = editingQtyId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="px-2.5 py-1.5 flex items-center gap-2 min-h-[54px]"
                      >
                        <button
                          type="button"
                          onClick={() => onToggleItem(item.id)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
                          aria-label={`Mark ${item.name} as bought`}
                        >
                          <span className="w-5 h-5 rounded-md border-2 border-[#CBD5E1] bg-white flex items-center justify-center hover:border-[#161E29]" />
                        </button>

                        {item.foodId && <FoodIcon foodId={item.foodId} size="sm" />}

                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onToggleItem(item.id)}
                            className="text-left w-full text-sm font-semibold text-[#161E29] truncate block"
                          >
                            {item.name}
                          </button>
                          {isEditingQty ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                onUpdateItem(item.id, {
                                  quantity: editingQtyDraft.trim() || undefined,
                                });
                                setEditingQtyId(null);
                              }}
                              className="flex items-center gap-1 mt-1"
                            >
                              <input
                                type="text"
                                value={editingQtyDraft}
                                onChange={(e) => setEditingQtyDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingQtyId(null);
                                  }
                                }}
                                placeholder="e.g. 500 g"
                                autoFocus
                                className="w-28 min-h-[34px] rounded-lg border border-[#161E29] bg-[#F7F8FA] px-2 text-xs"
                              />
                              <button
                                type="submit"
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#161E29] text-white text-xs font-semibold"
                              >
                                Save
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingQtyId(item.id);
                                setEditingQtyDraft(item.quantity || '');
                              }}
                              className="text-xs text-[#64748B] hover:text-[#161E29] text-left"
                            >
                              {item.quantity ? item.quantity : '+ qty'}
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#B91C1C] hover:bg-[#FEF2F2] shrink-0 transition-colors"
                          aria-label={`Remove ${item.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {checkedItems.length > 0 && (
            <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
              <div className="px-4 py-2 bg-[#F7F8FA]/80 border-b border-[#E2E8F0] flex items-center justify-between">
                <span className="text-xs font-bold text-[#5B6472]">
                  Done ({checkedItems.length})
                </span>
                <button
                  type="button"
                  onClick={onClearChecked}
                  className="text-xs font-semibold text-[#161E29] hover:underline py-1 px-2"
                >
                  Clear done
                </button>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {checkedItems.map((item) => (
                  <div
                    key={item.id}
                    className="px-2.5 py-1 flex items-center gap-2 min-h-[48px] opacity-70"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleItem(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
                      aria-label={`Uncheck ${item.name}`}
                    >
                      <span className="w-5 h-5 rounded-md bg-[#161E29] text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleItem(item.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="text-sm text-[#5B6472] line-through truncate block">
                        {item.name}
                        {item.quantity ? ` (${item.quantity})` : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#B91C1C]"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
