import React from 'react';
import {
  AlertTriangle,
  Compass,
  ShieldCheck,
  User,
} from 'lucide-react';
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
  RecipeItem,
} from '../types';
import { calculateBabyAge } from '../utils/dateUtils';
import { useTodayIso } from '../hooks/useTodayIso';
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
  customRecipes?: RecipeItem[];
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
  customRecipes,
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
                  : 'text-[#5B6472] hover:bg-[#F7F8FA] hover:text-[#161E29]'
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
          customRecipes={customRecipes}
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
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[#161E29]">{profile.name}</h2>
              <p className="text-sm text-[#5B6472] mt-0.5 font-mono tabular-nums">
                {age.labelEn} · {profile.mainMilkSource}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="min-h-[44px] px-4 rounded-xl bg-[#161E29] text-white text-xs font-semibold hover:bg-[#243041] transition-colors shrink-0"
            >
              Open Full Profile &amp; History
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-[#F7F8FA] border border-[#E2E8F0] p-3.5">
              <div className="text-xs text-[#5B6472]">Feeding style</div>
              <div className="font-semibold text-[#161E29] mt-0.5">
                {profile.feedingApproach}
              </div>
            </div>
            <div className="rounded-xl bg-[#F7F8FA] border border-[#E2E8F0] p-3.5">
              <div className="text-xs text-[#5B6472]">Primary goal</div>
              <div className="font-semibold text-[#161E29] mt-0.5">{profile.goal}</div>
            </div>
          </div>

          <div className="pt-2 border-t border-[#E2E8F0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#161E29]">
                  Backup, History &amp; Reset
                </div>
                <div className="text-xs text-[#5B6472]">
                  Export JSON backup, print food log for pediatrician, or adjust birth date.
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenProfileModal}
                className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-[#161E29] text-xs font-semibold hover:bg-[#F7F8FA]"
              >
                Manage Profile &amp; Backup
              </button>
            </div>
            <PWAInstallButton />
          </div>
        </div>
      )}
    </div>
  );
};
