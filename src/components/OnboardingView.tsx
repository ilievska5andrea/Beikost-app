import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarPlus,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useTodayIso } from '../hooks/useTodayIso';
import { addDays, calculateBabyAge } from '../utils/dateUtils';
import {
  FEEDING_APPROACH_OPTIONS,
  FEEDING_GOAL_OPTIONS,
  FeedingApproachOption,
  FeedingGoalOption,
  MILK_SOURCE_OPTIONS,
  MilkSourceOption,
} from '../utils/profileLogic';

interface OnboardingViewProps {
  onComplete: (opts: {
    hasProfile: boolean;
    nickname?: string;
    dateOfBirth?: string;
    mainMilkSource?: MilkSourceOption;
    feedingApproach?: FeedingApproachOption;
    goal?: FeedingGoalOption;
    autoPopulateCalendar: boolean;
  }) => void;
}

type Step = 'choice' | 'profile' | 'calendar';

export const OnboardingView: React.FC<OnboardingViewProps> = ({ onComplete }) => {
  const todayIso = useTodayIso();
  const [step, setStep] = useState<Step>('choice');
  const [hasProfile, setHasProfile] = useState(false);
  const [nickname, setNickname] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState(() => addDays(todayIso, -185));
  const [mainMilkSource, setMainMilkSource] = useState<MilkSourceOption>('Breast milk');
  const [feedingApproach, setFeedingApproach] = useState<FeedingApproachOption>(
    'Combined (Purees + BLW)'
  );
  const [goal, setGoal] = useState<FeedingGoalOption>('Gradually introduce foods');
  const [formError, setFormError] = useState<string | null>(null);
  const previewAge = useMemo(
    () => (dateOfBirth ? calculateBabyAge(dateOfBirth, todayIso) : null),
    [dateOfBirth, todayIso]
  );

  const handleChooseProfile = () => {
    setHasProfile(true);
    setFormError(null);
    setStep('profile');
  };

  const handleContinueWithoutProfile = () => {
    setHasProfile(false);
    setFormError(null);
    setStep('calendar');
  };

  const handleProfileNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim()) {
      setFormError('Please enter a nickname for your baby.');
      return;
    }
    if (!dateOfBirth) {
      setFormError('Please select your baby’s birth date.');
      return;
    }
    setFormError(null);
    setStep('calendar');
  };

  const handleFinish = (autoPopulateCalendar: boolean) => {
    onComplete({
      hasProfile,
      nickname: hasProfile ? nickname.trim() : undefined,
      dateOfBirth: hasProfile ? dateOfBirth : undefined,
      mainMilkSource,
      feedingApproach,
      goal,
      autoPopulateCalendar,
    });
  };

  const displayName = hasProfile && nickname.trim() ? nickname.trim() : 'your baby';

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F7F8FA] text-[#161E29] px-5 py-6 sm:py-10">
      {/* Top Brand Header */}
      <div className="max-w-md w-full mx-auto flex items-center justify-between">
        <span className="text-lg font-bold tracking-tight text-[#161E29]">Beikostzeit</span>
        <span className="text-xs font-mono tabular-nums text-[#5B6472]">
          {step === 'choice' ? '1 / 2' : step === 'profile' ? '1 / 2' : '2 / 2'}
        </span>
      </div>

      {/* Main Content */}
      <main className="max-w-md w-full mx-auto my-auto py-8">
        {step === 'choice' && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#161E29]">
                Welcome
              </h1>
              <p className="text-sm text-[#5B6472] leading-relaxed">
                Plan daily complementary meals and track new foods effortlessly with one hand.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleChooseProfile}
                className="w-full min-h-[76px] p-4 rounded-2xl bg-[#161E29] text-white text-left flex items-center justify-between gap-4 hover:bg-[#243041] active:scale-[0.99] transition-all"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                    <UserPlus className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-semibold">Create baby profile</div>
                    <div className="text-xs text-white/75 mt-0.5">
                      Add a nickname and birth date
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-white/80 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleContinueWithoutProfile}
                className="w-full min-h-[76px] p-4 rounded-2xl bg-white border border-[#E2E8F0] text-[#161E29] text-left flex items-center justify-between gap-4 hover:bg-[#F8FAFC] active:scale-[0.99] transition-all"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#F1F5F9] flex items-center justify-center shrink-0">
                    <ArrowRight className="w-5 h-5 text-[#161E29]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-semibold">Continue without profile</div>
                    <div className="text-xs text-[#5B6472] mt-0.5">
                      Skip details and set up later anytime
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-[#64748B] shrink-0" />
              </button>
            </div>
          </div>
        )}

        {step === 'profile' && (
          <form onSubmit={handleProfileNext} className="space-y-5">
            <button
              type="button"
              onClick={() => setStep('choice')}
              className="min-h-[44px] -ml-2 px-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#475569] hover:text-[#161E29]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-[#161E29]">
                Baby profile
              </h1>
              <p className="text-sm text-[#5B6472]">
                Used to personalize your feeding screen and calculate age automatically.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 space-y-4">
              <div>
                <label
                  htmlFor="onboarding-nickname"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Baby’s nickname
                </label>
                <input
                  id="onboarding-nickname"
                  type="text"
                  value={nickname}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g., Puppie"
                  autoFocus
                  className="w-full min-h-[48px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-base text-[#161E29] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#161E29]"
                />
              </div>

              <div>
                <label
                  htmlFor="onboarding-dob"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Birth date
                </label>
                <input
                  id="onboarding-dob"
                  type="date"
                  value={dateOfBirth}
                  max={todayIso}
                  onChange={(e) => {
                    setDateOfBirth(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="w-full min-h-[48px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-base text-[#161E29] font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#161E29]"
                />
                {previewAge && (
                  <div className="mt-1.5 text-xs text-[#5B6472] font-mono tabular-nums">
                    Current age: {previewAge.labelEn}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Main milk source
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {MILK_SOURCE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMainMilkSource(opt.value)}
                      className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold border transition-colors ${
                        mainMilkSource === opt.value
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                  Feeding approach
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {FEEDING_APPROACH_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFeedingApproach(opt.value)}
                      className={`min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-semibold border leading-tight transition-colors ${
                        feedingApproach === opt.value
                          ? 'bg-[#161E29] text-white border-[#161E29]'
                          : 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="onboarding-goal"
                  className="block text-xs font-semibold text-[#334155] mb-1.5"
                >
                  Feeding goal
                </label>
                <select
                  id="onboarding-goal"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as FeedingGoalOption)}
                  className="w-full min-h-[48px] rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 text-base sm:text-sm text-[#161E29] focus:outline-none focus:ring-2 focus:ring-[#161E29]"
                >
                  {FEEDING_GOAL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {formError && (
                <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  {formError}
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full min-h-[52px] rounded-2xl bg-[#161E29] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#243041] active:scale-[0.99] transition-all"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {step === 'calendar' && (
          <div className="space-y-6">
            <button
              type="button"
              onClick={() => setStep(hasProfile ? 'profile' : 'choice')}
              className="min-h-[44px] -ml-2 px-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#475569] hover:text-[#161E29]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <div className="space-y-2">
              <h1 className="text-2xl font-bold tracking-tight text-[#161E29]">
                Set up calendar
              </h1>
              <p className="text-sm text-[#5B6472] leading-relaxed">
                Choose how you want to organize meals for {displayName}. You can edit or swap any day later.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => handleFinish(true)}
                className="w-full min-h-[84px] p-4 rounded-2xl bg-[#161E29] text-white text-left flex items-center justify-between gap-4 hover:bg-[#243041] active:scale-[0.99] transition-all"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                    <CalendarCheck className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-semibold">
                      Automatically populate calendar
                    </div>
                    <div className="text-xs text-white/75 mt-0.5 leading-snug">
                      {hasProfile
                        ? `Tailored German Beikost schedule (${feedingApproach} · ${goal})`
                        : 'Start with a ready German Beikost schedule you can customize anytime'}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-white/80 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => handleFinish(false)}
                className="w-full min-h-[84px] p-4 rounded-2xl bg-white border border-[#E2E8F0] text-[#161E29] text-left flex items-center justify-between gap-4 hover:bg-[#F8FAFC] active:scale-[0.99] transition-all"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#F1F5F9] flex items-center justify-center shrink-0">
                    <CalendarPlus className="w-5 h-5 text-[#161E29]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-semibold">
                      Populate by myself
                    </div>
                    <div className="text-xs text-[#5B6472] mt-0.5 leading-snug">
                      Begin with an empty calendar and choose each day’s foods yourself
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-[#64748B] shrink-0" />
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Official German Guidelines Statement */}
      <footer className="max-w-md w-full mx-auto pt-4 border-t border-[#E2E8F0]">
        <div className="flex items-start gap-2.5 text-xs text-[#5B6472] leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-[#161E29] shrink-0 mt-0.5" />
          <p>
            Every piece of nutrition and safety information in this app is based on the official German guidelines for complementary feeding (<em>Beikost</em>) from Netzwerk Gesund ins Leben, BZfE, and DGE.
          </p>
        </div>
      </footer>
    </div>
  );
};
