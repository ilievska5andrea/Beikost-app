import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPlus,
  PhoneCall,
  Stethoscope,
} from 'lucide-react';
import { ALLERGEN_GUIDES } from '../data/allergens';
import { ALLERGIC_REACTION_EMERGENCY } from '../data/safety';
import { useTodayIso } from '../hooks/useTodayIso';
import {
  AllergenGuide,
  AllergenTracking,
  BabyProfile,
  CalendarEntry,
  FoodItem,
  FoodTrackingRecord,
  FoodTrialEntry,
  MealReactionOutcome,
  PediatricianAdvice,
  RecipeItem,
  SymptomTag,
  TextureOption,
} from '../types';
import {
  checkAllergenStackingWarning,
  getAllergenExposureHistory,
  getAllergenRotationStatus,
} from '../utils/allergenUtils';
import { formatGermanDate, isValidISODate } from '../utils/dateUtils';
import {
  getOutcomeLabel,
  getSymptomLabel,
  getTextureLabel,
  OUTCOME_OPTIONS,
  SYMPTOM_TAG_OPTIONS,
  TEXTURE_LABELS,
} from '../utils/labels';
import { FoodIcon } from './FoodIcon';
import { InlineInfoTrigger } from './InfoButton';
import { SourceCitationsList } from './SourceLabel';

interface AllergensViewProps {
  profile?: BabyProfile;
  allergenTracking: Record<string, AllergenTracking>;
  calendarEntries: CalendarEntry[];
  allFoods: FoodItem[];
  customRecipes?: RecipeItem[];
  foodTracking: Record<string, FoodTrackingRecord>;
  pediatricianAdvice: PediatricianAdvice;
  onUpdateAllergenTracking: (allergenId: string, patch: Partial<AllergenTracking>) => void;
  onUpdatePediatricianAdvice: (advice: PediatricianAdvice) => void;
  onScheduleAllergen: (allergen: AllergenGuide, date: string) => void;
  onLogTrial?: (foodId: string, trial: Omit<FoodTrialEntry, 'id'>) => void;
  onOpenSafetyEmergency: () => void;
}

