export interface BodyConcernArea {
  id: string;
  label: string;
  shortLabel: string;
  symptomHint: string;
  howEliHelps: string;
  // Open Anatomy 3D mesh keys belonging to this concern area
  meshKeys: string[];
  // Additional fallback keys that route clicks here
  aliasKeys?: string[];
  // Camera focus in 3D model space (meters, standing figure y = 0..1.76)
  focusY: number;
  focusAzimuth: number; // radians
  focusDistance: number;
}

export const BODY_CONCERN_AREAS: BodyConcernArea[] = [
  {
    id: 'neck-jaw',
    label: 'Neck & Jaw Tension',
    shortLabel: 'Neck & Jaw',
    symptomHint: 'Forward head carry, stiff neck rotation, jaw clenching, tension at the base of the skull.',
    howEliHelps:
      'Gentle cervical inhibition, external TMJ jaw release, and deep neck alignment drills without rigid chin-tucking.',
    meshKeys: [
      'spine_cervical',
      'mandible',
      'neck_muscles_l',
      'neck_muscles_r',
      'cranial_nerves',
    ],
    aliasKeys: ['skull', 'teeth'],
    focusY: 1.5,
    focusAzimuth: 0.48,
    focusDistance: 1.35,
  },
  {
    id: 'uneven-shoulders',
    label: 'Uneven Shoulders & Upper Traps',
    shortLabel: 'Shoulders',
    symptomHint: 'One shoulder sitting higher or rolled forward, tight collarbones, overworked upper trapezius.',
    howEliHelps:
      'Shoulder girdle balancing, rotator cuff release with movement, and ribcage-scapula coordination.',
    meshKeys: [
      'clavicle_l',
      'clavicle_r',
      'scapula_l',
      'scapula_r',
      'trapezius_l',
      'trapezius_r',
      'deltoid_l',
      'deltoid_r',
      'rotator_cuff_l',
      'rotator_cuff_r',
      'shoulder_muscles_l',
      'shoulder_muscles_r',
    ],
    aliasKeys: [
      'humerus_l',
      'humerus_r',
      'upper_arm_muscles_l',
      'upper_arm_muscles_r',
      'forearm_l',
      'forearm_r',
      'forearm_muscles_l',
      'forearm_muscles_r',
    ],
    focusY: 1.36,
    focusAzimuth: 0.35,
    focusDistance: 1.55,
  },
  {
    id: 'upper-back',
    label: 'Upper Back & Rounded Posture',
    shortLabel: 'Upper Back',
    symptomHint: 'Desk rounding, stiffness between the shoulder blades, fatigue holding yourself upright.',
    howEliHelps:
      'Thoracic myofascial release, trigger point work along the mid-back, and effortless postural stacking.',
    meshKeys: [
      'spine_thoracic',
      'back_muscles_l',
      'back_muscles_r',
    ],
    focusY: 1.24,
    focusAzimuth: 2.72,
    focusDistance: 1.55,
  },
  {
    id: 'breath-ribcage',
    label: 'Chest, Ribcage & Shallow Breathing',
    shortLabel: 'Ribs & Breath',
    symptomHint: 'Tight chest pulling shoulders inward, shallow upper-chest breathing, ribcage asymmetry.',
    howEliHelps:
      'Diaphragm and breath work, pectoral release, and gentle rhythmic technique along the lower ribs.',
    meshKeys: [
      'diaphragm',
      'chest_muscles_l',
      'chest_muscles_r',
      'intercostals_l',
      'intercostals_r',
    ],
    aliasKeys: ['ribs_l', 'ribs_r', 'sternum', 'spleen'],
    focusY: 1.22,
    focusAzimuth: -0.35,
    focusDistance: 1.5,
  },
  {
    id: 'lower-back',
    label: 'Lower Back Tension',
    shortLabel: 'Lower Back',
    symptomHint: 'Guarding or tightness across the lumbar spine after standing, sitting, travel, or training.',
    howEliHelps:
      'Decompressing lumbar shear by balancing pelvis position, breath mechanics, and deep trunk support.',
    meshKeys: [
      'spine_lumbar',
      'abdominal_muscles',
      'spinal_cord',
    ],
    focusY: 1.03,
    focusAzimuth: 2.45,
    focusDistance: 1.48,
  },
  {
    id: 'hips-pelvis',
    label: 'Hips, Pelvis & Deep Hip Flexors',
    shortLabel: 'Hips & Pelvis',
    symptomHint: 'Pelvic tilt, uneven hip height, restricted hip rotation, deep front-of-hip tightness.',
    howEliHelps:
      'Respectful low-ilium iliopsoas release, post-isometric range-of-motion balancing, and gluteal symmetry.',
    meshKeys: [
      'pelvis',
      'iliopsoas_l',
      'iliopsoas_r',
      'gluteal_l',
      'gluteal_r',
      'adductors_l',
      'adductors_r',
    ],
    focusY: 0.89,
    focusAzimuth: 0.55,
    focusDistance: 1.52,
  },
  {
    id: 'knees-thighs',
    label: 'Knees & Thigh Alignment',
    shortLabel: 'Knees',
    symptomHint: 'Locked or hyperextended knees, uneven knee tracking, quad or hamstring tightness.',
    howEliHelps:
      'Stacking hip-to-knee-to-foot alignment so the thighs and knees share load cleanly without passive locking.',
    meshKeys: [
      'patella_l',
      'patella_r',
      'femur_l',
      'femur_r',
      'quadriceps_l',
      'quadriceps_r',
      'hamstrings_l',
      'hamstrings_r',
    ],
    focusY: 0.52,
    focusAzimuth: 0.42,
    focusDistance: 1.55,
  },
  {
    id: 'ankles-gait',
    label: 'Ankles, Achilles & Gait Balance',
    shortLabel: 'Ankles & Gait',
    symptomHint: 'Stiff ankles, tight calves, uneven weight on your feet, or lingering gait compensation after old injuries.',
    howEliHelps:
      'Ground-up ankle mobility and gait re-stacking—informed by Eli’s own recovery from bilateral Achilles tendon ruptures.',
    meshKeys: [
      'lower_leg_l',
      'lower_leg_r',
      'foot_l',
      'foot_r',
      'calf_l',
      'calf_r',
      'shin_muscles_l',
      'shin_muscles_r',
      'foot_muscles_l',
      'foot_muscles_r',
    ],
    focusY: 0.22,
    focusAzimuth: 0.65,
    focusDistance: 1.48,
  },
];

