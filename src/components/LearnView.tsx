import React from 'react';
import {
  AlertTriangle,
  Compass,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useTodayIso } from '../hooks/useTodayIso';
import {
  AllergenGuide,
  AllergenTracking,
  BabyProfile,
  CalendarEntry,
  FoodItem,
  FoodTrackingRecord,
  FoodTrialEntry,
  LearnSubTab,
  PediatricianAdvice,
} from '../types';
import { calculateBabyAge, formatGermanDate } from '../utils/dateUtils';
import { summarizeFoodRecord } from '../utils/labels';
import {
  getFeedingApproachNote,
  getGoalShortCue,
  getMilkPrepNote,
} from '../utils/profileLogic';
import { AllergensView } from './AllergensView';
import { GermanPlanView } from './GermanPlanView';
import { PWAInstallButton } from './PWAInstallButton';
import { SafetyView } from './SafetyView';

interface LearnViewProps {
  subTab: LearnSubTab;
  onChangeSubTab: (sub: LearnSubTab) => void;
  profile: BabyProfile;
  calendarEntries: CalendarEntry[];
  allFoods: FoodItem[];
  foodTracking: Record<string, FoodTrackingRecord>;
  allergenTracking: Record<string, AllergenTracking>;
  pediatricianAdvice: PediatricianAdvice;
  onUpdateAllergenTracking: (allergenId: string, patch: Partial<AllergenTracking>) => void;
  onUpdatePediatricianAdvice: (advice: PediatricianAdvice) => void;
  onScheduleAllergen: (allergen: AllergenGuide, date: string) => void;
  onLogTrial?: (foodId: string, trial: Omit<FoodTrialEntry, 'id'>) => void;
  onOpenSafetyEmergency: () => void;
  onOpenProfileModal: () => void;
  safetyFocus: 'emergency' | null;
}

const SUB_TABS: { id: LearnSubTab; label: string; icon: typeof Compass }[] = [
  { id: 'plan', label: 'DE Plan', icon: Compass },
  { id: 'allergens', label: 'Allergens', icon: AlertTriangle },
  { id: 'safety', label: 'Safety', icon: ShieldCheck },
  { id: 'profile', label: 'Profile', icon: User },
];

export const LearnView: React.FC<LearnViewProps> = ({
  subTab,
  onChangeSubTab,
  profile,
  calendarEntries,
  allFoods,
  foodTracking,
  allergenTracking,
  pediatricianAdvice,
  onUpdateAllergenTracking,
  onUpdatePediatricianAdvice,
  onScheduleAllergen,
  onLogTrial,
  onOpenSafetyEmergency,
  onOpenProfileModal,
  safetyFocus,
}) => {
  const todayIso = useTodayIso();
  const age = calculateBabyAge(profile.dateOfBirth, todayIso);
  const introducedCount = allFoods.filter((f) => summarizeFoodRecord(foodTracking[f.id]).introduced).length;

  return (
    <div className="space-y-4">
      {/* Sub-navigation inside Learn */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-1.5 grid grid-cols-4 gap-1">
        {SUB_TABS.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeSubTab(item.id)}
              className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#161E29] text-white'
                  : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#161E29]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'plan' && <GermanPlanView profile={profile} />}

      {subTab === 'allergens' && (
        <AllergensView
          profile={profile}
          allergenTracking={allergenTracking}
          calendarEntries={calendarEntries}
          allFoods={allFoods}
          foodTracking={foodTracking}
          pediatricianAdvice={pediatricianAdvice}
          onUpdateAllergenTracking={onUpdateAllergenTracking}
          onUpdatePediatricianAdvice={onUpdatePediatricianAdvice}
          onScheduleAllergen={onScheduleAllergen}
          onLogTrial={onLogTrial}
          onOpenSafetyEmergency={onOpenSafetyEmergency}
        />
      )}

      {subTab === 'safety' && <SafetyView focusSection={safetyFocus} />}

      {subTab === 'profile' && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#64748B]">Baby Profile & Data</div>
              <h1 className="text-xl font-bold text-[#161E29] mt-0.5">{profile.name}</h1>
              <div className="text-xs text-[#64748B] font-mono tabular-nums mt-0.5">
                Born {formatGermanDate(profile.dateOfBirth)} · {age.labelEn}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="min-h-[44px] px-4 rounded-xl bg-[#161E29] text-white text-xs font-semibold hover:bg-[#243041] transition-colors whitespace-nowrap"
            >
              Edit & Backup
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E2E8F0] text-sm">
            <div>
              <div className="text-xs text-[#64748B]">Main Milk Source</div>
              <div className="font-semibold text-[#161E29] mt-0.5">{profile.mainMilkSource}</div>
              <div className="text-[11px] text-[#5B6472] mt-0.5">
                {getMilkPrepNote(profile, 'puree')}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">Foods Introduced</div>
              <div className="font-semibold text-[#161E29] font-mono tabular-nums mt-0.5">
                {introducedCount} foods tracked
              </div>
            </div>
            <div className="sm:col-span-2">
              <div className="text-xs text-[#64748B]">Feeding Approach</div>
              <div className="font-medium text-[#161E29] mt-0.5">{profile.feedingApproach}</div>
              <div className="text-[11px] text-[#5B6472] mt-0.5">
                {getFeedingApproachNote(profile)}
              </div>
            </div>
            <div className="sm:col-span-2">
              <div className="text-xs text-[#64748B]">Feeding Goal</div>
              <div className="font-medium text-[#161E29] mt-0.5">{profile.goal}</div>
              <div className="text-[11px] text-[#5B6472] mt-0.5">
                Active effect: {getGoalShortCue(profile)}
              </div>
            </div>
          </div>

          <div className="empty:hidden pt-2 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:flex-wrap gap-2">
            <PWAInstallButton />
          </div>
        </section>
      )}
    </div>
  );
};
