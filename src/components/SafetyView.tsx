import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  ALLERGIC_REACTION_EMERGENCY,
  BONES_AND_MEAT_SAFETY,
  CHOKING_PREVENTION_RULES,
  FOODS_TO_AVOID_FIRST_YEAR,
  GAGGING_VS_CHOKING,
  INFANT_CHOKING_FIRST_AID,
} from '../data/safety';
import { GERMAN_SOURCES } from '../data/sources';
import { InlineInfoTrigger } from './InfoButton';
import { SourceCitationsList } from './SourceLabel';

interface SafetyViewProps {
  focusSection?: 'emergency' | null;
}

export const SafetyView: React.FC<SafetyViewProps> = ({ focusSection }) => {
  const [showEmergencyDetail, setShowEmergencyDetail] = useState(false);
  const [showFirstAidDetail, setShowFirstAidDetail] = useState(false);
  const [showAllergyDetail, setShowAllergyDetail] = useState(focusSection === 'emergency');
  const [showPreventionDetail, setShowPreventionDetail] = useState(false);
  const [showBonesDetail, setShowBonesDetail] = useState(false);
  const [showAvoidDetail, setShowAvoidDetail] = useState(false);

  useEffect(() => {
    if (focusSection === 'emergency') {
      setShowAllergyDetail(true);
    }
  }, [focusSection]);

  return (
    <div className="space-y-4">
      {/* Compact 112 Header */}
      <section className="bg-[#FEF2F2] rounded-2xl border border-[#FECACA] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-[#991B1B] shrink-0" />
            <div>
              <h1 className="text-lg font-bold text-[#7F1D1D]">Safety & 112 First Aid</h1>
              <div className="text-xs text-[#991B1B] font-medium">
                Emergency: Call 112
              </div>
            </div>
          </div>
          <InlineInfoTrigger
            open={showEmergencyDetail}
            onToggle={() => setShowEmergencyDetail((v) => !v)}
            ariaLabel="When to call 112"
          />
        </div>
        {showEmergencyDetail && (
          <p className="mt-2 pt-2 border-t border-[#FECACA] text-xs text-[#7F1D1D] leading-relaxed">
            Call <strong>112</strong> immediately if your baby cannot breathe, cough effectively, or cry (choking), or shows breathing trouble, tongue/throat swelling, collapse, or severe multi-system allergic symptoms.
          </p>
        )}
      </section>

      {/* Gagging vs Choking — Quick Visual Comparison */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
        <h2 className="text-base font-bold text-[#161E29]">Gagging vs. Choking</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-3.5 space-y-1.5">
            <div className="text-sm font-bold text-[#92400E]">Gagging (Normal)</div>
            <ul className="text-xs text-[#78350F] space-y-1 list-disc list-inside">
              <li>Noisy coughing / retching</li>
              <li>Tongue pushes forward</li>
              <li><strong>Action:</strong> Stay calm, hands out of mouth</li>
            </ul>
          </div>

          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 space-y-1.5">
            <div className="text-sm font-bold text-[#991B1B]">Choking (Emergency)</div>
            <ul className="text-xs text-[#7F1D1D] space-y-1 list-disc list-inside font-medium">
              <li>Silent / weak cough, cannot cry or breathe</li>
              <li>Pale or blue tint</li>
              <li><strong>Action:</strong> 5 back blows / 5 chest thrusts + 112</li>
            </ul>
          </div>
        </div>
      </section>

      {/* Infant Choking First Aid (< 1 year) — Quick Visual Steps + Info */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#161E29] flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#B91C1C]" />
            <span>Choking First Aid (&lt; 1 Year)</span>
          </h2>
          <InlineInfoTrigger
            open={showFirstAidDetail}
            onToggle={() => setShowFirstAidDetail((v) => !v)}
            ariaLabel="Show full first aid instructions and disclaimer"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {INFANT_CHOKING_FIRST_AID.steps.map((step) => (
            <div key={step.stepNumber} className="bg-[#F7F8FA] rounded-xl p-3 flex items-start gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#161E29] text-white text-xs font-bold font-mono flex items-center justify-center shrink-0">
                {step.stepNumber}
              </span>
              <div>
                <div className="font-semibold text-[#161E29]">{step.title}</div>
                {showFirstAidDetail && (
                  <p className="text-[#334155] mt-1 leading-relaxed">{step.detail}</p>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs text-[#991B1B] font-semibold">
          NO abdominal thrusts (Heimlich) under 1 year.
        </div>

        {showFirstAidDetail && (
          <div className="space-y-2 text-xs text-[#5B6472]">
            <p>{INFANT_CHOKING_FIRST_AID.disclaimer}</p>
            <SourceCitationsList sources={INFANT_CHOKING_FIRST_AID.sources} compact />
          </div>
        )}
      </section>

      {/* Allergic Reaction Emergency */}
      <section
        id="allergy-emergency"
        className={`rounded-2xl border p-4 space-y-2.5 ${
          focusSection === 'emergency'
            ? 'bg-[#FEF2F2] border-[#F87171]'
            : 'bg-white border-[#E2E8F0]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#161E29] flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#B91C1C]" />
            <span>Allergic Reactions (112)</span>
          </h2>
          <InlineInfoTrigger
            open={showAllergyDetail}
            onToggle={() => setShowAllergyDetail((v) => !v)}
            ariaLabel="Show allergic reaction details"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-[#FFFBEB] rounded-xl border border-[#FDE68A] p-2.5 text-[#78350F]">
            <strong>Mild/Moderate:</strong> Hives, mild lip swelling, vomiting → call pediatrician
          </div>
          <div className="bg-[#FEF2F2] rounded-xl border border-[#FECACA] p-2.5 text-[#991B1B] font-medium">
            <strong>Severe:</strong> Breathing trouble, tongue/throat swelling, collapse → call 112
          </div>
        </div>

        {showAllergyDetail && (
          <div className="space-y-2 pt-1 text-xs text-[#334155]">
            <p>{ALLERGIC_REACTION_EMERGENCY.disclaimer}</p>
            <p>{ALLERGIC_REACTION_EMERGENCY.actionWhenPossibleReaction}</p>
            <p className="font-medium text-[#991B1B]">
              {ALLERGIC_REACTION_EMERGENCY.actionWhenEmergency}
            </p>
            <SourceCitationsList sources={ALLERGIC_REACTION_EMERGENCY.sources} compact />
          </div>
        )}
      </section>

      {/* Choking Prevention */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#161E29] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#161E29]" />
            <span>Choking Prevention Rules</span>
          </h2>
          <InlineInfoTrigger
            open={showPreventionDetail}
            onToggle={() => setShowPreventionDetail((v) => !v)}
            ariaLabel="Show prevention explanations"
          />
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {CHOKING_PREVENTION_RULES.map((rule, idx) => (
            <li key={idx} className="bg-[#F7F8FA] rounded-xl p-2.5 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#161E29] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[#161E29]">{rule.title}</div>
                {showPreventionDetail && (
                  <p className="text-[#334155] mt-0.5 leading-relaxed">{rule.detail}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Bones & Meat Safety */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#161E29]">Bones, Meat & Bone Marrow</h2>
            <div className="text-xs text-[#5B6472]">
              No whole or boiled bones · Thoroughly cooked & boneless only
            </div>
          </div>
          <InlineInfoTrigger
            open={showBonesDetail}
            onToggle={() => setShowBonesDetail((v) => !v)}
            ariaLabel="Show bones and meat safety details"
          />
        </div>
        {showBonesDetail && (
          <div className="pt-2.5 mt-2 border-t border-[#E2E8F0] space-y-2 text-xs text-[#334155]">
            <ul className="list-disc list-inside space-y-1">
              {BONES_AND_MEAT_SAFETY.rules.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            <p className="bg-[#F7F8FA] rounded-xl p-2.5">{BONES_AND_MEAT_SAFETY.boneMarrowNote}</p>
            <SourceCitationsList sources={BONES_AND_MEAT_SAFETY.sources} compact />
          </div>
        )}
      </section>

      {/* Foods to Avoid Year 1 */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#161E29]">Avoid in Year 1</h2>
          <InlineInfoTrigger
            open={showAvoidDetail}
            onToggle={() => setShowAvoidDetail((v) => !v)}
            ariaLabel="Show why foods are avoided in year 1"
          />
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {FOODS_TO_AVOID_FIRST_YEAR.map((item, i) => (
            <span
              key={i}
              className="bg-[#F7F8FA] border border-[#E2E8F0] rounded-xl px-2.5 py-1.5 font-medium text-[#161E29]"
            >
              {item.food}
            </span>
          ))}
        </div>
        {showAvoidDetail && (
          <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0] text-xs text-[#334155]">
            {FOODS_TO_AVOID_FIRST_YEAR.map((item, i) => (
              <div key={i}>
                <strong>{item.food}:</strong> {item.reason}
              </div>
            ))}
            <SourceCitationsList
              sources={[GERMAN_SOURCES.gesundInsLebenPlan, GERMAN_SOURCES.bfrReisHonig]}
              compact
            />
          </div>
        )}
      </section>
    </div>
  );
};
