import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Check,
  Copy,
  Download,
  FileText,
  History,
  Printer,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { ALLERGEN_GUIDES } from '../data/allergens';
import { getRecipeById } from '../data/recipes';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { usePWAUpdate } from '../hooks/usePWAUpdate';
import { useTodayIso } from '../hooks/useTodayIso';
import {
  AllergenTracking,
  BabyProfile,
  CalendarEntry,
  DailyNotificationSettings,
  FoodItem,
  FoodTrackingRecord,
  PediatricianAdvice,
  RecipeItem,
  SymptomTag,
} from '../types';
import { getEntryFoodIds } from '../utils/allergenUtils';
import { calculateBabyAge, formatGermanDate } from '../utils/dateUtils';
import { getOutcomeLabel, getSymptomLabel, summarizeFoodRecord } from '../utils/labels';
import {
  FEEDING_APPROACH_OPTIONS,
  FEEDING_GOAL_OPTIONS,
  MILK_SOURCE_OPTIONS,
  normalizeFeedingApproach,
  normalizeFeedingGoal,
  normalizeMilkSource,
} from '../utils/profileLogic';
import { analyzeIronAndNutrients } from '../utils/recommendationUtils';
import { FoodIcon } from './FoodIcon';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileHistorySheetProps {
  profile: BabyProfile;
  allFoods: FoodItem[];
  customRecipes?: RecipeItem[];
  foodTracking: Record<string, FoodTrackingRecord>;
  calendarEntries?: CalendarEntry[];
  allergenTracking?: Record<string, AllergenTracking>;
  pediatricianAdvice?: PediatricianAdvice;
  onClose: () => void;
  onUpdateProfile: (
    profile: BabyProfile,
    options?: {
      syncUpcomingTextures?: boolean;
      regenerateUpcomingPlan?: boolean;
    }
  ) => void;
  onSelectFood: (food: FoodItem) => void;
  onExportBackup: () => string;
  onImportBackup: (json: string) => { ok: boolean; error?: string };
  onMergeBackup?: (json: string) => { ok: boolean; error?: string; summary?: string };
  onResetPlan: (mode?: 'clean' | 'sample' | 'factory') => void;
  notificationSettings?: DailyNotificationSettings;
  notificationPermission?: NotificationPermission | 'unsupported';
  notificationInIframe?: boolean;
  todayNotificationPreview?: { title: string; body: string };
  onToggleNotifications?: (enabled: boolean) => Promise<{ ok: boolean; permission: NotificationPermission | 'unsupported' }>;
  onUpdateNotificationTime?: (time: string) => void;
  onTestNotification?: () => Promise<{ sentOS: boolean; permission: NotificationPermission | 'unsupported' }>;
}

type SheetTab = 'history' | 'profile' | 'backup';
type HistoryView = 'foods' | 'meals';

