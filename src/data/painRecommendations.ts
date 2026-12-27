import { BODY_CONCERN_AREAS } from './eliContent';
import type { PainDuration, PainTrigger, PainType } from '../firebase';

export const PAIN_TYPE_OPTIONS: {
  id: PainType;
  label: string;
  sublabel: string;
}[] = [
  {
    id: 'stiffness',
    label: 'Stiffness & tightness',
    sublabel: 'Feels guarded, tight, or hard to relax',
  },
  {
    id: 'aching_load',
    label: 'Dull ache under load',
    sublabel: 'Builds up after sitting, standing, or travel',
  },
  {
    id: 'asymmetry_pull',
    label: 'Uneven / one-sided pull',
    sublabel: 'One shoulder, hip, or leg carries more weight',
  },
  {
    id: 'restricted_motion',
    label: 'Restricted range of motion',
    sublabel: 'Turning, reaching, or striding feels blocked',
  },
  {
    id: 'sharp_acute',
    label: 'Sharp, pinching, or radiating',
    sublabel: 'Sudden pain, numbness, or recent injury',
  },
];

export const PAIN_TRIGGER_OPTIONS: {
  id: PainTrigger;
  label: string;
}[] = [
  { id: 'desk_work', label: 'Desk & screen hours' },
  { id: 'standing_walking', label: 'Standing or walking' },
  { id: 'morning_stiffness', label: 'First thing in the morning' },
  { id: 'sport_training', label: 'Workouts or sport' },
  { id: 'old_injury', label: 'Since an old injury' },
];

export const PAIN_DURATION_OPTIONS: {
  id: PainDuration;
  label: string;
}[] = [
  { id: 'days', label: 'A few days' },
  { id: 'weeks', label: 'Several weeks' },
  { id: 'months_years', label: 'Months or years' },
];

export interface GeneratedPainRecommendation {
  areaTitle: string;
  headline: string;
  immediateResetTitle: string;
  immediateResetSteps: string[];
  whatToStopForcing: string;
  howEliWorksWithThis: string;
  isAcuteMedicalNotice: boolean;
  summaryForRecord: string;
}

const AREA_GUIDANCE_MAP: Record<
  string,
  {
    patternInsight: string;
    resetTitle: string;
    resetSteps: string[];
    stopForcing: string;
  }
