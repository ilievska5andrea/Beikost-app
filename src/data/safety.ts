import { GERMAN_SOURCES } from './sources';

export const CHOKING_PREVENTION_RULES = [
  {
    title: 'Awake, alert & upright',
    detail: 'Your baby must be wide awake, alert, and sitting upright (around 90°) with good head and neck control and proper highchair support.',
  },
  {
    title: 'Safe feeding positions only',
    detail: 'Never feed while lying down, reclining, crawling, walking, or sitting in a car seat or stroller in motion.',
  },
  {
    title: 'Constant active supervision',
    detail: 'Always stay right beside your baby within arm’s reach during meals. Never leave food unattended.',
  },
  {
    title: 'Avoid high-risk food shapes & textures',
    detail: 'Avoid small, hard, round, sticky, or tough foods (whole grapes/berries/peas, raw apple/carrot, whole nuts, thick nut butter, popcorn, hard crusts, sausages/coins).',
  },
  {
    title: 'Baby paces finger food; never push food in',
    detail: 'Do not put finger foods directly into your baby’s mouth for them—let them bring pieces to their mouth independently, or offer spoonfuls gently at their pace.',
  },
  {
    title: 'Never blindly sweep the mouth',
    detail: 'Never stick your finger blindly into the back of a baby’s mouth to fish out food, as this can push food deeper into the airway.',
  },
  {
    title: 'Squish test before every meal',
    detail: 'Soft finger foods must squash effortlessly between your thumb and forefinger. Softness matters more than any cooking timer.',
  },
];

export const GAGGING_VS_CHOKING = {
  gagging: {
    label: 'Gagging (Würgereflex)',
    subtitle: 'Normal protective reflex while learning to eat',
    signs: [
      'Usually noisy: coughing, sputtering, or retching sounds',
      'Tongue pushes forward toward the front of the mouth',
      'Baby’s face may flush red briefly from effort',
      'Air is still moving freely; baby can cry or breathe',
    ],
    parentAction: [
      'Stay calm and keep your hands out of the mouth (do NOT pat the back while upright or stick fingers in).',
      'Wait a moment and let your baby’s gag reflex push the food forward naturally.',
      'Offer calm eye contact and reassurance; offer a tiny sip of water/milk afterward if helpful.',
      'Gagging alone is NOT an allergy symptom.',
    ],
  },
  choking: {
    label: 'Choking (Verschlucken / Atemwegsverlegung)',
    subtitle: 'Medical emergency — airway is blocked',
    signs: [
      'Inability to breathe or cough effectively',
      'Weak, silent, or completely soundless cough',
      'Inability to cry, vocalize, or make sounds',
      'Wide-eyed panic, clutching, or pale/blue-tinted lips or skin (cyanosis)',
    ],
    parentAction: [
      'Act immediately using Infant Choking First Aid (< 1 year) below.',
      'Call 112 (or have someone nearby call 112 on speakerphone immediately).',
      'Never perform abdominal thrusts (Heimlich maneuver) on an infant under 1 year.',
    ],
  },
};

export const INFANT_CHOKING_FIRST_AID = {
  ageScope: 'For infants under 1 year (unter 1 Jahr)',
  steps: [
    {
      stepNumber: 1,
      title: 'Assess & Call 112',
      detail: 'If your baby cannot cry, breathe, or cough effectively (silent or weak cough), shout for help and call 112 immediately (put phone on speaker).',
    },
    {
      stepNumber: 2,
      title: 'Up to 5 Back Blows (Rückenschläge)',
      detail: 'Lay the baby face-down along your forearm, supporting the jaw/head firmly (without compressing the throat), with the head lower than the chest. Deliver up to 5 firm blows between the shoulder blades using the heel of your hand. Check after each blow if the object clears.',
    },
    {
      stepNumber: 3,
      title: 'Up to 5 Chest Thrusts (Brustkorbkompressionen)',
      detail: 'If 5 back blows do not clear the airway, turn the baby face-up along your other forearm, supporting the head lower than the chest. Place 2 fingers on the lower half of the breastbone (just below the nipple line) and give up to 5 sharp downward chest thrusts (similar to chest compressions, slightly slower).',
    },
    {
      stepNumber: 4,
      title: 'Alternate & Monitor',
      detail: 'Continue alternating 5 back blows and 5 chest thrusts until the object is expelled and the baby breathes/coughs strongly, or until emergency help arrives.',
    },
    {
      stepNumber: 5,
      title: 'If Unconscious: Begin Infant CPR',
      detail: 'If the baby becomes unresponsive/limp, place on a firm flat surface, ensure 112 is on the line, and immediately begin infant CPR following the 112 dispatcher’s instructions.',
    },
  ],
  criticalWarning: 'NEVER use abdominal thrusts (Heimlich maneuver) on babies under 1 year—this can cause serious internal organ injury.',
  disclaimer: 'Educational reference only: This guide summarizes ERC/DRK infant first-aid principles and does not replace a certified hands-on pediatric first-aid course (Erste-Hilfe-Kurs am Kind).',
  sources: [GERMAN_SOURCES.ercChoking],
};