export const AllergensView: React.FC<AllergensViewProps> = ({
  profile,
  allergenTracking,
  calendarEntries,
  allFoods,
  customRecipes = [],
  foodTracking,
  pediatricianAdvice,
  onUpdateAllergenTracking,
  onUpdatePediatricianAdvice,
  onScheduleAllergen,
  onLogTrial,
  onOpenSafetyEmergency,
}) => {
  const todayIso = useTodayIso();
  const babyName = profile?.name || 'your baby';

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showHeaderInfo, setShowHeaderInfo] = useState(false);
  const [showFamilyHistoryInfo, setShowFamilyHistoryInfo] = useState(false);
  const [showPediatricianLog, setShowPediatricianLog] = useState(false);
  const [showEmergencyPanel, setShowEmergencyPanel] = useState(false);
  const [detailInfoIds, setDetailInfoIds] = useState<Record<string, boolean>>({});
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [scheduleDate, setScheduleDate] = useState(todayIso);
  const [scheduleBanner, setScheduleBanner] = useState<string | null>(null);

  // Inline log exposure drawer state
  const [logId, setLogId] = useState<string | null>(null);
  const [logDate, setLogDate] = useState(todayIso);
  const [logFoodId, setLogFoodId] = useState<string>('');
  const [logTexture, setLogTexture] = useState<TextureOption>('puree');
  const [logOutcome, setLogOutcome] = useState<MealReactionOutcome>('accepted');
  const [logSymptoms, setLogSymptoms] = useState<SymptomTag[]>([]);
  const [logNotes, setLogNotes] = useState('');

  const toggleDetailInfo = (id: string) =>
    setDetailInfoIds((prev) => ({ ...prev, [id]: !prev[id] }));

  const openLogDrawer = (ag: AllergenGuide) => {
    if (logId === ag.id) {
      setLogId(null);
      return;
    }
    setLogId(ag.id);
    setLogDate(todayIso);
    setLogFoodId(ag.linkedFoodId);
    setLogTexture('puree');
    setLogOutcome('accepted');
    setLogSymptoms([]);
    setLogNotes('');
  };

  const toggleLogSymptom = (tag: SymptomTag) => {
    setLogSymptoms((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  return (
    <div className="space-y-4">
      {/* Header & 112 Button */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <div>
              <div className="text-[11px] font-medium text-[#161E29]">Optional</div>
              <h1 className="text-xl font-bold text-[#161E29]">Allergens</h1>
            </div>
            <InlineInfoTrigger
              open={showHeaderInfo}
              onToggle={() => setShowHeaderInfo((v) => !v)}
              ariaLabel="About allergen introductions"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowEmergencyPanel((v) => !v)}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#991B1B] transition-colors whitespace-nowrap shrink-0"
          >
            <PhoneCall className="w-4 h-4" />
            <span>112 Info</span>
          </button>
        </div>

        {showHeaderInfo && (
          <p className="text-xs text-[#5B6472] bg-[#F7F8FA] rounded-xl p-3">
            German allergy-prevention guidelines (Gesund ins Leben / S3-Leitlinie) support timely, age-appropriate introduction of common allergens during complementary feeding rather than routine avoidance—adapted to {babyName}’s personal medical advice.
          </p>
        )}

        {showEmergencyPanel && (
          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 space-y-2 text-xs text-[#7F1D1D]">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-[#991B1B]">
                {ALLERGIC_REACTION_EMERGENCY.title}
              </div>
              <button
                type="button"
                onClick={onOpenSafetyEmergency}
                className="underline font-semibold text-[#991B1B]"
              >
                Full Safety Page
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <div className="font-semibold text-[#991B1B] mb-1">Possible symptoms:</div>
                <ul className="list-disc list-inside space-y-0.5">
                  <li>Hives</li>
                  <li>Swelling of lips/face</li>
                  <li>Vomiting</li>
                  <li>Coughing or wheezing</li>
                </ul>
              </div>
              <div>
                <div className="font-semibold text-[#991B1B] mb-1">Call 112 immediately:</div>
                <ul className="list-disc list-inside space-y-0.5 font-medium">
                  <li>Breathing difficulties</li>
                  <li>Throat or tongue swelling</li>
                  <li>Collapse / extreme limpness</li>
                  <li>Severe multi-system symptoms</li>
                </ul>
              </div>
            </div>
            <p className="text-[11px]">{ALLERGIC_REACTION_EMERGENCY.disclaimer}</p>
          </div>
        )}
      </section>

      {/* Compact Family History Advisory + Expandable Info + Pediatrician Advice */}
      <section className="bg-[#FFFBEB] rounded-2xl border border-[#FDE68A] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#92400E]">
                Peanut: Ask Pediatrician First
              </h2>
              <div className="text-xs text-[#78350F]">
                Family history check · Peas & peanuts are distinct legumes
              </div>
            </div>
          </div>
          <InlineInfoTrigger
            open={showFamilyHistoryInfo}
            onToggle={() => setShowFamilyHistoryInfo((v) => !v)}
            ariaLabel="Show full family history explanation"
          />
        </div>

        {showFamilyHistoryInfo && (
          <div className="pt-2 border-t border-[#FDE68A] text-xs text-[#78350F] space-y-1.5">
            <p>
              When a relative (such as a first cousin) has peanut or other food allergies while {babyName} has no known food allergies and no severe eczema:
            </p>
            <ul className="list-disc list-inside space-y-1">
              <li>A relative’s allergy does NOT automatically classify {babyName} as allergic or high-risk.</li>
              <li><strong>Peas and peanuts are different foods</strong> despite both being legumes—do not avoid all legumes without medical advice.</li>
              <li>Get individualized advice from {babyName}’s pediatrician or allergist before first peanut exposure, and record their guidance below.</li>
            </ul>
          </div>
        )}

        <div className="bg-white rounded-xl border border-[#FDE68A] px-3 py-2">
          <button
            type="button"
            onClick={() => setShowPediatricianLog((v) => !v)}
            className="w-full min-h-[40px] flex items-center justify-between gap-2 text-xs font-semibold text-[#161E29]"
          >
            <span className="flex items-center gap-1.5">
              <Stethoscope className="w-4 h-4 text-[#161E29]" />
              <span>
                Pediatrician Advice Log (
                {pediatricianAdvice.clearedToIntroduce === 'pending'
                  ? 'Pending'
                  : pediatricianAdvice.clearedToIntroduce.replace(/_/g, ' ')}
                )
              </span>
            </span>
            {showPediatricianLog ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showPediatricianLog && (
            <div className="pt-2.5 mt-2 border-t border-[#E2E8F0] space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={pediatricianAdvice.clearedToIntroduce}
                  onChange={(e) =>
                    onUpdatePediatricianAdvice({
                      ...pediatricianAdvice,
                      clearedToIntroduce: e.target.value as PediatricianAdvice['clearedToIntroduce'],
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-2.5 text-xs font-medium"
                >
                  <option value="pending">Pending pediatrician discussion</option>
                  <option value="yes_at_home">Cleared to introduce at home</option>
                  <option value="yes_supervised">Introduce under supervision</option>
                  <option value="deferred">Deferred per medical advice</option>
                </select>
                <input
                  type="text"
                  value={pediatricianAdvice.clinicianName}
                  onChange={(e) =>
                    onUpdatePediatricianAdvice({
                      ...pediatricianAdvice,
                      clinicianName: e.target.value,
                    })
                  }
                  placeholder="Doctor name"
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-xs"
                />
                <input
                  type="date"
                  value={pediatricianAdvice.discussedDate}
                  onChange={(e) =>
                    onUpdatePediatricianAdvice({
                      ...pediatricianAdvice,
                      discussedDate: e.target.value,
                    })
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-2.5 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={pediatricianAdvice.peanutAdviceNotes}
                onChange={(e) =>
                  onUpdatePediatricianAdvice({
                    ...pediatricianAdvice,
                    peanutAdviceNotes: e.target.value,
                  })
                }
                placeholder="Pediatrician guidance..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 py-2 text-xs text-[#161E29]"
              />
            </div>
          )}
        </div>
      </section>

      {scheduleBanner && (
        <div className="rounded-xl bg-[#EEF2F6] border border-[#161E29]/20 px-4 py-3 text-sm text-[#161E29] flex items-center justify-between">
          <span>{scheduleBanner}</span>
          <button
            type="button"
            onClick={() => setScheduleBanner(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Common Allergens */}
      <div className="space-y-2.5">
        {ALLERGEN_GUIDES.map((ag) => {
          const track = allergenTracking[ag.id] || {
            allergenId: ag.id,
            introduced: false,
            toleratedRegularly: false,
            notes: '',
          };
          const isOpen = expandedId === ag.id;
          const isDetailInfoOpen = !!detailInfoIds[ag.id];
          const rotation = getAllergenRotationStatus(
            ag.id,
            ag.linkedFoodId,
            allergenTracking,
            calendarEntries,
            foodTracking,
            todayIso,
            allFoods,
            customRecipes
          );
          const exposureHistory = getAllergenExposureHistory(
            ag.id,
            ag.linkedFoodId,
            allFoods,
            foodTracking,
            calendarEntries,
            customRecipes
          );
          const matchingFoods = allFoods.filter(
            (f) => f.id === ag.linkedFoodId || f.allergenId === ag.id
          );
          const scheduleWarning =
            scheduleId === ag.id
              ? checkAllergenStackingWarning(
                  scheduleDate,
                  [ag.id],
                  calendarEntries,
                  allFoods,
                  allergenTracking,
                  customRecipes
                )
              : null;

          return (
            <section
              key={ag.id}
              className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : ag.id)}
                className="w-full min-h-[64px] px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FoodIcon foodId={ag.linkedFoodId} size="md" />
                  <div className="min-w-0">
                    <div className="text-base font-bold text-[#161E29] truncate">
                      {ag.nameEn}{' '}
                      <span className="font-normal text-[#5B6472]">/ {ag.nameDe}</span>
                    </div>
                    <div className="text-xs text-[#5B6472] flex flex-wrap items-center gap-x-2">
                      {exposureHistory.reactionCount > 0 ? (
                        <span className="text-[#B91C1C] font-semibold">
                          {exposureHistory.toleranceBadgeText}
                        </span>
                      ) : exposureHistory.repeatedlyTolerated ? (
                        <span className="text-[#16A34A] font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {exposureHistory.toleranceBadgeText}
                        </span>
                      ) : rotation.introduced || exposureHistory.toleratedCount > 0 ? (
                        <span className="text-[#161E29] font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {exposureHistory.toleratedCount > 0
                            ? exposureHistory.toleranceBadgeText
                            : 'Introduced'}
                          {rotation.firstIntroducedDate
                            ? ` (${formatGermanDate(rotation.firstIntroducedDate)})`
                            : ''}
                        </span>
                      ) : (
                        <span>Not exposed yet</span>
                      )}
                      {rotation.introduced && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              rotation.status === 'overdue'
                                ? 'text-[#B45309] font-semibold'
                                : rotation.status === 'in_rotation'
                                ? 'text-[#16A34A] font-medium'
                                : 'text-[#5B6472]'
                            }
                          >
                            {rotation.statusLabel}
                          </span>
                        </>
                      )}
                      {track.toleratedRegularly && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#161E29]">Regular</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-5 h-5 text-[#5B6472] shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-[#5B6472] shrink-0" />
                )}
              </button>

              {isOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-[#E2E8F0] space-y-3 text-xs text-[#334155]">
                  {/* Quick Visual Action Summary + Info Icon */}
                  <div className="bg-[#F7F8FA] rounded-xl p-3 flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div>
                        <strong className="text-[#161E29]">Safe prep: </strong>
                        {ag.safePreparation.split('.')[0]}.
                      </div>
                      <div>
                        <strong className="text-[#161E29]">Start amount: </strong>
                        {ag.startingQuantity.split('.')[0]}.
                      </div>
                    </div>
                    <InlineInfoTrigger
                      open={isDetailInfoOpen}
                      onToggle={() => toggleDetailInfo(ag.id)}
                      ariaLabel={`More info about ${ag.nameEn}`}
                    />
                  </div>

                  {isDetailInfoOpen && (
                    <div className="space-y-2.5 bg-[#F7F8FA]/70 rounded-xl p-3 border border-[#E2E8F0]">
                      {ag.specialFamilyNote && (
                        <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] p-2.5 text-[#78350F]">
                          {ag.specialFamilyNote}
                        </div>
                      )}
                      <div><strong>Why allergen:</strong> {ag.whyAllergen}</div>
                      <div><strong>Full preparation:</strong> {ag.safePreparation}</div>
                      <div><strong>Choking avoidance:</strong> {ag.chokingAvoidance}</div>
                      <div>
                        <strong>Watch for:</strong>
                        <ul className="list-disc list-inside mt-0.5 space-y-0.5">
                          {ag.symptomsToWatch.map((sym, i) => (
                            <li key={i}>{sym}</li>
                          ))}
                        </ul>
                      </div>
                      <div><strong>Recording:</strong> {ag.recordingGuidance}</div>
                      <div><strong>Keep in diet:</strong> {ag.ongoingMaintenance}</div>
                      <SourceCitationsList sources={ag.sources} compact />
                    </div>
                  )}

                  {/* Quick Tracking Toggles */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateAllergenTracking(ag.id, {
                          introduced: !track.introduced,
                          firstIntroducedDate: !track.introduced
                            ? track.firstIntroducedDate || todayIso
                            : track.firstIntroducedDate,
                        })
                      }
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                        track.introduced
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-white text-[#161E29] border-[#CBD5E1]'
                      }`}
                    >
                      {track.introduced ? '✓ Introduced' : 'Mark Introduced'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateAllergenTracking(ag.id, {
                          toleratedRegularly: !track.toleratedRegularly,
                        })
                      }
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                        track.toleratedRegularly
                          ? 'bg-[#EEF2F6] text-[#161E29] border-[#161E29]/30'
                          : 'bg-white text-[#5B6472] border-[#CBD5E1]'
                      }`}
                    >
                      {track.toleratedRegularly ? '✓ Regular' : 'Keep Regularly'}
                    </button>

                    {onLogTrial && (
                      <button
                        type="button"
                        onClick={() => openLogDrawer(ag)}
                        className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 ${
                          logId === ag.id
                            ? 'bg-[#161E29] text-white border-[#161E29]'
                            : 'border-[#CBD5E1] bg-[#F7F8FA] text-[#161E29]'
                        }`}
                      >
                        <ClipboardPlus className="w-4 h-4" />
                        <span>Log Exposure</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setScheduleId(scheduleId === ag.id ? null : ag.id)}
                      className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border border-[#CBD5E1] bg-[#F7F8FA] text-[#161E29] inline-flex items-center gap-1.5"
                    >
                      <CalendarPlus className="w-4 h-4 text-[#161E29]" />
                      <span>Schedule</span>
                    </button>
                  </div>

                  {/* Inline Log Exposure Form */}
                  {logId === ag.id && onLogTrial && (
                    <div className="bg-[#F7F8FA] rounded-xl p-3 border border-[#E2E8F0] space-y-2.5">
                      <div className="text-xs font-bold text-[#161E29]">
                        Log {ag.nameEn} Exposure & Symptoms
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="date"
                          value={logDate}
                          onChange={(e) => setLogDate(e.target.value)}
                          className="min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs font-mono tabular-nums"
                        />
                        <select
                          value={logFoodId}
                          onChange={(e) => setLogFoodId(e.target.value)}
                          className="min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs"
                        >
                          {matchingFoods.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.nameEn} ({f.nameDe})
                            </option>
                          ))}
                        </select>
                        <select
                          value={logTexture}
                          onChange={(e) => setLogTexture(e.target.value as TextureOption)}
                          className="min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs"
                        >
                          {(['puree', 'mashed', 'finger_food'] as TextureOption[]).map((t) => (
                            <option key={t} value={t}>
                              {TEXTURE_LABELS[t].label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                        {OUTCOME_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setLogOutcome(opt.value)}
                            className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                              logOutcome === opt.value ? opt.activeClass : opt.toneClass
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] font-medium text-[#5B6472]">
                          Symptom & reflex tags (optional):
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {SYMPTOM_TAG_OPTIONS.map((sym) => {
                            const active = logSymptoms.includes(sym.value);
                            return (
                              <button
                                key={sym.value}
                                type="button"
                                onClick={() => toggleLogSymptom(sym.value)}
                                className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border transition-colors ${
                                  active
                                    ? sym.category === 'allergic'
                                      ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                      : 'bg-[#161E29] text-white border-[#161E29]'
                                    : 'bg-white text-[#334155] border-[#CBD5E1]'
                                }`}
                              >
                                {sym.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={logNotes}
                          onChange={(e) => setLogNotes(e.target.value)}
                          placeholder="Amount & time since exposure (e.g., 1/4 tsp thin, calm after 2h)"
                          className="flex-1 min-w-[200px] min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const targetId = logFoodId || ag.linkedFoodId;
                            const safeDate = isValidISODate(logDate) ? logDate : todayIso;
                            const targetFood = matchingFoods.find((f) => f.id === targetId);
                            onLogTrial(targetId, {
                              date: safeDate,
                              texture: logTexture,
                              outcome: logOutcome,
                              symptoms: logSymptoms.length > 0 ? logSymptoms : undefined,
                              notes: logNotes.trim(),
                            });
                            if (
                              (!targetFood?.isCommonAllergen || targetFood.allergenId !== ag.id) &&
                              logOutcome !== 'possible_reaction' &&
                              logOutcome !== 'refused'
                            ) {
                              const firstDate =
                                track.firstIntroducedDate && track.firstIntroducedDate < safeDate
                                  ? track.firstIntroducedDate
                                  : safeDate;
                              const lastDate =
                                track.lastOfferedDate && track.lastOfferedDate > safeDate
                                  ? track.lastOfferedDate
                                  : safeDate;
                              onUpdateAllergenTracking(ag.id, {
                                introduced: true,
                                firstIntroducedDate: firstDate,
                                lastOfferedDate: lastDate,
                              });
                            }
                            setLogId(null);
                            setScheduleBanner(
                              `Logged ${ag.nameEn} exposure (${getOutcomeLabel(logOutcome)}) on ${formatGermanDate(safeDate)}.`
                            );
                          }}
                          className="min-h-[42px] px-4 rounded-xl bg-[#161E29] text-white text-xs font-semibold"
                        >
                          Save Exposure
                        </button>
                      </div>
                    </div>
                  )}

                  {scheduleId === ag.id && (
                    <div className="bg-[#F7F8FA] rounded-xl p-3 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="date"
                          value={scheduleDate}
                          onChange={(e) => setScheduleDate(e.target.value)}
                          className="min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const safeScheduleDate = isValidISODate(scheduleDate)
                              ? scheduleDate
                              : todayIso;
                            onScheduleAllergen(ag, safeScheduleDate);
                            setScheduleBanner(
                              `Scheduled ${ag.nameEn} on ${formatGermanDate(safeScheduleDate)}.`
                            );
                            setScheduleId(null);
                          }}
                          className="min-h-[44px] px-4 rounded-xl bg-[#161E29] text-white text-xs font-semibold"
                        >
                          Add
                        </button>
                      </div>
                      {scheduleWarning && (
                        <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-[11px] text-[#78350F]">
                          {scheduleWarning.message}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Allergen Exposure History Timeline */}
                  <div className="bg-[#F7F8FA] rounded-xl p-3 space-y-1.5 border border-[#E2E8F0]">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-[#161E29]">
                        Exposure History ({exposureHistory.events.length})
                      </span>
                      <span className="text-[11px] text-[#5B6472]">
                        {exposureHistory.toleranceBadgeText}
                      </span>
                    </div>
                    {exposureHistory.events.length === 0 ? (
                      <div className="text-[11px] text-[#5B6472]">
                        No exposures recorded yet. Log each taste to track repeated tolerance (3×+).
                      </div>
                    ) : (
                      <div className="space-y-1.5 pt-0.5">
                        {exposureHistory.events.slice(0, 6).map((ev) => (
                          <div
                            key={ev.id}
                            className="bg-white rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-[11px] space-y-0.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-semibold text-[#161E29]">
                                <span className="font-mono tabular-nums">
                                  {formatGermanDate(ev.date)}
                                </span>{' '}
                                · {ev.foodName} ({getTextureLabel(ev.texture).short})
                              </div>
                              <span
                                className={`font-semibold ${
                                  ev.outcome === 'possible_reaction'
                                    ? 'text-[#B91C1C]'
                                    : ev.outcome === 'loved' || ev.outcome === 'accepted'
                                    ? 'text-[#16A34A]'
                                    : 'text-[#5B6472]'
                                }`}
                              >
                                {getOutcomeLabel(ev.outcome)}
                              </span>
                            </div>
                            {ev.symptoms && ev.symptoms.length > 0 && (
                              <div className="text-[#991B1B] font-medium">
                                Symptoms: {ev.symptoms.map(getSymptomLabel).join(' · ')}
                              </div>
                            )}
                            {ev.notes && <div className="text-[#5B6472] italic">“{ev.notes}”</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    value={track.notes}
                    onChange={(e) =>
                      onUpdateAllergenTracking(ag.id, { notes: e.target.value })
                    }
                    placeholder="Quick note..."
                    aria-label={`${ag.nameEn} notes`}
                    className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-[#F7F8FA] px-3 text-xs"
                  />
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