> = {
  'neck-jaw': {
    patternInsight:
      'Neck and jaw tension rarely start in the neck alone—when the ribcage drops slightly or the head drifts forward of your center line, small cervical and jaw muscles brace all day to hold the head level.',
    resetTitle: '60-Second Suboccipital & Jaw Decompression Check',
    resetSteps: [
      'Rest your tongue lightly on the roof of your mouth with teeth slightly apart to switch off jaw clenching.',
      'Exhale slowly through pursed lips for 6 seconds, letting your breastbone and collarbones soften downward rather than pulling your chin back by force.',
      'Imagine your ears floating 1 cm higher over your mid-ribs while looking level at the horizon.',
    ],
    stopForcing:
      'Avoid aggressive military chin-tucks or yanking your neck into side stretches—forced stretching triggers protective neuromuscular guarding.',
  },
  'uneven-shoulders': {
    patternInsight:
      'An elevated or forward-rolled shoulder usually compensates for how your ribcage sits over your pelvis—forcing the upper trapezius to hold the shoulder blade from above.',
    resetTitle: 'Ribcage-to-Scapula Settling Check',
    resetSteps: [
      'Stand with weight distributed evenly between both heels and the base of your big toes.',
      'Support your elbows lightly on a desk or armrests so the shoulder girdle feels unloaded, then take 4 slow breaths into your side ribs.',
      'Notice whether one hip shifts sideways when you stand—leveling pelvic weight often lets the higher shoulder drop effortlessly.',
    ],
    stopForcing:
      'Stop pinching your shoulder blades hard together behind your back; squeezing rhomboids creates mid-back fatigue without restoring true shoulder symmetry.',
  },
  'upper-back': {
    patternInsight:
      'Tightness between the shoulder blades is usually exhausted postural endurance—mid-back muscles working overtime against a tight front chest and immobile thoracic ribs.',
    resetTitle: 'Supported Thoracic & Posterior Rib Expansion',
    resetSteps: [
      'Sit or stand tall without arching your lower back; rest both hands lightly on your lower front ribs.',
      'Inhale quietly through your nose while directing expansion into the back of your shirt between the shoulder blades.',
      'Perform 5 slow, unhurried shoulder rolls backward only as far as your ribs stay calm and dropped.',
    ],
    stopForcing:
      'Avoid snapping your upper spine backward over hard chair edges when the lower ribs are flaring forward.',
  },
  'breath-ribcage': {
    patternInsight:
      'When breathing migrates up into the neck and upper chest, the diaphragm stiffens and pulls inward on the lumbar spine and front shoulders.',
    resetTitle: '360-Degree Lower Rib Decompression Breath',
    resetSteps: [
      'Wrap your palms gently around the sides of your lower ribs.',
      'Exhale completely until you feel your lower ribs narrow naturally, pause 2 seconds, then inhale softly into your hands laterally.',
      'Keep your neck and upper chest completely quiet for 5 breath cycles.',
    ],
    stopForcing:
      'Do not take huge forced chest breaths—volume forces accessory neck muscles to tighten further.',
  },
  'lower-back': {
    patternInsight:
      'Chronic lower-back tightness is frequently the victim, not the culprit: tight deep hip flexors (iliopsoas) or locked knees tip the pelvis forward, compressing the lumbar segments.',
    resetTitle: 'Supine 90/90 Pelvic & Psoas Unloading Reset',
    resetSteps: [
      'Lie on your back with calves resting comfortably on a chair or couch seat (hips and knees at 90 degrees).',
      'Let the weight of your thigh bones sink straight down into the hip sockets while exhaling slowly for 6 seconds.',
      'When you stand back up, keep a micro-softness in both knees so your pelvis stacks cleanly over your ankles.',
    ],
    stopForcing:
      'Avoid aggressive forward toe-touches when your lower back feels guarded—stretching irritated lumbar fascia under load increases protective spasm.',
  },
  'hips-pelvis': {
    patternInsight:
      'Pelvic tilt or deep front-of-hip pull alters every joint above and below it—shifting load unevenly into one sacroiliac joint, the lower spine, or the opposite shoulder.',
    resetTitle: 'Standing Two-Foot Pelvic Stack Check',
    resetSteps: [
      'Stand barefoot hip-width apart and unlock both knees by just 2 degrees.',
      'Shift your body weight gently left to right until both feet feel identical pressure across heel and forefoot.',
      'Take 4 slow exhales allowing the front of the hip crease to soften without clenching your glutes.',
    ],
    stopForcing:
      'Avoid lunging hard into deep hip-flexor stretches while arching your lower back—that pushes the femoral head forward instead of releasing the iliopsoas.',
  },
  'knees-thighs': {
    patternInsight:
      'Knees sit caught between the hip and the ankle. Passive knee hyperextension (“locking your knees” to stand) shuts off balanced thigh support and twists knee tracking.',
    resetTitle: 'Unlocked Knee & Tripod Foot Alignment Check',
    resetSteps: [
      'Stand barefoot and notice if your kneecaps press backward to rest passively on the joint capsule.',
      'Soften the backs of your knees slightly so weight settles over the center of your ankle joints.',
      'Align the center of each kneecap gently toward your second toe during a small 15-degree mini-bend.',
    ],
    stopForcing:
      'Stop standing with locked-back knees or favoring one resting leg during conversations and phone calls.',
  },
  'ankles-gait': {
    patternInsight:
      'Stiff ankles or lingering Achilles guarding change how force travels upward with every single step—forcing knees, hips, and lower back to twist around the restriction.',
    resetTitle: 'Gentle Ankle Rocker & Midfoot Balance Check',
    resetSteps: [
      'Stand facing a wall with hands supported lightly and both heels flat on the floor.',
      'Glide your knees softly forward over your second toes only to a calm, pain-free end range, holding 3 breaths.',
      'Walk 10 slow barefoot steps noticing whether push-off feels equal between your left and right big toe.',
    ],
    stopForcing:
      'Do not bounce aggressively on cold calves or Achilles tendons—tendons and deep calf fascia respond to patient, sustained load stacking.',
  },
};