// Fast reverse lookup from any glTF mesh name -> BodyConcernArea.id
export const MESH_KEY_TO_AREA_ID: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const area of BODY_CONCERN_AREAS) {
    for (const k of area.meshKeys) {
      map[k] = area.id;
    }
    if (area.aliasKeys) {
      for (const ak of area.aliasKeys) {
        if (!map[ak]) map[ak] = area.id;
      }
    }
  }
  return map;
})();

// Targeted Postural Skeleton bones to display cleanly (filtering out skull teeth, rib clutter, and dangling hands)
export const TARGETED_SKELETON_KEYS = new Set([
  'spine_cervical',
  'spine_thoracic',
  'spine_lumbar',
  'pelvis',
  'clavicle_l',
  'clavicle_r',
  'scapula_l',
  'scapula_r',
  'femur_l',
  'femur_r',
  'patella_l',
  'patella_r',
  'lower_leg_l',
  'lower_leg_r',
  'foot_l',
  'foot_r',
  'mandible',
]);

export interface ClientProblemCard {
  id: string;
  title: string;
  seoKeyword: string;
  description: string;
  linkedAreaIds: string[];
}

export const CLIENT_PROBLEM_CARDS: ClientProblemCard[] = [
  {
    id: 'poor-posture',
    title: 'Poor Posture & Forward Head Carry',
    seoKeyword: 'Poor posture · Online posture assessment',
    description:
      'You catch yourself slouching on calls or in photos, yet forcing yourself to “sit up straight” only creates more fatigue within minutes.',
    linkedAreaIds: ['neck-jaw', 'upper-back'],
  },
  {
    id: 'uneven-shoulders',
    title: 'Uneven Shoulders & Hip Asymmetry',
    seoKeyword: 'Uneven shoulders · Pelvic balance',
    description:
      'One shoulder consistently rides higher, collars or straps sit crooked, or you naturally shift most of your standing weight onto one leg.',
    linkedAreaIds: ['uneven-shoulders', 'hips-pelvis'],
  },
  {
    id: 'neck-shoulder-tension',
    title: 'Neck, Jaw & Shoulder Tension',
    seoKeyword: 'Neck and shoulder tension',
    description:
      'Persistent tightness from the jaw and base of the skull down into the shoulder blades that temporarily fades after a standard massage, then returns.',
    linkedAreaIds: ['neck-jaw', 'uneven-shoulders'],
  },
  {
    id: 'lower-back-tension',
    title: 'Lower Back & Deep Hip Tightness',
    seoKeyword: 'Lower back tension',
    description:
      'Stiffness across the lower back after sitting, flying, or standing—often driven quietly by deep hip flexors tipping the pelvis forward.',
    linkedAreaIds: ['lower-back', 'hips-pelvis'],
  },
  {
    id: 'restricted-movement',
    title: 'Restricted Movement & Stiffness',
    seoKeyword: 'Restricted movement · Range of motion',
    description:
      'Your swing, overhead reach, squat, or stride feels guarded and asymmetric even though you train consistently and stretch regularly.',
    linkedAreaIds: ['breath-ribcage', 'hips-pelvis'],
  },
  {
    id: 'gait-compensation',
    title: 'Gait Habits & Old Compensation Patterns',
    seoKeyword: 'Gait balance · Joint stacking',
    description:
      'Long after an ankle, knee, or athletic injury healed, the rest of your body still moves around it—creating chain-reaction tension higher up.',
    linkedAreaIds: ['knees-thighs', 'ankles-gait'],
  },
];

