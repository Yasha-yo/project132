import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {
  CAREER_MILESTONES,
  DIRECT_EMAILS,
  FAQ_ITEMS,
  HANDS_ON_MODALITIES,
} from '../data/eliContent';
import { auth, logConditionInspectedOnce } from '../firebase';

interface SpineNervesAndAuthorSectionProps {
  onSelectAreasInHero: (areaIds: string[]) => void;
}

export type SpinalConditionId =
  | 'hyperkyphosis'
  | 'scoliosis'
  | 'hyperlordosis'
  | 'cervical_kyphosis';

type AuthorTab = 'about' | 'formats' | 'story' | 'faq';

export interface SpinalConditionSpec {
  id: SpinalConditionId;
  shortLabel: string;
  clinicalTitle: string;
  officialSources: string;
  deformedStructures: string;
  clinicalDescription: string;
  treatmentSteps: { title: string; detail: string }[];
  heroAreaIds: string[];
  affectedStartIdx: number;
  affectedEndIdx: number;
}

export const OFFICIAL_SPINAL_CONDITIONS: SpinalConditionSpec[] = [
  {
    id: 'hyperkyphosis',
    shortLabel: 'Hyperkyphosis',
    clinicalTitle: 'Thoracic Hyperkyphosis (Upper-Back Rounding)',
    officialSources: 'AAOS · Johns Hopkins Medicine · Cleveland Clinic',
    deformedStructures:
      'Upper-back vertebrae and front disc edges compress forward while rear spinal tissues stretch and the head drifts ahead of the chest.',
    clinicalDescription:
      'Pronounced outward rounding of the upper back. Often develops from prolonged forward sitting and tight chest muscles, or from structural wedging of consecutive thoracic vertebrae.',
    treatmentSteps: [
      {
        title: '01. Standing Posture & Mobility Check',
        detail:
          'Distinguishing flexible muscular rounding from structural vertebral wedging through a standing posture and mobility exam.',
      },
      {
        title: '02. Targeted Release & Upper-Back Support',
        detail:
          'Chest and ribcage decompression paired with gentle upper-back extensor and shoulder-blade endurance training.',
      },
      {
        title: '03. Ongoing Monitoring or Medical Referral',
        detail:
          'Orthopedic follow-up or bracing when indicated for progressive structural curves.',
      },
    ],
    heroAreaIds: ['upper-back', 'breath-ribcage', 'neck-jaw'],
    affectedStartIdx: 7,
    affectedEndIdx: 16,
  },
  {
    id: 'scoliosis',
    shortLabel: 'Scoliosis',
    clinicalTitle: 'Scoliosis (Side-to-Side Curvature & Rotation)',
    officialSources: 'Scoliosis Research Society (SRS) · AAOS',
    deformedStructures:
      'Sideways S- or C-shaped spinal curve, uneven disc loading on the inner curve, gentle rib rotation, and uneven shoulder or hip height.',
    clinicalDescription:
      'A three-dimensional sideways curvature of the spine paired with subtle vertebral rotation—commonly showing up as one shoulder sitting higher, asymmetric ribs, or uneven waist and hip lines.',
    treatmentSteps: [
      {
        title: '01. Full-Body Symmetry Screening',
        detail:
          'Standing forward-bend and alignment evaluation checking shoulder, ribcage, and pelvic balance.',
      },
      {
        title: '02. Asymmetric Muscular Balancing & Breathing',
        detail:
          'Unloading overworked muscles along the curve, directional rib breathing, and calm trunk stabilization for everyday comfort.',
      },
      {
        title: '03. Specialist Monitoring When Needed',
        detail:
          'Periodic check-ins and orthopedic specialist care for growing adolescents or progressive structural curves.',
      },
    ],
    heroAreaIds: ['uneven-shoulders', 'upper-back', 'hips-pelvis'],
    affectedStartIdx: 6,
    affectedEndIdx: 21,
  },
  {
    id: 'hyperlordosis',
    shortLabel: 'Hyperlordosis',
    clinicalTitle: 'Lumbar Hyperlordosis (Deep Lower-Back Arch)',
    officialSources: 'Cleveland Clinic · Johns Hopkins Medicine · AAOS',
    deformedStructures:
      'Forward-tilted pelvis, exaggerated inward lower-back arch, and concentrated pressure along the rear lumbar discs and joints.',
    clinicalDescription:
      'An overly deep inward arch in the lower back coupled with forward pelvic tilt—commonly held in place by tight deep hip flexors and overworked lower-back muscles.',
    treatmentSteps: [
      {
        title: '01. Pelvic Tilt & Hip-Flexor Assessment',
        detail:
          'Evaluating standing pelvic balance, hip-flexor tightness, and lower-back comfort.',
      },
      {
        title: '02. Hip-Flexor Release & Core Support',
        detail:
          'Gentle iliopsoas and thigh decompression paired with calm abdominal and gluteal support.',
      },
      {
        title: '03. Easier Standing & Walking Habits',
        detail:
          'Softening locked knees and stacking the ribcage comfortably over the pelvis during daily standing.',
      },
    ],
    heroAreaIds: ['lower-back', 'hips-pelvis'],
    affectedStartIdx: 16,
    affectedEndIdx: 23,
  },
  {
    id: 'cervical_kyphosis',
    shortLabel: 'Neck Curve Loss',
    clinicalTitle: 'Loss of Natural Neck Curve (Forward Head Strain)',
    officialSources: 'AAOS · Cleveland Clinic',
    deformedStructures:
      'Flattened or reversed neck curve, forward head shift, compressed front cervical discs, and overworked upper-neck and jaw muscles.',
    clinicalDescription:
      'Flattening or reversal of the neck’s natural inward curve. When the head sits forward of the shoulders, extra leverage multiplies daily tension across the lower neck, jaw, and upper shoulder blades.',
    treatmentSteps: [
      {
        title: '01. Neck Range & Nerve Comfort Check',
        detail:
          'Checking comfortable head rotation, shoulder carriage, and ruling out radiating arm symptoms.',
      },
      {
        title: '02. Deep Neck Support & Upper-Rib Mobility',
        detail:
          'Gentle release at the base of the skull, jaw, and chest paired with effortless upper-back and neck endurance.',
      },
      {
        title: '03. Daily Screen & Resting Adjustments',
        detail:
          'Simple eye-level screen habits and regular movement breaks, with medical referral if nerve symptoms appear.',
      },
    ],
    heroAreaIds: ['neck-jaw', 'uneven-shoulders'],
    affectedStartIdx: 0,
    affectedEndIdx: 8,
  },
];