export function buildPersonalizedRecommendation(params: {
  primaryAreaId: string;
  selectedAreaIds: string[];
  painType: PainType;
  painTrigger: PainTrigger;
  painDuration: PainDuration;
}): GeneratedPainRecommendation {
  const primaryArea =
    BODY_CONCERN_AREAS.find((a) => a.id === params.primaryAreaId) ||
    BODY_CONCERN_AREAS[4];
  const base =
    AREA_GUIDANCE_MAP[primaryArea.id] || AREA_GUIDANCE_MAP['lower-back'];

  const otherLabels = params.selectedAreaIds
    .filter((id) => id !== primaryArea.id)
    .map((id) => BODY_CONCERN_AREAS.find((a) => a.id === id)?.shortLabel)
    .filter(Boolean);

  const isAcute = params.painType === 'sharp_acute';

  const triggerNote =
    params.painTrigger === 'desk_work'
      ? 'Because this flares during desk and screen hours, static seated holding—not lack of strength—is tiring out your postural stabilizers.'
      : params.painTrigger === 'standing_walking'
      ? 'Because standing and walking trigger it, how your joints stack over your feet under gravity is the first place to look.'
      : params.painTrigger === 'morning_stiffness'
      ? 'Morning stiffness often reflects overnight tissue guarding and ribcage/pelvic resting position.'
      : params.painTrigger === 'sport_training'
      ? 'When discomfort shows up under athletic load, Eli’s core rule applies directly: stack the joints cleanly before you load them.'
      : params.painTrigger === 'old_injury'
      ? 'Long after an old injury heals structurally, your nervous system often keeps moving around it—creating compensation tension elsewhere.'
      : '';

  const durationNote =
    params.painDuration === 'months_years'
      ? 'Patterns present for months or years rarely resolve from generic stretches because the body treats that posture as its familiar baseline.'
      : params.painDuration === 'weeks'
      ? 'Addressing a multi-week pattern early prevents neighboring joints from building secondary compensations.'
      : 'Recent tension responds best to calm unloading rather than aggressive stretching.';

  const multiZoneChain =
    otherLabels.length > 0
      ? ` Connected areas noted (${otherLabels.join(', ')}) strongly suggest a whole-chain postural compensation rather than an isolated spot.`
      : '';

  const headline = isAcute
    ? `Safety first for sharp or radiating discomfort in ${primaryArea.shortLabel}`
    : `${primaryArea.label}: ${
        params.painType === 'asymmetry_pull'
          ? 'Asymmetric load & compensation pattern'
          : params.painType === 'restricted_motion'
          ? 'Protective joint & fascial guarding'
          : 'Postural load & neuromuscular tension pattern'
      }`;

  const immediateResetSteps = isAcute
    ? [
        'Pause exercises, deep stretches, or movements that reproduce sharp, pinching, or radiating pain.',
        'Find an unloaded resting position (such as lying supported with knees bent) and breathe quietly without forcing range of motion.',
        'Arrange an evaluation with a qualified physician or medical specialist first to rule out acute injury before beginning corrective exercise.',
      ]
    : base.resetSteps;

  const summaryForRecord = [
    `Primary Zone: ${primaryArea.label}${
      otherLabels.length ? ` (+ ${otherLabels.join(', ')})` : ''
    }`,
    `Pattern: ${params.painType} | Trigger: ${params.painTrigger} | Duration: ${params.painDuration}`,
    `Insight: ${base.patternInsight} ${triggerNote}`.trim(),
    `Recommended Self-Check: ${
      isAcute ? 'Physician evaluation advised first (acute/sharp pain).' : base.resetTitle
    }`,
  ]
    .join('\n')
    .slice(0, 1750);

  return {
    areaTitle: primaryArea.label,
    headline,
    immediateResetTitle: isAcute
      ? 'Immediate Non-Medical Safety Guidance'
      : base.resetTitle,
    immediateResetSteps,
    whatToStopForcing: base.stopForcing,
    howEliWorksWithThis: `${base.patternInsight}${multiZoneChain} ${triggerNote} ${durationNote} ${primaryArea.howEliHelps}`
      .replace(/\s+/g, ' ')
      .trim(),
    isAcuteMedicalNotice: isAcute,
    summaryForRecord,
  };
}