export const BONES_AND_MEAT_SAFETY = {
  title: 'Bones, Meat & Bone Marrow Safety',
  rules: [
    'NEVER give whole chicken, beef, lamb, pork, or fish bones to chew or gnaw on.',
    'Boiled or slow-cooked bones are NOT guaranteed to be safe—cooked bones can splinter into sharp fragments or shed small cartilage/bone chips.',
    'Always inspect meat with clean fingers to remove every bone, pin bone, gristle piece, and tough connective tissue before serving.',
    'Meat must always be thoroughly cooked through (no pink/raw center for poultry, beef, lamb, or fish) and sufficiently tender.',
    'Safe meat textures: smooth purees with rapeseed oil, moist slow-cooked shredded strands, or soft boneless strips/minced patties.',
  ],
  boneMarrowNote:
    'Optional Bone Marrow Note: If bone marrow is ever used, it must be completely extracted from the bone, cooked thoroughly, and carefully inspected with fingers for any bone fragments before mixing into food. It is optional and must NOT replace iron-rich meat in complementary feeding.',
  sources: [GERMAN_SOURCES.gesundInsLebenPlan, GERMAN_SOURCES.bzfeBeikost],
};

export const ALLERGIC_REACTION_EMERGENCY = {
  title: 'Allergic Reaction Symptoms & 112 Emergency Guidance',
  disclaimer: 'This app provides educational guidance only and cannot diagnose an allergic reaction. Always consult a physician if you suspect a reaction.',
  mildToModerateSymptoms: [
    'Hives (Urtikaria — raised itchy welts) or spreading redness',
    'Mild swelling around mouth or eyes',
    'Mild stomach upset or single episode of vomiting',
  ],
  emergencySymptoms112: [
    'Difficulty breathing, noisy breathing (stridor), wheezing, or persistent repetitive coughing',
    'Swelling of the tongue, throat, or significant swelling of lips/face',
    'Sudden pale or bluish skin, extreme limpness, drowsiness, or collapse',
    'Severe multi-system symptoms (e.g., hives plus repeated vomiting or breathing trouble)',
  ],
  actionWhenEmergency: 'Call 112 immediately if any breathing difficulty, throat/tongue swelling, collapse, or multi-system reaction occurs. Keep baby calm and positioned safely while waiting for emergency medical services.',
  actionWhenPossibleReaction: 'If you suspect a non-emergency reaction (e.g., mild hives or repeated vomiting after a food), pause offering that food and contact your pediatrician (Kinderarzt) or pediatric clinic for medical evaluation.',
  sources: [GERMAN_SOURCES.gesundInsLebenAllergie],
};

export const FOODS_TO_AVOID_FIRST_YEAR = [
  { food: 'Honey (Honig)', reason: 'Risk of infant botulism (Clostridium botulinum spores)—even in baked/cooked foods or on pacifiers (BfR).' },
  { food: 'Added salt & sugar', reason: 'Infant kidneys are immature; avoid bouillon cubes, soy sauce, salted snacks, sugar, syrups, and sweetened drinks (Gesund ins Leben / BZfE).' },
  { food: 'Cow’s milk as a main drink', reason: 'Too high in protein/minerals as a beverage before 12 months; small amounts (max ~200 ml/day) are only for cooked evening Milch-Getreide-Brei.' },
  { food: 'Raw or undercooked animal foods', reason: 'No raw/soft-boiled eggs, raw meat (Mett/Tartar), raw fish/smoked salmon, or raw unpasteurized milk (Vorzugsmilch) due to infection risk (BZfE/BfR).' },
  { food: 'Whole nuts, whole grapes/berries, raw hard veggies', reason: 'Severe airway choking hazards.' },
  { food: 'Rice cakes (Reiswaffeln) & daily rice drinks', reason: 'BfR advises limiting rice products and avoiding rice drinks in infancy due to inorganic arsenic content.' },
];