const CLINICAL_PHOTOS = [
  {
    src: '/assets/aistudio/image_3834b542.png',
    caption: 'Thoracic & spinal hands-on assessment',
    alt: 'Eli performing hands-on thoracic assessment with spine model in studio',
  },
  {
    src: '/assets/aistudio/image_906cea4e.png',
    caption: 'Side-lying shoulder girdle & scapular release',
    alt: 'Side-lying shoulder and scapular myofascial release session',
  },
  {
    src: '/assets/aistudio/image_0c9f3e7e.png',
    caption: 'Upper-back alignment & direct inhibition',
    alt: 'Hands-on upper back neuromuscular work in private clinical practice',
  },
] as const;

export const SpineNervesAndAuthorSection: React.FC<
  SpineNervesAndAuthorSectionProps
> = ({ onSelectAreasInHero }) => {
  const [conditionId, setConditionId] =
    useState<SpinalConditionId>('hyperkyphosis');
  const [deformityPct, setDeformityPct] = useState<number>(75);

  const [authorTab, setAuthorTab] = useState<AuthorTab>('about');
  const [photoIdx, setPhotoIdx] = useState<number>(0);
  const [failedPhotos, setFailedPhotos] = useState<Record<number, boolean>>({});
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  const condition = useMemo(
    () =>
      OFFICIAL_SPINAL_CONDITIONS.find((c) => c.id === conditionId) ||
      OFFICIAL_SPINAL_CONDITIONS[0],
    [conditionId]
  );

  // Animations enabled continuously by default
  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const wave = 0.53 + 0.45 * Math.sin(elapsed * 1.25);
      setDeformityPct(Math.round(wave * 100));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleSelectCondition = (nextId: SpinalConditionId) => {
    setConditionId(nextId);
    const spec = OFFICIAL_SPINAL_CONDITIONS.find((c) => c.id === nextId);
    if (spec) {
      void logConditionInspectedOnce(
        spec.id,
        spec.heroAreaIds[0] || 'lower-back',
        auth.currentUser
      );
    }
  };

  const spineModel = useMemo(() => {
    const s = deformityPct / 100;
    const isCoronal = conditionId === 'scoliosis';

    const baselineNodes: { x: number; y: number }[] = [];
    const nodes: {
      idx: number;
      t: number;
      x: number;
      y: number;
      tiltDeg: number;
      width: number;
      height: number;
      isAffected: boolean;
      wedgeSide: 'left' | 'right' | 'none';
    }[] = [];

    for (let idx = 0; idx < 24; idx++) {
      const t = idx / 23;
      const baseY = 34 + t * 268;

      const healthySagittalX =
        160 +
        Math.exp(-Math.pow((t - 0.11) / 0.14, 2)) * 9 -
        Math.exp(-Math.pow((t - 0.45) / 0.21, 2)) * 12 +
        Math.exp(-Math.pow((t - 0.81) / 0.15, 2)) * 11;

      const baseX = isCoronal ? 160 : healthySagittalX;
      baselineNodes.push({ x: baseX, y: baseY });

      let dx = 0;
      let dy = 0;
      let wedgeSide: 'left' | 'right' | 'none' = 'none';

      if (conditionId === 'hyperkyphosis') {
        const thoracicBow = -Math.exp(-Math.pow((t - 0.44) / 0.21, 2)) * 32 * s;
        const headForward = Math.exp(-Math.pow((t - 0.06) / 0.16, 2)) * 26 * s;
        dx = thoracicBow + headForward;
        dy = (1 - t) * 7 * s;
        if (idx >= 8 && idx <= 15) wedgeSide = 'right';
      } else if (conditionId === 'scoliosis') {
        const thoracicRight =
          Math.exp(-Math.pow((t - 0.41) / 0.18, 2)) * 31 * s;
        const lumbarLeft = -Math.exp(-Math.pow((t - 0.77) / 0.15, 2)) * 22 * s;
        dx = thoracicRight + lumbarLeft;
        dy = Math.abs(dx) * 0.12;
        if (idx >= 7 && idx <= 13) wedgeSide = 'left';
        if (idx >= 16 && idx <= 20) wedgeSide = 'right';
      } else if (conditionId === 'hyperlordosis') {
        const lumbarInward = Math.exp(-Math.pow((t - 0.79) / 0.16, 2)) * 30 * s;
        const upperSway = -Math.exp(-Math.pow((t - 0.36) / 0.22, 2)) * 12 * s;
        dx = lumbarInward + upperSway;
        dy = t > 0.65 ? -3 * s : 3 * s;
        if (idx >= 17 && idx <= 22) wedgeSide = 'left';
      } else if (conditionId === 'cervical_kyphosis') {
        const c1Forward = Math.exp(-Math.pow(t / 0.12, 2)) * 32 * s;
        const midCervicalKyphosis =
          -Math.exp(-Math.pow((t - 0.19) / 0.11, 2)) * 20 * s;
        dx = c1Forward + midCervicalKyphosis;
        dy = t < 0.3 ? 4 * s : 0;
        if (idx >= 2 && idx <= 7) wedgeSide = 'right';
      }

      const width = 16 + t * 14;
      const height = 7.4 + t * 3.0;
      const isAffected =
        idx >= condition.affectedStartIdx && idx <= condition.affectedEndIdx;

      nodes.push({
        idx,
        t,
        x: baseX + dx,
        y: baseY + dy,
        tiltDeg: 0,
        width,
        height,
        isAffected,
        wedgeSide,
      });
    }

    for (let i = 0; i < nodes.length; i++) {
      const prev = nodes[Math.max(0, i - 1)];
      const next = nodes[Math.min(nodes.length - 1, i + 1)];
      const angleRad = Math.atan2(next.x - prev.x, next.y - prev.y);
      nodes[i].tiltDeg = (-angleRad * 180) / Math.PI;
    }

    return { baselineNodes, nodes, isCoronal, s };
  }, [
    conditionId,
    deformityPct,
    condition.affectedStartIdx,
    condition.affectedEndIdx,
  ]);

  const baselinePath = spineModel.baselineNodes
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const activeCordPath = spineModel.nodes
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const handleCopyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(email);
      setTimeout(() => setCopiedEmail(null), 1800);
    } catch {
      setCopiedEmail(email);
    }
  };

  return (
    <section
      id="about"
      className="relative z-10 scroll-mt-16 mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-14"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* LEFT COLUMN: 4 TYPICAL SPINAL CONDITIONS + DEFAULT-ON ANIMATION + CARE OVERVIEW */}
        <div className="eli-card-elevated flex flex-col justify-between rounded-2xl border border-[#F7ECEF]/16 bg-[#240B1F]/92 p-5 sm:p-6 lg:col-span-6">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#F7ECEF] sm:text-2xl">
              4 Typical Spinal Conditions
            </h2>

            {/* 4 Condition Selector Buttons */}
            <div className="mt-3.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {OFFICIAL_SPINAL_CONDITIONS.map((item) => {
                const active = item.id === conditionId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectCondition(item.id)}
                    className={`whitespace-nowrap rounded-lg border px-2.5 py-2 text-center text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#E63B51] bg-[#D9384A] text-white'
                        : 'border-[#F7ECEF]/12 bg-[#1A0716] text-[#D4BAC6] hover:border-[#F2798F]/60 hover:text-white'
                    }`}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Clean Always-Animated Spine Stage (Zero technical HUD clutter or sliders) */}
            <div className="eli-inner-elevated mt-3.5 overflow-hidden rounded-xl border border-[#F7ECEF]/12 bg-[#1A0716] p-3">
              <svg
                viewBox="0 0 320 336"
                className="h-64 w-full select-none sm:h-72"
              >
                {/* Vertical Balance Axis */}
                <line
                  x1="160"
                  y1="10"
                  x2="160"
                  y2="322"
                  stroke="#E63B51"
                  strokeOpacity="0.38"
                  strokeWidth="1.4"
                  strokeDasharray="4 4"
                />

                {/* Healthy Ghosted Baseline Spine Curve */}
                <path
                  d={baselinePath}
                  fill="none"
                  stroke="#34D399"
                  strokeOpacity="0.35"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray="3 4"
                />

                {/* Head Marker */}
                <circle
                  cx={spineModel.nodes[0].x + (spineModel.isCoronal ? 0 : 4)}
                  cy={spineModel.nodes[0].y - 16}
                  r="11"
                  fill="#2C1025"
                  stroke={
                    conditionId === 'cervical_kyphosis' ||
                    conditionId === 'hyperkyphosis'
                      ? '#F2798F'
                      : '#9E7B8C'
                  }
                  strokeWidth="1.6"
                />

                {/* Shoulder & Pelvic Tilt Guides */}
                {spineModel.isCoronal && (
                  <g>
                    <line
                      x1="88"
                      y1={92 + spineModel.s * 11}
                      x2="232"
                      y2={92 - spineModel.s * 11}
                      stroke="#F2798F"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                    />
                    <text
                      x="236"
                      y={94 - spineModel.s * 11}
                      fill="#F2798F"
                      fontSize="8.5"
                      fontWeight="600"
                    >
                      Shoulders
                    </text>
                    <line
                      x1="106"
                      y1={296 - spineModel.s * 8}
                      x2="214"
                      y2={296 + spineModel.s * 8}
                      stroke="#FACC15"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                    />
                    <text
                      x="218"
                      y={299 + spineModel.s * 8}
                      fill="#FACC15"
                      fontSize="8.5"
                      fontWeight="600"
                    >
                      Pelvis
                    </text>
                  </g>
                )}

                {conditionId === 'hyperlordosis' && (
                  <g>
                    <line
                      x1={spineModel.nodes[22].x - 24}
                      y1={spineModel.nodes[22].y - 6 - spineModel.s * 9}
                      x2={spineModel.nodes[22].x + 26}
                      y2={spineModel.nodes[22].y + 4 + spineModel.s * 11}
                      stroke="#FACC15"
                      strokeWidth="2.2"
                    />
                    <text
                      x={spineModel.nodes[22].x + 30}
                      y={spineModel.nodes[22].y + 12}
                      fill="#FACC15"
                      fontSize="8.5"
                      fontWeight="600"
                    >
                      Pelvic tilt
                    </text>
                  </g>
                )}

                {/* Branching Spinal Nerve Roots */}
                {spineModel.nodes.map((v) => {
                  if (v.idx % 2 !== 0 && !v.isAffected) return null;
                  const spread = 42 + v.t * 42;
                  const drop = 14 + v.t * 20;
                  const leftPath = `M ${v.x - 4} ${v.y} C ${
                    v.x - spread * 0.45
                  } ${v.y + 2}, ${v.x - spread * 0.78} ${v.y + drop * 0.55}, ${
                    v.x - spread
                  } ${v.y + drop}`;
                  const rightPath = `M ${v.x + 4} ${v.y} C ${
                    v.x + spread * 0.45
                  } ${v.y + 2}, ${v.x + spread * 0.78} ${v.y + drop * 0.55}, ${
                    v.x + spread
                  } ${v.y + drop}`;

                  return (
                    <g key={`n-${v.idx}`}>
                      <path
                        d={leftPath}
                        fill="none"
                        stroke={v.isAffected ? '#FACC15' : '#8E506C'}
                        strokeOpacity={v.isAffected ? 0.5 : 0.2}
                        strokeWidth={v.isAffected ? 1.8 : 1}
                      />
                      <path
                        d={rightPath}
                        fill="none"
                        stroke={v.isAffected ? '#FACC15' : '#8E506C'}
                        strokeOpacity={v.isAffected ? 0.5 : 0.2}
                        strokeWidth={v.isAffected ? 1.8 : 1}
                      />
                      {v.isAffected && deformityPct > 35 && (
                        <>
                          <path
                            d={leftPath}
                            fill="none"
                            stroke="#FDE047"
                            strokeWidth="2"
                            className="nerve-flow-line"
                          />
                          <path
                            d={rightPath}
                            fill="none"
                            stroke="#FDE047"
                            strokeWidth="2"
                            className="nerve-flow-line"
                          />
                        </>
                      )}
                    </g>
                  );
                })}

                {/* Central Spinal Cord */}
                <path
                  d={activeCordPath}
                  fill="none"
                  stroke="#FDE047"
                  strokeOpacity="0.65"
                  strokeWidth="2.8"
                />

                {/* 24 Rotating Vertebrae + Intervertebral Discs */}
                {spineModel.nodes.map((v, i) => {
                  const next = spineModel.nodes[i + 1];
                  const discX = next ? (v.x + next.x) * 0.5 : v.x;
                  const discY = next ? (v.y + next.y) * 0.5 : v.y;
                  const halfW = v.width * 0.42;
                  const pinch = v.isAffected ? 1.5 * spineModel.s : 0;
                  const leftH =
                    v.wedgeSide === 'left' ? Math.max(0.7, 2.1 - pinch) : 2.1;
                  const rightH =
                    v.wedgeSide === 'right' ? Math.max(0.7, 2.1 - pinch) : 2.1;

                  const discPoints = `${(discX - halfW).toFixed(1)},${(
                    discY - leftH
                  ).toFixed(1)} ${(discX + halfW).toFixed(1)},${(
                    discY - rightH
                  ).toFixed(1)} ${(discX + halfW).toFixed(1)},${(
                    discY + rightH
                  ).toFixed(1)} ${(discX - halfW).toFixed(1)},${(
                    discY + leftH
                  ).toFixed(1)}`;

                  return (
                    <g key={`v-${v.idx}`}>
                      {next && (
                        <polygon
                          points={discPoints}
                          fill={
                            v.isAffected && deformityPct > 40
                              ? '#FF3B56'
                              : v.isAffected
                              ? '#34D399'
                              : '#A65273'
                          }
                        />
                      )}
                      <g
                        transform={`translate(${v.x.toFixed(1)}, ${v.y.toFixed(
                          1
                        )}) rotate(${v.tiltDeg.toFixed(1)})`}
                      >
                        <rect
                          x={-v.width * 0.5}
                          y={-v.height * 0.5}
                          width={v.width}
                          height={v.height}
                          rx={2.6}
                          fill={v.isAffected ? '#FFF5F7' : '#D4BCC7'}
                          stroke={
                            v.isAffected && deformityPct > 40
                              ? '#E63B51'
                              : 'none'
                          }
                          strokeWidth={v.isAffected ? 1.4 : 0}
                        />
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* BELOW ANIMATION: PLAIN-LANGUAGE CONDITION OVERVIEW & CONSERVATIVE CARE PROCESS */}
          <div className="eli-inner-elevated mt-4 space-y-3 rounded-xl border border-[#F7ECEF]/12 bg-[#311129] p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#F7ECEF] sm:text-base">
                  {condition.clinicalTitle}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#F2798F]">
                  Reference Data: {condition.officialSources}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectAreasInHero(condition.heroAreaIds)}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#D9384A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#c52f40]"
              >
                <span>Check This Area</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[#EAD7DF]">
              <strong className="text-[#F7ECEF]">What Changes:</strong>{' '}
              {condition.deformedStructures}
            </p>

            <p className="text-xs leading-relaxed text-[#D4BAC6]">
              {condition.clinicalDescription}
            </p>

            <div className="border-t border-[#F7ECEF]/10 pt-2.5">
              <p className="text-xs font-bold text-[#F7ECEF]">
                Typical Conservative Care Process
              </p>
              <div className="mt-2 space-y-1.5">
                {condition.treatmentSteps.map((step) => (
                  <div
                    key={step.title}
                    className="rounded-lg border border-[#F7ECEF]/8 bg-[#220A1D] px-3 py-2 text-xs"
                  >
                    <p className="font-semibold text-[#F2798F]">{step.title}</p>
                    <p className="mt-0.5 leading-relaxed text-[#EAD7DF]">
                      {step.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: COMPACT AUTHOR, CLINICAL PHOTOS, FORMATS & FAQ */}
        <div className="eli-card-elevated flex flex-col justify-between rounded-2xl border border-[#F7ECEF]/16 bg-[#240B1F]/92 p-5 sm:p-6 lg:col-span-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F7ECEF]/12 pb-3.5">
              <h2 className="text-xl font-bold tracking-tight text-[#F7ECEF] sm:text-2xl">
                Eli Z. Goetter
              </h2>

              <div className="inline-flex rounded-xl border border-[#F7ECEF]/14 bg-[#190715] p-1">
                {(
                  [
                    { id: 'about', label: 'About' },
                    { id: 'formats', label: 'Formats' },
                    { id: 'story', label: 'Story' },
                    { id: 'faq', label: 'FAQ' },
                  ] as { id: AuthorTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAuthorTab(tab.id)}
                    className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      authorTab === tab.id
                        ? 'bg-[#D9384A] text-white'
                        : 'text-[#D4BAC6] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <AnimatePresence mode="wait" initial={false}>
                {/* TAB 1: PHOTOS + CREDENTIALS */}
                {authorTab === 'about' && (
                  <motion.div
                    key="about"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-4"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="eli-inner-elevated overflow-hidden rounded-xl border border-[#F7ECEF]/14 bg-[#33122B] sm:col-span-7">
                        {!failedPhotos[photoIdx] ? (
                          <img
                            src={CLINICAL_PHOTOS[photoIdx].src}
                            alt={CLINICAL_PHOTOS[photoIdx].alt}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedPhotos((p) => ({
                                ...p,
                                [photoIdx]: true,
                              }))
                            }
                            className="aspect-[4/3] w-full object-cover object-top"
                          />
                        ) : (
                          <div className="flex aspect-[4/3] items-end bg-[#33122B] p-4 text-xs font-semibold">
                            {CLINICAL_PHOTOS[photoIdx].caption}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-row gap-2 sm:col-span-5 sm:flex-col sm:justify-between">
                        {CLINICAL_PHOTOS.map((ph, idx) => (
                          <button
                            key={ph.src}
                            type="button"
                            onClick={() => setPhotoIdx(idx)}
                            className={`flex flex-1 items-center gap-2 overflow-hidden rounded-xl border p-1.5 text-left transition-colors ${
                              photoIdx === idx
                                ? 'eli-inner-elevated border-[#E63B51] bg-[#381430]'
                                : 'border-[#F7ECEF]/10 bg-[#1A0716] opacity-75 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={ph.src}
                              alt={ph.caption}
                              referrerPolicy="no-referrer"
                              className="h-11 w-12 shrink-0 rounded-lg object-cover object-top"
                            />
                            <span className="hidden line-clamp-2 text-[11px] font-medium text-[#EAD7DF] sm:block">
                              {ph.caption}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      {CAREER_MILESTONES.slice(0, 3).map((m) => (
                        <div
                          key={m.role}
                          className="rounded-xl border border-[#F7ECEF]/10 bg-[#311129] px-3.5 py-2.5"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs font-bold text-[#F7ECEF] sm:text-sm">
                              {m.role}
                            </span>
                            <span className="shrink-0 font-mono-num text-[11px] font-semibold text-[#F2798F]">
                              {m.period}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#D4BAC6]">
                            {m.place}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-start gap-2.5 rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3 text-xs text-[#EAD7DF]">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F2798F]" />
                      <span>
                        Worked privately with royalty, actors, pro football
                        players, and executives. I don’t name them, and I won’t
                        name you.
                      </span>
                    </div>
                  </motion.div>
                )}

                {/* TAB 2: HANDS-ON & ONLINE FORMATS */}
                {authorTab === 'formats' && (
                  <motion.div
                    key="formats"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-2.5"
                  >
                    <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#311129] p-3.5">
                      <h3 className="text-sm font-bold text-[#F7ECEF]">
                        Online Worldwide &mdash; Postural Fingerprint &amp;
                        Personal Guidance
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#EAD7DF]">
                        Four standing photos reviewed personally by Eli, 1-on-1
                        video feedback, calm daily exercises, and progress
                        tracking in your Personal Cabinet.
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#311129] p-3.5">
                      <h3 className="text-sm font-bold text-[#F7ECEF]">
                        In-Person Hands-On Neuromuscular Release &amp; Travel
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#EAD7DF]">
                        Gentle direct inhibition, myofascial &amp; trigger-point
                        work, deep hip-flexor release, jaw, and breath
                        balancing—available in person or via private travel and
                        resort residencies.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                      {HANDS_ON_MODALITIES.slice(0, 4).map((mod) => (
                        <div
                          key={mod.title}
                          className="rounded-xl border border-[#F7ECEF]/10 bg-[#1B0817] p-3"
                        >
                          <p className="text-xs font-bold text-[#F2798F]">
                            {mod.title}
                          </p>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#D4BAC6]">
                            {mod.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* TAB 3: PERSONAL STORY */}
                {authorTab === 'story' && (
                  <motion.div
                    key="story"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-3 rounded-xl border border-[#F7ECEF]/12 bg-[#311129] p-4 text-xs leading-relaxed text-[#EAD7DF] sm:text-sm"
                  >
                    <p className="text-base font-bold text-[#F7ECEF]">
                      “Stack the joints before you load them.”
                    </p>
                    <p>
                      Lifting weights and studying athletic movement since age
                      twelve—and interning with the University of Colorado
                      Boulder Athletic Department in the mid-1990s—taught me one
                      rule that governs every body: stack the joints cleanly
                      before placing load through them.
                    </p>
                    <p>
                      Eight years ago, I ruptured both Achilles tendons and
                      spent six months in casts. Rebuilding my own ankle
                      mobility, stance, and stride from scratch deepened my
                      patience for how the whole body compensates around old
                      injuries.
                    </p>
                  </motion.div>
                )}

                {/* TAB 4: COMPACT FAQ */}
                {authorTab === 'faq' && (
                  <motion.div
                    key="faq"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-2"
                  >
                    {FAQ_ITEMS.map((item, idx) => {
                      const isOpen = openFaq === idx;
                      return (
                        <div
                          key={item.q}
                          className="rounded-xl border border-[#F7ECEF]/12 bg-[#311129]"
                        >
                          <button
                            type="button"
                            onClick={() => setOpenFaq(isOpen ? null : idx)}
                            className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs font-semibold text-[#F7ECEF] sm:text-sm"
                          >
                            <span>{item.q}</span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[#F2798F] transition-transform ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <p className="border-t border-[#F7ECEF]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#EAD7DF]">
                              {item.a}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Compact Direct Email Strip at Bottom of Author Card */}
          <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[#F7ECEF]/12 pt-3.5 sm:grid-cols-2">
            {DIRECT_EMAILS.map((addr) => (
              <div
                key={addr}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#F7ECEF]/14 bg-[#1B0817] px-3 py-2"
              >
                <a
                  href={`mailto:${addr}`}
                  className="inline-flex items-center gap-1.5 truncate font-mono-num text-xs text-[#F7ECEF] hover:text-[#F2798F]"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#F2798F]" />
                  <span className="truncate">{addr}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyEmail(addr)}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-[#F7ECEF]/18 bg-[#311129] px-2 py-0.5 text-[11px] font-semibold text-[#F7ECEF] hover:border-[#F2798F]"
                >
                  {copiedEmail === addr ? (
                    <Check className="h-3 w-3 text-emerald-300" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