export interface CommercialService {
  id: string;
  title: string;
  subtitle: string;
  benefit: string;
  format: string;
  nextStep: string;
  funnelFormat: 'online' | 'in-person' | 'partnership';
}

export const COMMERCIAL_SERVICES: CommercialService[] = [
  {
    id: 'postural-fingerprint',
    title: 'Postural Fingerprint',
    subtitle: 'Individual 4-Angle Posture Analysis',
    benefit:
      'Reveals the root alignment habits behind uneven shoulders, forward head carry, pelvic tilt, and recurring muscular tension—rather than chasing isolated symptoms.',
    format:
      'Four simple full-body standing photographs analyzed personally by Eli against a true vertical balance line, with a clear plain-language breakdown of how your body holds itself.',
    nextStep:
      'Select your bothering areas above and send a free initial note; Eli replies with private photo instructions.',
    funnelFormat: 'online',
  },
  {
    id: 'online-consultation',
    title: 'Online Consultation',
    subtitle: 'Remote Assessment Worldwide',
    benefit:
      'Direct one-on-one personal posture review from your home, office, or hotel anywhere in the world.',
    format:
      'Private remote review of your movement history, daily load, and standing alignment, discussing what is driving your tension and what is realistic for your schedule.',
    nextStep:
      'Choose “Online / Remote” in the request form to arrange an initial conversation.',
    funnelFormat: 'online',
  },
  {
    id: 'corrective-exercise',
    title: 'Corrective Exercise',
    subtitle: 'Bespoke Joint-Stacking Sequences',
    benefit:
      'Teaches your body to hold easier alignment on its own through targeted, low-friction exercises built specifically around your asymmetries—never a generic template.',
    format:
      'A concise, progressive personal movement sequence you can perform anywhere with minimal equipment, sequenced so joints stack cleanly before they are loaded.',
    nextStep:
      'Built directly from your Postural Fingerprint assessment and online consultation.',
    funnelFormat: 'online',
  },
  {
    id: 'hands-on-therapy',
    title: 'Hands-on Neuromuscular Therapy',
    subtitle: 'In-Person Muscular Release',
    benefit:
      'Helps chronically guarded muscles and fascia let go without aggressive, painful force—settling your nervous system so deeper restrictions release cleanly.',
    format:
      'Unhurried one-on-one in-person sessions combining Eli’s gentle direct inhibition, myofascial and trigger point work, low-ilium iliopsoas release, TMJ, and breath integration. Available by arrangement including private international travel.',
    nextStep:
      'Choose “In-Person” in your inquiry and include your location or travel dates.',
    funnelFormat: 'in-person',
  },
  {
    id: 'personal-followup',
    title: 'Personal Follow-up',
    subtitle: 'Ongoing Refinement (As Available)',
    benefit:
      'Keeps your corrective program evolving as compensations unwind, ensuring newly freed mobility translates into everyday posture, sport, and travel.',
    format:
      'Periodic updated photo check-ins and exercise progressions for active clients, offered selectively based on schedule availability.',
    nextStep:
      'Discussed individually once your initial program or hands-on work is underway.',
    funnelFormat: 'online',
  },
  {
    id: 'wellness-partnerships',
    title: 'Wellness Partnerships',
    subtitle: 'Luxury Resorts, Spas & Sanctuaries',
    benefit:
      'Brings high-trust clinical posture mapping, visiting practitioner residencies, and signature sport-specific protocols to discerning resort guests and spa teams.',
    format:
      'Seasonal visiting residencies, bespoke treatment protocol architecture, and hands-on therapist mentorship—backed by 3 years at Kamalaya Koh Samui and nearly 20 years at Allegria Spa, Beaver Creek.',
    nextStep:
      'Select “Resort / Wellness Partnership” in the form to discuss residency dates or staff training.',
    funnelFormat: 'partnership',
  },
];

