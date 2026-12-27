export type SimpleExerciseVisual =
  | 'supported_rest'
  | 'calm_rib_breath'
  | 'wall_glide'
  | 'soft_knee_stand'
  | 'easy_neck_float'
  | 'ankle_glide';

export interface SimplePlanExample {
  areaId: string;
  planTitle: string;
  relatedAreaIds: string[];
  eliObservation: string;
  exercises: {
    title: string;
    cue: string;
    visual: SimpleExerciseVisual;
  }[];
}

export const SIMPLE_PLAN_EXAMPLES: Record<string, SimplePlanExample> = {
  'lower-back': {
    areaId: 'lower-back',
    planTitle: 'Lower Back & Hip Balance Plan',
    relatedAreaIds: ['hips-pelvis', 'breath-ribcage'],
    eliObservation:
      'Lower-back tightness often comes from tight front hips tipping your pelvis forward—so we unload the hips first instead of forcing back stretches.',
    exercises: [
      {
        title: '1. Supported 90/90 Rest',
        cue: 'Lie on your back with calves resting on a chair for 5 slow exhales so your lower back settles naturally.',
        visual: 'supported_rest',
      },
      {
        title: '2. Quiet Side-Rib Breathing',
        cue: 'Rest hands lightly on your lower ribs and breathe softly outward without lifting your shoulders.',
        visual: 'calm_rib_breath',
      },
      {
        title: '3. Soft-Knee Barefoot Stand',
        cue: 'Stand barefoot with unlocked knees so your weight balances evenly over both feet.',
        visual: 'soft_knee_stand',
      },
    ],
  },
  'neck-jaw': {
    areaId: 'neck-jaw',
    planTitle: 'Neck, Jaw & Upper-Body Ease Plan',
    relatedAreaIds: ['upper-back', 'uneven-shoulders'],
    eliObservation:
      'Neck and jaw muscles work overtime whenever the chest and upper ribs drop—supporting the ribcage lets your head rest easily again.',
    exercises: [
      {
        title: '1. Jaw & Shoulder Exhale Reset',
        cue: 'Keep teeth slightly apart, exhale slowly for 6 seconds, and let your collarbones soften downward.',
        visual: 'easy_neck_float',
      },
      {
        title: '2. Calm Mid-Back Breath',
        cue: 'Support your elbows on armrests and breathe quietly into the space between your shoulder blades.',
        visual: 'calm_rib_breath',
      },
      {
        title: '3. Gentle Wall Forearm Glide',
        cue: 'Rest forearms lightly on a wall while keeping your gaze level and neck relaxed.',
        visual: 'wall_glide',
      },
    ],
  },
  'uneven-shoulders': {
    areaId: 'uneven-shoulders',
    planTitle: 'Balanced Shoulders & Stance Plan',
    relatedAreaIds: ['breath-ribcage', 'hips-pelvis'],
    eliObservation:
      'One shoulder usually sits higher because weight shifts subtly into one hip below—leveling your base lets the overworked shoulder drop effortlessly.',
    exercises: [
      {
        title: '1. Supported Arm & Rib Breath',
        cue: 'Rest forearms on a table or pillow to take weight off your neck, then take 5 slow breaths.',
        visual: 'calm_rib_breath',
      },
      {
        title: '2. Smooth Wall Reach',
        cue: 'With forearms on a wall, let your shoulder blades glide forward gently without shrugging.',
        visual: 'wall_glide',
      },
      {
        title: '3. Even Two-Foot Balance',
        cue: 'Stand barefoot with soft knees and equalize weight across left and right heels.',
        visual: 'soft_knee_stand',
      },
    ],
  },
  'upper-back': {
    areaId: 'upper-back',
    planTitle: 'Upper-Back & Easy Upright Posture Plan',
    relatedAreaIds: ['breath-ribcage', 'neck-jaw'],
    eliObservation:
      'Fatigue between the shoulder blades comes from fighting a tight front chest—opening rib mobility makes standing tall feel effortless.',
    exercises: [
      {
        title: '1. Supported Chest Softening',
        cue: 'Lie back with calves supported and arms resting wide, breathing slowly for 6 calm cycles.',
        visual: 'supported_rest',
      },
      {
        title: '2. Quiet Back-Rib Expansion',
        cue: 'Keep your front ribs calm while inhaling softly into your mid-back.',
        visual: 'calm_rib_breath',
      },
      {
        title: '3. Easy Wall Forearm Slide',
        cue: 'Slide forearms gently upward a few centimeters on a wall without arching your lower back.',
        visual: 'wall_glide',
      },
    ],
  },
  'breath-ribcage': {
    areaId: 'breath-ribcage',
    planTitle: 'Relaxed Breathing & Rib Alignment Plan',
    relatedAreaIds: ['upper-back', 'lower-back'],
    eliObservation:
      'Shallow upper-chest breathing keeps both the neck and lower back braced—restoring calm lower-rib movement settles the whole trunk.',
    exercises: [
      {
        title: '1. Long Exhale Rib Settling',
        cue: 'Rest on your back with calves supported and exhale unhurriedly for 6 seconds.',
        visual: 'supported_rest',
      },
      {
        title: '2. Hands-On Side-Rib Breath',
        cue: 'Hold the sides of your lower ribs lightly and let them widen into your palms as your neck stays quiet.',
        visual: 'calm_rib_breath',
      },
      {
        title: '3. Easy Upright Horizon Stand',
        cue: 'Stand barefoot with soft knees and calm nasal breathing for 60 seconds.',
        visual: 'easy_neck_float',
      },
    ],
  },
  'hips-pelvis': {
    areaId: 'hips-pelvis',
    planTitle: 'Pelvic Balance & Hip Freedom Plan',
    relatedAreaIds: ['lower-back', 'knees-thighs'],
    eliObservation:
      'Your pelvis connects upper and lower body—releasing deep hip tension frees both your lower spine and your stride.',
    exercises: [
      {
        title: '1. Supported Hip Unloading',
        cue: 'Rest calves on a chair at 90 degrees and let your hips sink heavy and relaxed as you exhale.',
        visual: 'supported_rest',
      },
      {
        title: '2. Barefoot Pelvic Balance',
        cue: 'Stand hip-width apart with soft knees, sharing weight equally between both feet without clenching.',
        visual: 'soft_knee_stand',
      },
      {
        title: '3. Calm Wall Ankle-to-Hip Glide',
        cue: 'Facing a wall lightly, bend knees gently forward while keeping heels flat.',
        visual: 'ankle_glide',
      },
    ],
  },
  'knees-thighs': {
    areaId: 'knees-thighs',
    planTitle: 'Knee Alignment & Joint-Stacking Plan',
    relatedAreaIds: ['hips-pelvis', 'ankles-gait'],
    eliObservation:
      'Standing with locked-back knees twists load between hips and ankles—softening knee alignment lets thigh muscles share work cleanly.',
    exercises: [
      {
        title: '1. Unlocked-Knee Standing Reset',
        cue: 'Stand barefoot and soften both knees slightly so weight settles cleanly over your ankles.',
        visual: 'soft_knee_stand',
      },
      {
        title: '2. Gentle Knee-Over-Toe Glide',
        cue: 'With light wall support, bend knees softly 15 degrees directly toward your second toes.',
        visual: 'ankle_glide',
      },
      {
        title: '3. Supported Back & Thigh Rest',
        cue: 'Rest heels on a chair seat on your back for 5 slow breaths to settle hip and thigh tension.',
        visual: 'supported_rest',
      },
    ],
  },
  'ankles-gait': {
    areaId: 'ankles-gait',
    planTitle: 'Ankle Mobility & Easy Walking Balance Plan',
    relatedAreaIds: ['knees-thighs', 'hips-pelvis'],
    eliObservation:
      'Stiff ankles or old injury habits alter every step—freeing ground-up mobility takes hidden twist off your knees, hips, and back.',
    exercises: [
      {
        title: '1. Calm Grounded-Heel Glide',
        cue: 'Facing a wall with heels flat, glide knees gently forward to a comfortable, unforced range.',
        visual: 'ankle_glide',
      },
      {
        title: '2. Barefoot Balanced Stand',
        cue: 'Stand barefoot with unlocked knees and feel even contact across both heels and forefeet.',
        visual: 'soft_knee_stand',
      },
      {
        title: '3. Relaxed Horizon Walk Prep',
        cue: 'Take 4 quiet breaths looking level ahead before walking 10 slow, even barefoot steps.',
        visual: 'easy_neck_float',
      },
    ],
  },
};

export function getSimplePlanExample(
  areaId: string | null | undefined
): SimplePlanExample {
  if (areaId && SIMPLE_PLAN_EXAMPLES[areaId]) {
    return SIMPLE_PLAN_EXAMPLES[areaId];
  }
  return SIMPLE_PLAN_EXAMPLES['lower-back'];
}