export const ProfileHistorySheet: React.FC<ProfileHistorySheetProps> = ({
  profile,
  allFoods,
  customRecipes,
  foodTracking,
  calendarEntries = [],
  allergenTracking = {},
  pediatricianAdvice,
  onClose,
  onUpdateProfile,
  onSelectFood,
  onExportBackup,
  onImportBackup,
  onMergeBackup,
  onResetPlan,
  notificationSettings,
  notificationPermission = 'default',
  onToggleNotifications,
  onUpdateNotificationTime,
  onTestNotification,
}) => {
  const [tab, setTab] = useState<SheetTab>('history');
  const [historyView, setHistoryView] = useState<HistoryView>('foods');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'tolerated' | 'building' | 'caution'>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [showDoctorReport, setShowDoctorReport] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);
  const [draft, setDraft] = useState<BabyProfile>(() => ({
    ...profile,
    mainMilkSource: normalizeMilkSource(profile.mainMilkSource),
    feedingApproach: normalizeFeedingApproach(profile.feedingApproach),
    goal: normalizeFeedingGoal(profile.goal),
  }));
  const [syncUpcomingTextures, setSyncUpcomingTextures] = useState(true);
  const [regenerateUpcomingPlan, setRegenerateUpcomingPlan] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mergeFileInputRef = useRef<HTMLInputElement>(null);
  const { updateAvailable, isUpdating, isChecking, applyUpdate, checkForUpdates } = usePWAUpdate();

  useModalBehavior(true, onClose);
  const todayIso = useTodayIso();
  const liveAge = useMemo(
    () => calculateBabyAge(draft.dateOfBirth, todayIso),
    [draft.dateOfBirth, todayIso]
  );

  const ironSummary = useMemo(
    () => analyzeIronAndNutrients(allFoods, foodTracking, calendarEntries, todayIso, customRecipes),
    [allFoods, foodTracking, calendarEntries, todayIso, customRecipes]
  );

  const mealHistoryRows = useMemo(() => {
    const foodMap = new Map(allFoods.map((f) => [f.id, f]));
    return calendarEntries
      .filter(
        (e) =>
          !e.skipped &&
          (e.completed || e.outcome !== 'not_offered' || (e.notes && e.notes.trim() !== ''))
      )
      .map((entry) => {
        const recipe = getRecipeById(entry.recipeId, customRecipes);
        const primaryFood = entry.foodId ? foodMap.get(entry.foodId) : undefined;
        const title =
          entry.customTitle || recipe?.titleEn || primaryFood?.nameEn || 'Planned Meal';
        return { entry, title };
      })
      .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
  }, [calendarEntries, allFoods, customRecipes]);

  const historyRows = useMemo(() => {
    return allFoods
      .map((food) => {
        const record = foodTracking[food.id];
        const summary = summarizeFoodRecord(record);
        const latestTrialNote =
          record && record.trials.length > 0
            ? [...record.trials].reverse().find((t) => t.notes && t.notes.trim() !== '')?.notes
            : undefined;
        const latestMealNote = calendarEntries
          .filter(
            (e) =>
              !e.skipped &&
              getEntryFoodIds(e, customRecipes).includes(food.id) &&
              e.notes &&
              e.notes.trim() !== ''
          )
          .sort((a, b) => b.date.localeCompare(a.date))[0]?.notes;
        const displayNote =
          record?.customNotes?.trim() || latestTrialNote?.trim() || latestMealNote?.trim() || '';
        return { food, record, summary, displayNote };
      })
      .filter(
        (row) =>
          row.summary.introduced || row.summary.timesTried > 0 || row.displayNote !== ''
      )
      .sort((a, b) => {
        const da = a.summary.lastDate || '';
        const db = b.summary.lastDate || '';
        return db.localeCompare(da);
      });
  }, [allFoods, foodTracking, calendarEntries, customRecipes]);

  const toleranceStats = useMemo(() => {
    let repeatedlyTolerated = 0;
    let buildingOrOnce = 0;
    let caution = 0;
    let totalGags = 0;
    const symptomTotals: Partial<Record<SymptomTag, number>> = {};

    for (const row of historyRows) {
      if (row.summary.toleranceStatus === 'repeatedly_tolerated') repeatedlyTolerated += 1;
      else if (row.summary.toleranceStatus === 'caution') caution += 1;
      else buildingOrOnce += 1;

      totalGags += row.summary.gagCount;
      for (const [tag, count] of Object.entries(row.summary.symptomCounts) as [
        SymptomTag,
        number
      ][]) {
        symptomTotals[tag] = (symptomTotals[tag] || 0) + count;
      }
    }
    return {
      repeatedlyTolerated,
      buildingOrOnce,
      caution,
      totalGags,
      symptomEntries: Object.entries(symptomTotals) as [SymptomTag, number][],
    };
  }, [historyRows]);

  const allergenStats = useMemo(() => {
    const items = ALLERGEN_GUIDES.map((guide) => {
      const rec = allergenTracking[guide.id];
      const foodRec = summarizeFoodRecord(foodTracking[guide.linkedFoodId]);
      const introduced = Boolean(rec?.introduced || foodRec.introduced || foodRec.timesTried > 0);
      const regular = Boolean(rec?.toleratedRegularly || foodRec.repeatedlyTolerated);
      return {
        id: guide.id,
        nameEn: guide.nameEn,
        introduced,
        regular,
        firstIntroducedDate: rec?.firstIntroducedDate || foodRec.firstDate,
        lastOfferedDate: rec?.lastOfferedDate || foodRec.lastDate,
        notes: rec?.notes?.trim() || '',
      };
    });
    const introducedCount = items.filter((i) => i.introduced).length;
    return { items, introducedCount, totalCount: ALLERGEN_GUIDES.length };
  }, [allergenTracking, foodTracking]);

  const progressStats = useMemo(() => {
    const totalFoods = allFoods.length || 1;
    const triedFoods = historyRows.length;
    const percentTried = Math.min(100, Math.round((triedFoods / totalFoods) * 100));
    const ironMeals7d =
      ironSummary.hemeIronMealsLast7Days + ironSummary.plantIronMealsLast7Days;
    return { totalFoods, triedFoods, percentTried, ironMeals7d };
  }, [allFoods.length, historyRows.length, ironSummary]);

  const filteredHistoryRows = useMemo(() => {
    return historyRows.filter((row) => {
      if (historyFilter === 'tolerated') return row.summary.repeatedlyTolerated;
      if (historyFilter === 'building') {
        return !row.summary.repeatedlyTolerated && row.summary.toleranceStatus !== 'caution';
      }
      if (historyFilter === 'caution') return row.summary.toleranceStatus === 'caution';
      return true;
    });
  }, [historyFilter, historyRows]);

  const cautionRows = useMemo(
    () =>
      historyRows.filter(
        (row) =>
          row.summary.toleranceStatus === 'caution' ||
          row.summary.reactionCount > 0 ||
          Object.keys(row.summary.symptomCounts).length > 0
      ),
    [historyRows]
  );

  const clearanceLabel = useMemo(() => {
    switch (pediatricianAdvice?.clearedToIntroduce) {
      case 'yes_at_home':
        return 'Cleared for home allergen introduction';
      case 'yes_supervised':
        return 'Clinically supervised introduction advised';
      case 'deferred':
        return 'Deferred per pediatrician';
      default:
        return 'Not yet recorded';
    }
  }, [pediatricianAdvice?.clearedToIntroduce]);

  const doctorSummaryText = useMemo(() => {
    const lines: string[] = [
      `BEIKOSTZEIT — PEDIATRICIAN FEEDING SUMMARY`,
      `Child: ${profile.name} | Born: ${formatGermanDate(profile.dateOfBirth)} (${liveAge.labelEn})`,
      `Report date: ${formatGermanDate(todayIso)} | Milk: ${profile.mainMilkSource} | Approach: ${profile.feedingApproach}`,
      ``,
      `FOOD & NUTRITION OVERVIEW`,
      `- Foods introduced: ${historyRows.length} / ${allFoods.length} (${toleranceStats.repeatedlyTolerated} tolerated 3x+)`,
      `- 7-day intake: ${ironSummary.hemeIronMealsLast7Days} heme iron, ${ironSummary.plantIronMealsLast7Days} plant iron, ${ironSummary.seaFishMealsLast7Days} sea fish, ${ironSummary.vitaminCPairingsLast7Days} Vit-C pairings`,
      `- Gagging events noted: ${toleranceStats.totalGags}x | Foods needing caution: ${toleranceStats.caution}`,
      ``,
      `8 EU COMMON ALLERGENS`,
      ...allergenStats.items.map((a) => {
        const status = a.regular
          ? 'Tolerated regularly'
          : a.introduced
          ? `Introduced${a.firstIntroducedDate ? ` (${formatGermanDate(a.firstIntroducedDate)})` : ''}`
          : 'Not yet introduced';
        const lastStr = a.lastOfferedDate ? ` | Last: ${formatGermanDate(a.lastOfferedDate)}` : '';
        return `- ${a.nameEn}: ${status}${lastStr}${a.notes ? ` — ${a.notes}` : ''}`;
      }),
    ];

    if (pediatricianAdvice) {
      lines.push(
        ``,
        `PEDIATRICIAN NOTES`,
        `- Clearance: ${clearanceLabel}${
          pediatricianAdvice.clinicianName ? ` (${pediatricianAdvice.clinicianName})` : ''
        }${
          pediatricianAdvice.discussedDate
            ? ` on ${formatGermanDate(pediatricianAdvice.discussedDate)}`
            : ''
        }`,
        ...(pediatricianAdvice.peanutAdviceNotes
          ? [`- Guidance: ${pediatricianAdvice.peanutAdviceNotes}`]
          : [])
      );
    }

    lines.push(``, `CAUTION & SYMPTOM LOG`);
    if (cautionRows.length === 0) {
      lines.push(`- No adverse reactions or symptoms recorded.`);
    } else {
      for (const { food, summary, displayNote } of cautionRows) {
        const symptomsStr = (Object.entries(summary.symptomCounts) as [SymptomTag, number][])
          .map(([tag, cnt]) => `${getSymptomLabel(tag)} (${cnt}x)`)
          .join(', ');
        lines.push(
          `- ${food.nameEn} (${food.nameDe}): ${summary.reactionCount}x reaction` +
            (symptomsStr ? ` [${symptomsStr}]` : '') +
            (summary.lastDate ? ` — Last: ${formatGermanDate(summary.lastDate)}` : '') +
            (displayNote ? ` | Note: "${displayNote}"` : '')
        );
      }
    }

    return lines.join('\n');
  }, [
    allFoods.length,
    allergenStats.items,
    cautionRows,
    clearanceLabel,
    historyRows.length,
    ironSummary,
    liveAge.labelEn,
    pediatricianAdvice,
    profile,
    todayIso,
    toleranceStats,
  ]);

  const handleCopyDoctorSummary = async () => {
    try {
      await navigator.clipboard.writeText(doctorSummaryText);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = doctorSummaryText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2500);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(draft, {
      syncUpcomingTextures,
      regenerateUpcomingPlan,
    });
    setSavedToast('Profile saved.');
    setRegenerateUpcomingPlan(false);
    setTimeout(() => setSavedToast(null), 2500);
  };

  const handleDownloadBackup = () => {
    try {
      const json = onExportBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeNameSlug =
        (profile.name || 'baby')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'baby';
      a.download = `beikostzeit_${safeNameSlug}_${todayIso}.json`;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setSavedToast('Backup JSON downloaded.');
    } catch {
      setSavedToast('Could not download backup file on this device.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportBackup(String(reader.result || ''));
      setSavedToast(result.ok ? 'Backup restored.' : result.error || 'Could not restore backup.');
    };
    reader.onerror = () => {
      setSavedToast('Could not read the selected backup file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleMergeFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onMergeBackup) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onMergeBackup(String(reader.result || ''));
      setSavedToast(
        result.ok
          ? result.summary || 'Partner records merged.'
          : result.error || 'Could not merge backup.'
      );
    };
    reader.onerror = () => {
      setSavedToast('Could not read the selected partner backup file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs print:static print:bg-white print:block"
      role="dialog"
      aria-modal="true"
      aria-label={`${profile.name}'s profile, history and backup`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col bg-[#F7F8FA] sm:rounded-3xl rounded-t-3xl shadow-2xl border border-[#E2E8F0] overflow-hidden print:max-h-none print:max-w-none print:bg-white print:border-none print:rounded-none print:shadow-none">
        {/* Header */}
        <div className="bg-white px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0 print:hidden">
          <div>
            <h2 className="text-lg font-bold text-[#161E29] leading-tight">
              {profile.name}
            </h2>
            <div className="text-xs text-[#5B6472] font-mono tabular-nums mt-0.5">
              Born {formatGermanDate(profile.dateOfBirth)} · {liveAge.labelEn}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowDoctorReport((v) => !v)}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                showDoctorReport
                  ? 'bg-[#161E29] text-white border-[#161E29]'
                  : 'bg-[#F8FAFC] text-[#161E29] border-[#E2E8F0] hover:bg-[#F1F5F9]'
              }`}
              title="Open printable pediatrician allergen & tolerance summary"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Doctor Summary</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F7F8FA]"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Tabs */}
        {!showDoctorReport && (
          <div className="bg-white px-5 pb-3 pt-2 border-b border-[#E2E8F0] grid grid-cols-3 gap-1.5 shrink-0 print:hidden">
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`min-h-[42px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'history'
                  ? 'bg-[#161E29] text-white'
                  : 'bg-[#F7F8FA] text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              <History className="w-4 h-4" />
              <span>History ({historyRows.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`min-h-[42px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'profile'
                  ? 'bg-[#161E29] text-white'
                  : 'bg-[#F7F8FA] text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              <User className="w-4 h-4" />
              <span>Profile</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('backup')}
              className={`min-h-[42px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'backup'
                  ? 'bg-[#161E29] text-white'
                  : 'bg-[#F7F8FA] text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              <Download className="w-4 h-4" />
              <span>Backup</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="overflow-y-auto p-4 sm:p-5 space-y-3.5 print:overflow-visible print:p-0">
          {savedToast && (
            <div className="rounded-xl bg-[#EEF2F6] border border-[#161E29]/20 px-4 py-2.5 text-xs font-medium text-[#161E29] print:hidden">
              {savedToast}
            </div>
          )}

          {showDoctorReport && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => setShowDoctorReport(false)}
                  className="min-h-[40px] px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#161E29] inline-flex items-center gap-1.5 hover:bg-[#F8FAFC]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to {tab === 'history' ? 'History' : tab === 'profile' ? 'Profile' : 'Backup'}</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyDoctorSummary}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#161E29] inline-flex items-center gap-1.5"
                  >
                    {copiedReport ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Summary</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#161E29] hover:bg-[#243041] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / PDF</span>
                  </button>
                </div>
              </div>

              <section className="printable-pediatrician-report bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 space-y-4 print:border-none print:p-6">
                <div className="border-b border-[#E2E8F0] pb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6472]">
                      Beikostzeit · Pediatrician Feeding Summary
                    </div>
                    <h3 className="text-lg font-bold text-[#161E29] mt-0.5">
                      {profile.name}
                    </h3>
                    <div className="text-xs text-[#5B6472] font-mono tabular-nums">
                      Born {formatGermanDate(profile.dateOfBirth)} ({liveAge.labelEn}) · {profile.mainMilkSource} · {profile.feedingApproach}
                    </div>
                  </div>
                  <div className="text-right text-xs text-[#5B6472] font-mono tabular-nums">
                    <div>Generated</div>
                    <div className="font-semibold text-[#161E29]">{formatGermanDate(todayIso)}</div>
                  </div>
                </div>

                {/* Snapshot Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
                    <div className="text-[10px] text-[#5B6472]">Foods Tried</div>
                    <div className="text-sm font-bold text-[#161E29] font-mono tabular-nums">
                      {progressStats.triedFoods} / {progressStats.totalFoods}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
                    <div className="text-[10px] text-[#5B6472]">Tolerated 3×+</div>
                    <div className="text-sm font-bold text-[#16A34A] font-mono tabular-nums">
                      {toleranceStats.repeatedlyTolerated}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
                    <div className="text-[10px] text-[#5B6472]">7d Iron / Fish</div>
                    <div className="text-sm font-bold text-[#161E29] font-mono tabular-nums">
                      {progressStats.ironMeals7d} iron · {ironSummary.seaFishMealsLast7Days} fish
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
                    <div className="text-[10px] text-[#5B6472]">Gagging / Caution</div>
                    <div className="text-sm font-bold text-[#92400E] font-mono tabular-nums">
                      {toleranceStats.totalGags}× gag · {toleranceStats.caution} caution
                    </div>
                  </div>
                </div>

                {/* Pediatrician Guidance */}
                {pediatricianAdvice && (
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs space-y-1">
                    <div className="font-bold text-[#161E29]">Pediatrician Allergen Guidance</div>
                    <div className="text-[#334155]">
                      Status: <strong className="text-[#161E29]">{clearanceLabel}</strong>
                      {pediatricianAdvice.clinicianName ? ` · ${pediatricianAdvice.clinicianName}` : ''}
                      {pediatricianAdvice.discussedDate
                        ? ` (${formatGermanDate(pediatricianAdvice.discussedDate)})`
                        : ''}
                    </div>
                    {pediatricianAdvice.peanutAdviceNotes && (
                      <div className="text-[#5B6472] italic">
                        “{pediatricianAdvice.peanutAdviceNotes}”
                      </div>
                    )}
                  </div>
                )}

                {/* 8 EU Allergens Matrix */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#161E29]">
                    8 EU Common Allergens ({allergenStats.introducedCount}/{allergenStats.totalCount} introduced)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {allergenStats.items.map((ag) => (
                      <div
                        key={ag.id}
                        className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#161E29] truncate">{ag.nameEn}</div>
                          {(ag.firstIntroducedDate || ag.lastOfferedDate) && (
                            <div className="text-[10px] text-[#5B6472] font-mono tabular-nums">
                              {ag.firstIntroducedDate ? `1st: ${formatGermanDate(ag.firstIntroducedDate)}` : ''}
                              {ag.firstIntroducedDate && ag.lastOfferedDate ? ' · ' : ''}
                              {ag.lastOfferedDate ? `Last: ${formatGermanDate(ag.lastOfferedDate)}` : ''}
                            </div>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            ag.regular
                              ? 'text-[#16A34A]'
                              : ag.introduced
                              ? 'text-[#B45309]'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {ag.regular ? 'Tolerated ✓' : ag.introduced ? 'Introduced' : 'Not yet'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Caution & Reactions */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#161E29]">
                    Reactions, Symptoms & Caution Notes
                  </div>
                  {cautionRows.length === 0 ? (
                    <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 text-xs text-[#065F46]">
                      No adverse reactions or allergen symptoms have been logged.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {cautionRows.map(({ food, summary, displayNote }) => {
                        const symptomsStr = (
                          Object.entries(summary.symptomCounts) as [SymptomTag, number][]
                        )
                          .map(([tag, cnt]) => `${getSymptomLabel(tag)} (${cnt}×)`)
                          .join(', ');
                        return (
                          <div
                            key={food.id}
                            className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#991B1B]">
                                {food.nameEn} ({food.nameDe})
                              </span>
                              <span className="font-mono tabular-nums text-[11px] text-[#7F1D1D]">
                                {summary.lastDate ? formatGermanDate(summary.lastDate) : ''}
                              </span>
                            </div>
                            {symptomsStr && (
                              <div className="text-[#7F1D1D]">Symptoms: {symptomsStr}</div>
                            )}
                            {displayNote && (
                              <div className="text-[#7F1D1D] italic">“{displayNote}”</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {!showDoctorReport && tab === 'history' && (
            <div className="space-y-3">
              {/* Compact Overview Card */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-3.5 space-y-2.5">
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] py-2 px-1">
                    <div className="text-[10px] text-[#5B6472] truncate">Tolerated 3×+</div>
                    <div className="text-sm font-bold text-[#16A34A] font-mono tabular-nums">
                      {toleranceStats.repeatedlyTolerated}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] py-2 px-1">
                    <div className="text-[10px] text-[#5B6472] truncate">Tried 1–2×</div>
                    <div className="text-sm font-bold text-[#161E29] font-mono tabular-nums">
                      {toleranceStats.buildingOrOnce}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] py-2 px-1">
                    <div className="text-[10px] text-[#5B6472] truncate">Gagging</div>
                    <div className="text-sm font-bold text-[#92400E] font-mono tabular-nums">
                      {toleranceStats.totalGags}×
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] py-2 px-1">
                    <div className="text-[10px] text-[#5B6472] truncate">Caution</div>
                    <div className="text-sm font-bold text-[#B91C1C] font-mono tabular-nums">
                      {toleranceStats.caution}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5B6472] pt-0.5 font-mono tabular-nums">
                  <span>
                    7d Iron: <strong className="text-[#161E29]">{ironSummary.hemeIronMealsLast7Days}</strong> heme ·{' '}
                    <strong className="text-[#161E29]">{ironSummary.plantIronMealsLast7Days}</strong> plant ·{' '}
                    <strong className="text-[#161E29]">{ironSummary.vitaminCPairingsLast7Days}</strong> Vit-C ·{' '}
                    <strong className="text-[#161E29]">{ironSummary.seaFishMealsLast7Days}</strong> fish
                  </span>
                  <span>{ironSummary.completedMealsLast7Days} meals</span>
                </div>

                {toleranceStats.symptomEntries.length > 0 && (
                  <div className="text-[11px] text-[#334155] border-t border-[#F1F5F9] pt-2">
                    Symptoms:{' '}
                    <strong className="text-[#161E29]">
                      {toleranceStats.symptomEntries
                        .map(([tag, cnt]) => `${getSymptomLabel(tag)} (${cnt}×)`)
                        .join(' · ')}
                    </strong>
                  </div>
                )}
              </div>

              {/* Sub-view Toggle + Filter Icon */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-white border border-[#E2E8F0] p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setHistoryView('foods')}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                      historyView === 'foods'
                        ? 'bg-[#161E29] text-white'
                        : 'text-[#5B6472] hover:text-[#161E29]'
                    }`}
                  >
                    Foods ({historyRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryView('meals');
                      setShowFilters(false);
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                      historyView === 'meals'
                        ? 'bg-[#161E29] text-white'
                        : 'text-[#5B6472] hover:text-[#161E29]'
                    }`}
                  >
                    Meals ({mealHistoryRows.length})
                  </button>
                </div>

                {historyView === 'foods' && (
                  <button
                    type="button"
                    onClick={() => setShowFilters((v) => !v)}
                    aria-label="Filter foods"
                    className={`relative min-h-[42px] min-w-[42px] rounded-xl border flex items-center justify-center transition-colors ${
                      showFilters || historyFilter !== 'all'
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'bg-white text-[#334155] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    {historyFilter !== 'all' && !showFilters && (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#16A34A]" />
                    )}
                  </button>
                )}
              </div>

              {historyView === 'foods' && showFilters && (
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${historyRows.length})` },
                      { id: 'tolerated', label: `Tolerated 3×+ (${toleranceStats.repeatedlyTolerated})` },
                      { id: 'building', label: `Tried 1–2× (${toleranceStats.buildingOrOnce})` },
                      { id: 'caution', label: `Caution (${toleranceStats.caution})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHistoryFilter(f.id)}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                        historyFilter === f.id
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-white text-[#334155] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Foods List */}
              {historyView === 'foods' && (
                filteredHistoryRows.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 text-center text-sm text-[#5B6472]">
                    No foods recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredHistoryRows.map(({ food, summary, displayNote }) => {
                      const symptomList = Object.entries(summary.symptomCounts) as [
                        SymptomTag,
                        number
                      ][];
                      return (
                        <button
                          key={food.id}
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectFood(food);
                          }}
                          className="w-full bg-white hover:bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] px-3.5 py-3 text-left space-y-1 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FoodIcon foodId={food.id} category={food.category} size="sm" />
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-[#161E29] truncate">
                                  {food.nameEn}{' '}
                                  <span className="font-normal text-[#5B6472]">/ {food.nameDe}</span>
                                </div>
                                <div className="text-[11px] text-[#5B6472] font-mono tabular-nums">
                                  {summary.lastDate ? formatGermanDate(summary.lastDate) : '—'} ·{' '}
                                  <span className="font-sans">{getOutcomeLabel(summary.latestOutcome)}</span>
                                </div>
                              </div>
                            </div>
                            <span
                              className={`text-xs font-semibold shrink-0 ${
                                summary.toleranceStatus === 'caution'
                                  ? 'text-[#B91C1C]'
                                  : summary.repeatedlyTolerated
                                  ? 'text-[#16A34A]'
                                  : 'text-[#161E29]'
                              }`}
                            >
                              {summary.toleranceLabel}
                            </span>
                          </div>

                          {(summary.gagCount > 0 ||
                            summary.coughCount > 0 ||
                            summary.reactionCount > 0 ||
                            symptomList.length > 0 ||
                            displayNote) && (
                            <div className="pl-10 space-y-0.5">
                              {(summary.gagCount > 0 ||
                                summary.coughCount > 0 ||
                                summary.reactionCount > 0 ||
                                symptomList.length > 0) && (
                                <div className="text-[11px] flex flex-wrap gap-x-2.5">
                                  {summary.gagCount > 0 && (
                                    <span className="text-[#92400E]">Gagged {summary.gagCount}×</span>
                                  )}
                                  {summary.coughCount > 0 && (
                                    <span className="text-[#92400E]">Coughed {summary.coughCount}×</span>
                                  )}
                                  {summary.reactionCount > 0 && (
                                    <span className="text-[#B91C1C] font-semibold inline-flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3" />
                                      Reaction {summary.reactionCount}×
                                    </span>
                                  )}
                                  {symptomList.length > 0 && (
                                    <span className="text-[#334155]">
                                      {symptomList
                                        .map(([tag, cnt]) => `${getSymptomLabel(tag)} (${cnt}×)`)
                                        .join(', ')}
                                    </span>
                                  )}
                                </div>
                              )}
                              {displayNote && (
                                <div className="text-xs text-[#334155] italic line-clamp-1">
                                  “{displayNote}”
                                </div>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )
              )}

              {/* Meals List */}
              {historyView === 'meals' && (
                mealHistoryRows.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 text-center text-sm text-[#5B6472]">
                    No completed meals logged yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {mealHistoryRows.map(({ entry, title }) => (
                      <div
                        key={entry.id}
                        className="rounded-2xl bg-white border border-[#E2E8F0] px-3.5 py-2.5 text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#161E29] truncate text-sm">{title}</span>
                          <span className="font-mono tabular-nums text-[11px] text-[#5B6472] shrink-0">
                            {formatGermanDate(entry.date)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#5B6472] flex flex-wrap items-center gap-x-2">
                          <span>
                            {entry.outcome !== 'not_offered'
                              ? getOutcomeLabel(entry.outcome)
                              : 'Prepared'}
                          </span>
                          {entry.notes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#161E29] italic">“{entry.notes}”</span>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          )}

          {!showDoctorReport && tab === 'profile' && (
            <div className="space-y-3.5">
              {/* Progress Snapshot */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#161E29]">Progress Snapshot</span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#5B6472]">
                    {progressStats.triedFoods} / {progressStats.totalFoods} ({progressStats.percentTried}%)
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-[#EEF2F6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#161E29] transition-all"
                    style={{ width: `${progressStats.percentTried}%` }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
                    <div className="text-[11px] text-[#5B6472]">Tolerated 3×+</div>
                    <div className="text-base font-bold text-[#16A34A] font-mono tabular-nums">
                      {toleranceStats.repeatedlyTolerated}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
                    <div className="text-[11px] text-[#5B6472]">7d Iron</div>
                    <div className="text-base font-bold text-[#161E29] font-mono tabular-nums">
                      {progressStats.ironMeals7d}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
                    <div className="text-[11px] text-[#5B6472]">Allergens</div>
                    <div className="text-base font-bold text-[#B45309] font-mono tabular-nums">
                      {allergenStats.introducedCount}/{allergenStats.totalCount}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {allergenStats.items.map((ag) => (
                    <span
                      key={ag.id}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                        ag.regular
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                          : ag.introduced
                          ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {ag.nameEn.split(' ')[0]}
                      {ag.regular ? ' ✓' : ag.introduced ? ' · 1×' : ''}
                    </span>
                  ))}
                </div>
              </div>

              {/* Profile Settings Form */}
              <form
                onSubmit={handleSaveProfile}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#5B6472] mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-[#5B6472]">Date of Birth</label>
                      <span className="text-[11px] font-mono tabular-nums text-[#5B6472]">
                        {liveAge.labelEn}
                      </span>
                    </div>
                    <input
                      type="date"
                      required
                      value={draft.dateOfBirth}
                      onChange={(e) => setDraft({ ...draft, dateOfBirth: e.target.value })}
                      className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Main Milk Source
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MILK_SOURCE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDraft({ ...draft, mainMilkSource: opt.value })}
                        className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold border transition-colors ${
                          draft.mainMilkSource === opt.value
                            ? 'bg-[#161E29] text-white border-[#161E29]'
                            : 'bg-[#F7F8FA] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Feeding Approach
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {FEEDING_APPROACH_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDraft({ ...draft, feedingApproach: opt.value })}
                        className={`min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-semibold border leading-tight transition-colors ${
                          draft.feedingApproach === opt.value
                            ? 'bg-[#161E29] text-white border-[#161E29]'
                            : 'bg-[#F7F8FA] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Feeding Goal
                  </label>
                  <select
                    value={draft.goal}
                    onChange={(e) => setDraft({ ...draft, goal: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm text-[#161E29]"
                  >
                    {FEEDING_GOAL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                  <label className="flex items-center gap-2.5 text-xs text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncUpcomingTextures}
                      onChange={(e) => setSyncUpcomingTextures(e.target.checked)}
                      className="w-4 h-4 rounded border-[#CBD5E1] accent-[#161E29]"
                    />
                    <span>Sync upcoming meal textures</span>
                  </label>

                  <label className="flex items-center gap-2.5 text-xs text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={regenerateUpcomingPlan}
                      onChange={(e) => setRegenerateUpcomingPlan(e.target.checked)}
                      className="w-4 h-4 rounded border-[#CBD5E1] accent-[#161E29]"
                    />
                    <span>Regenerate upcoming planned meals</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[48px] rounded-xl bg-[#161E29] text-white text-sm font-semibold hover:bg-[#243041] transition-colors"
                >
                  Save
                </button>
              </form>
            </div>
          )}

          {!showDoctorReport && tab === 'backup' && (
            <div className="space-y-3">
              {onToggleNotifications && (
                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#EEF2F6] flex items-center justify-center shrink-0">
                        <Bell className="w-4 h-4 text-[#161E29]" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#161E29]">Daily Reminder</h3>
                        {notificationPermission === 'denied' && (
                          <div className="text-[11px] text-[#5B6472]">In-app banner active</div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = !(notificationSettings?.enabled ?? false);
                        const res = await onToggleNotifications(next);
                        if (next) {
                          setSavedToast(
                            res.permission === 'granted'
                              ? `Daily ${notificationSettings?.time || '11:00'} reminder enabled.`
                              : 'Daily in-app reminder enabled.'
                          );
                        } else {
                          setSavedToast('Daily reminder turned off.');
                        }
                      }}
                      className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                        notificationSettings?.enabled
                          ? 'bg-[#16A34A] text-white'
                          : 'bg-[#161E29] text-white'
                      }`}
                    >
                      {notificationSettings?.enabled ? 'Enabled' : 'Enable'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 items-center">
                    <input
                      type="time"
                      aria-label="Reminder time"
                      value={notificationSettings?.time || '11:00'}
                      onChange={(e) => onUpdateNotificationTime?.(e.target.value || '11:00')}
                      className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-base sm:text-sm font-mono tabular-nums"
                    />
                    {onTestNotification && (
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await onTestNotification();
                          setSavedToast(
                            res.sentOS ? 'Test reminder sent.' : 'Test reminder shown in app.'
                          );
                        }}
                        className="w-full min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] hover:bg-[#F1F5F9] text-xs font-semibold text-[#161E29]"
                      >
                        Test Reminder
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-[#161E29]">Data & Partner Sync</h3>
                  <p className="text-[11px] text-[#5B6472] mt-0.5">
                    Share backups between parents: <strong>Merge Partner</strong> adds new meals, trials, and custom recipes without overwriting yours.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="min-h-[46px] px-4 rounded-xl bg-[#161E29] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export</span>
                  </button>

                  {onMergeBackup && (
                    <button
                      type="button"
                      onClick={() => mergeFileInputRef.current?.click()}
                      className="min-h-[46px] px-4 rounded-xl border border-[#161E29] bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#161E29] text-sm font-semibold inline-flex items-center justify-center gap-2"
                    >
                      <Users className="w-4 h-4" />
                      <span>Merge Partner</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] text-[#161E29] text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Replace</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <input
                    ref={mergeFileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleMergeFileChange}
                    className="hidden"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <PWAInstallButton label="Install App" />
                  <button
                    type="button"
                    disabled={isChecking || isUpdating}
                    onClick={async () => {
                      if (updateAvailable) {
                        await applyUpdate();
                        return;
                      }
                      const result = await checkForUpdates();
                      if (result === 'update-ready') {
                        setSavedToast('New version ready — tap Reload Update.');
                      } else if (result === 'up-to-date') {
                        setSavedToast('App is up to date.');
                      } else {
                        window.location.reload();
                      }
                    }}
                    className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      updateAvailable
                        ? 'bg-[#161E29] text-white border-[#161E29]'
                        : 'border-[#CBD5E1] bg-[#F7F8FA] hover:bg-[#F1F5F9] text-[#161E29]'
                    }`}
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isChecking || isUpdating ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {updateAvailable
                        ? isUpdating
                          ? 'Updating…'
                          : 'Reload Update'
                        : isChecking
                        ? 'Checking…'
                        : 'Check for Updates'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#161E29]">Reset Plan</h3>
                    <p className="text-[11px] text-[#5B6472]">
                      Start with a clean slate or restore the sample preview.
                    </p>
                  </div>
                  {!confirmReset && (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="min-h-[44px] px-4 rounded-xl border border-[#FCA5A5] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                {confirmReset && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onResetPlan('factory');
                        setConfirmReset(false);
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold"
                    >
                      Full Reset (Start Over)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetPlan('clean');
                        setConfirmReset(false);
                        setSavedToast('Cleared logs and started fresh clean plan.');
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B] text-xs font-semibold"
                    >
                      Clear Logs Only
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetPlan('sample');
                        setConfirmReset(false);
                        setSavedToast('Sample preview plan restored.');
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-[#161E29] text-xs font-semibold"
                    >
                      Load Sample Demo
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-xs font-medium text-[#5B6472]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