export const QUICK_SYMPTOM_PROMPTS = [
  'Neck & shoulder tension after desk work',
  'One shoulder or hip feels noticeably higher',
  'Lower back tightness when standing or walking',
  'Stiffness that comes right back after stretching',
  'Lingering compensation from an old injury',
];

export const HANDS_ON_MODALITIES = [
  {
    title: 'Gentle direct inhibition (Signature approach)',
    desc: 'Calm direct pressure held long enough to invite the Golgi tendon response—the body’s own signal for a muscle to let go while the nervous system settles.',
  },
  {
    title: 'Trigger point & Myofascial release',
    desc: 'Focused release of tender neuromuscular knots paired with slow, sustained glide through restricted connective tissue.',
  },
  {
    title: 'Low-ilium Iliopsoas release',
    desc: 'A respectful, gentle approach low at the ilium rather than an intrusive high abdominal sweep—key for lower back and pelvic tension.',
  },
  {
    title: 'Range of motion balancing & Release with movement',
    desc: 'Post-isometric relaxation (PIR), reciprocal inhibition, and active guided motion to balance left-right joint symmetry.',
  },
  {
    title: 'TMJ, Diaphragm & Spleen pump',
    desc: 'Targeted release for jaw tension, 360-degree ribcage breathing, and gentle rhythmic work at the lower left ribs.',
  },
];

export const CAREER_MILESTONES = [
  {
    role: 'Visiting Neuromuscular Practitioner',
    place: 'Kamalaya Wellness Sanctuary · Koh Samui, Thailand',
    period: '3 Years',
    detail:
      'Delivered individualized postural mapping, hands-on neuromuscular release, and take-home corrective exercise programs for international guests.',
  },
  {
    role: 'Independent Private Practice',
    place: 'Online Worldwide & Private Client Travel',
    period: '2017 – 2023 & Present',
    detail:
      'One-on-one posture analysis, corrective programming, and discreet private hands-on intensives.',
  },
  {
    role: 'Sports Massage Specialist & Protocol Designer',
    place: 'Allegria Spa · Park Hyatt Beaver Creek, Colorado',
    period: 'Nearly 20 Years',
    detail:
      'Nearly two decades working on mountain in Beaver Creek and designer of the spa’s sport-specific neuromuscular protocol for skiers.',
  },
  {
    role: 'Athletic Department Internships & Clinical Training',
    place: 'University of Colorado Boulder & Boulder College of Massage Therapy',
    period: 'Graduated 1997',
    detail:
      'Internships with CU Boulder Athletics and Wardenburg Health Center; formal neuromuscular training rooted in stacking joints before loading them.',
  },
];

export const PHOTO_PREPARATION_BULLETS = [
  'Set the camera level, at about hip height.',
  'Stand far enough back to fit the whole body, head to feet.',
  'Use a plain wall and even light.',
  'Go barefoot, in fitted clothing, with hair clear of the ears.',
  'Stand naturally. Don’t correct your posture for the picture.',
  'Take one each of front, back, left and right (shared privately after your initial inquiry).',
];

export const FAQ_ITEMS = [
  {
    q: 'How does an online posture assessment work if we are in different countries?',
    a: 'Start by selecting what is bothering you on this page and sending a free initial inquiry. I reply personally with a private way to share four simple standing photographs (front, back, left, right). From those images and your movement history, I map your Postural Fingerprint and build a tailored corrective exercise program you can follow anywhere.',
  },
  {
    q: 'Is the initial inquiry free, and how does pricing work?',
    a: 'Yes—reaching out with your initial request is completely free. Because every person’s situation and format (remote posture mapping, ongoing follow-up, private travel, or a resort residency) is different, scope and fees are discussed transparently and individually after I review your note.',
  },
  {
    q: 'Should I attach posture photos in my first message?',
    a: 'No—please wait to send photographs until we connect first. A brief description of what is bothering you and your preferred format is all you need to start.',
  },
  {
    q: 'Can this replace seeing a doctor for acute pain or an injury?',
    a: 'No. Postural assessment, neuromuscular therapy, and corrective exercise are educational and restorative disciplines—not medical diagnosis or medical treatment. If you have acute pain, numbness, or a recent injury, please consult a qualified physician first.',
  },
  {
    q: 'How is privacy handled for high-profile clients?',
    a: 'With total discretion. Over almost 30 years I have worked with royalty, well-known actors, professional football players, and business leaders. I don’t name them, and I won’t name you.',
  },
];

export const DIRECT_EMAILS = [
  'elizgoetter@gmail.com',
  'goettereliaszion@gmail.com',
] as const;
