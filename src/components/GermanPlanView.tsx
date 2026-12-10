import React, { useState } from 'react';
import { BookOpen, Compass, ExternalLink } from 'lucide-react';
import { GERMAN_SOURCES } from '../data/sources';
import { useTodayIso } from '../hooks/useTodayIso';
import { BabyProfile } from '../types';
import { calculateBabyAge } from '../utils/dateUtils';
import {
  getAgeTransitionGuidance,
  getFeedingApproachNote,
  getMilkPrepNote,
  normalizeMilkSource,
} from '../utils/profileLogic';
import { FoodIcon } from './FoodIcon';
import { InlineInfoTrigger } from './InfoButton';

interface GermanPlanViewProps {
  profile?: BabyProfile;
}

export const GermanPlanView: React.FC<GermanPlanViewProps> = ({ profile }) => {
  const [showMealDetails, setShowMealDetails] = useState<Record<string, boolean>>({});
  const [showPrinciplesInfo, setShowPrinciplesInfo] = useState(false);

  const milkSource = normalizeMilkSource(profile?.mainMilkSource);
  const babyName = profile?.name?.trim() || 'your baby';
  const todayIso = useTodayIso();
  const ageStage = profile?.dateOfBirth
    ? getAgeTransitionGuidance(profile.dateOfBirth, todayIso, profile)
    : null;
  const ageInfo = profile?.dateOfBirth
    ? calculateBabyAge(profile.dateOfBirth, todayIso)
    : null;

  const toggleMeal = (id: string) =>
    setShowMealDetails((prev) => ({ ...prev, [id]: !prev[id] }));

  const mealStages = [
    {
      id: 'midday',
      order: '1st Meal · Midday (Lunch)',
      titleEn: 'Vegetable-Potato-Meat/Fish Meal',
      titleDe: 'Gemüse-Kartoffel-Fleisch-Brei',
      icons: ['carrot', 'potato', 'beef', 'salmon'],
      summary: 'Vegetables + potato + iron-rich meat or weekly fish + 1 tbsp rapeseed oil.',
      details:
        'Start with soft vegetables, add potato for energy, then add iron-rich meat (beef, chicken, turkey, lamb) 5–6×/week and fatty sea fish (salmon) 1–2×/week. Stir in 1 tbsp (approx. 8–10 g) rapeseed oil (Rapsöl) after cooking for essential fatty acids and vitamin absorption.',
    },
    {
      id: 'evening',
      order: '2nd Meal · Evening',
      titleEn: 'Milk-Cereal Porridge',
      titleDe: 'Milch-Getreide-Brei',
      icons: ['milk_porridge', 'oats', 'apple'],
      summary:
        milkSource === 'Infant formula'
          ? 'Whole cow’s milk (3.5%) or prepared formula + wholegrain cereal + fruit.'
          : 'Whole cow’s milk (3.5%) + wholegrain cereal flakes + small fruit/vitamin C puree.',
      details: `${getMilkPrepNote(
        profile,
        'porridge'
      )} Typically introduced around 1 month after the midday meal once ready: ~200 ml pasteurized 3.5% whole cow’s milk (no raw milk and no cow’s milk as a drink in the 1st year), ~20 g oats or wholegrain cereal, and vitamin-C-rich fruit puree.`,
    },
    {
      id: 'afternoon',
      order: '3rd Meal · Afternoon',
      titleEn: 'Cereal-Fruit Porridge (Dairy-Free)',
      titleDe: 'Getreide-Obst-Brei',
      icons: ['oats', 'pear', 'banana'],
      summary: 'Wholegrain cereal + water + fruit + 1 tsp rapeseed oil (no milk to protect iron absorption).',
      details:
        'Made with water (~90 ml), ~20 g wholegrain oats/millet/wheat, ~100 g soft fruit, and 1 tsp rapeseed oil. Kept dairy-free because milk calcium can reduce plant-iron absorption from wholegrain cereals.',
    },
  ];

  const drinksNote =
    milkSource === 'Infant formula'
      ? 'Offer small sips of tap/drinking water in an open cup once 3 meals are established; infant formula remains primary milk.'
      : milkSource === 'Mixed (breast milk & formula)'
      ? 'Offer small sips of tap/drinking water in an open cup once 3 meals are established; breast milk and infant formula remain primary milk.'
      : 'Offer small sips of tap/drinking water in an open cup once 3 meals are established; breast milk remains primary milk.';

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#EEF2F6] flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5 text-[#161E29]" />
            </div>
            <div>
              <div className="text-xs font-medium text-[#161E29]">
                Official German Plan
              </div>
              <h1 className="text-lg font-bold text-[#161E29]">
                Beikost Guide (Gesund ins Leben)
              </h1>
            </div>
          </div>
          <InlineInfoTrigger
            open={showPrinciplesInfo}
            onToggle={() => setShowPrinciplesInfo((v) => !v)}
            ariaLabel="Show key principles"
          />
        </div>

        <p className="text-xs sm:text-sm text-[#5B6472]">
          {getMilkPrepNote(profile, 'general')}
        </p>

        {showPrinciplesInfo && (
          <div className="pt-2.5 mt-1 border-t border-[#E2E8F0] space-y-1.5 text-xs text-[#334155]">
            <div>
              • <strong>No fixed gram quotas:</strong> Let {babyName}’s hunger and fullness cues guide portion size.
            </div>
            <div>
              • <strong>No rigid 3-day rule:</strong> Standard vegetables and meats do not require waiting 3–4 days each; combine familiar and new foods calmly.
            </div>
            <div>
              • <strong>Your Feeding Approach:</strong> {getFeedingApproachNote(profile)}
            </div>
          </div>
        )}
      </section>

      {/* 3 Complementary Meal Stages */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {mealStages.map((stage) => {
          const isOpen = !!showMealDetails[stage.id];
          return (
            <section
              key={stage.id}
              className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#161E29]">
                    {stage.order}
                  </span>
                  <InlineInfoTrigger
                    open={isOpen}
                    onToggle={() => toggleMeal(stage.id)}
                    ariaLabel={`Show details for ${stage.titleEn}`}
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  {stage.icons.map((foodId) => (
                    <FoodIcon key={foodId} foodId={foodId} size="sm" />
                  ))}
                </div>

                <div>
                  <h2 className="text-base font-bold text-[#161E29]">{stage.titleEn}</h2>
                  <div className="text-xs text-[#5B6472]">{stage.titleDe}</div>
                </div>

                <p className="text-xs text-[#334155] leading-relaxed">{stage.summary}</p>
              </div>

              {isOpen && (
                <div className="pt-2.5 border-t border-[#E2E8F0] text-xs text-[#334155] leading-relaxed">
                  {stage.details}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Readiness-Led Texture & Familientisch Roadmap */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#161E29]">
              Readiness-Led Feeding Stages &amp; Family Table (Familientisch)
            </h2>
            <p className="text-xs text-[#5B6472] mt-0.5">
              Start between the beginning of the 5th and 7th month based on readiness cues; textures adapt to development—babies do not have to wait until 7 months for mashed or soft foods.
            </p>
          </div>
          {ageInfo && (
            <span className="text-xs font-mono tabular-nums font-semibold text-[#161E29]">
              {babyName}: {ageInfo.shortLabel}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          {[
            {
              id: 'beikost_start_readiness',
              title: 'Start: 5th–7th Month (Readiness-Led)',
              body: 'Begin when readiness cues appear (head control, supported sitting, fading tongue-thrust reflex). Start with smooth purees or squishable soft pieces alongside iron-rich meat/fish and rapeseed oil.',
            },
            {
              id: 'responsive_textures',
              title: 'Responsive Texture & Chewing Progression',
              body: 'Whenever baby sits steadily and shows chewing readiness, try mashed or soft piece textures—no need to wait until 7 months. Expand toward 3 daily meals plus open-cup water.',
            },
            {
              id: 'family_table_transition',
              title: 'Gradual Familientisch Transition',
              body: 'Cook shared family meals without salt, set aside baby’s soft bite-sized portion before seasoning, and keep avoiding honey (<12m), raw animal foods, rice cakes, and hard choking hazards.',
            },
          ].map((phase) => {
            const isCurrent =
              ageStage?.stageId === phase.id ||
              (ageStage?.stageId === 'pre_readiness' && phase.id === 'beikost_start_readiness');
            return (
              <div
                key={phase.id}
                className={`rounded-xl p-3 border ${
                  isCurrent
                    ? 'bg-[#EEF2F6] border-[#161E29]/30 text-[#161E29]'
                    : 'bg-[#F7F8FA] border-[#E2E8F0] text-[#334155]'
                }`}
              >
                <div className="font-bold text-[#161E29] mb-1">
                  {phase.title}
                  {isCurrent ? ' · Current focus' : ''}
                </div>
                <p className="leading-relaxed">{phase.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Verified Sources */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5">
        <h2 className="text-sm font-bold text-[#161E29]">Verified German Medical &amp; Nutrition Sources</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#334155]">
          <div className="rounded-xl bg-[#F7F8FA] p-3">
            <strong className="text-[#161E29] block mb-0.5">Drinks &amp; Batch Recipes</strong>
            {drinksNote} Recipe gram amounts reflect nutrient ratios—follow baby’s appetite cues rather than expecting a full batch to be eaten.
          </div>
          <div className="rounded-xl bg-[#F7F8FA] p-3">
            <strong className="text-[#161E29] block mb-0.5">Avoid Under 1 Year &amp; Storage</strong>
            No honey (BfR botulism risk), no added salt/sugar, and no rice cakes. Freeze fresh puree at -18 °C max 2 months (kindergesundheit-info.de / BIÖG); stir fresh rapeseed oil in after reheating once (BZfE).
          </div>
        </div>

        <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5">
          {[
            GERMAN_SOURCES.gesundInsLebenPlan,
            GERMAN_SOURCES.bzfeBeikost,
            GERMAN_SOURCES.kindergesundheitInfoStorage,
            GERMAN_SOURCES.gesundInsLebenAllergie,
            GERMAN_SOURCES.bfrReisHonig,
            GERMAN_SOURCES.dgeSaeugling,
          ].map((src) => (
            <a
              key={src.title}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-2 text-xs text-[#161E29] hover:underline py-1"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {src.organization} — {src.title} · Checked {src.dateChecked}
                </span>
              </span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};
