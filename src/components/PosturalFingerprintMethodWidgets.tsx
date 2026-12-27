import React, { useEffect, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { BODY_CONCERN_AREAS } from '../data/eliContent';
import {
  getSimplePlanExample,
  type SimpleExerciseVisual,
} from '../data/posturalJourneyData';
import { UnifiedPosturalJourney3D } from './UnifiedPosturalJourney3D';

interface PosturalFingerprintMethodWidgetsProps {
  selectedAreaIds: string[];
  primaryAreaId: string;
  onToggleArea: (areaId: string) => void;
  onSelectFocusArea: (areaId: string) => void;
  onRequestPosturalFingerprint: () => void;
}

const CleanExerciseAnimatedSvg: React.FC<{ visual: SimpleExerciseVisual }> = ({
  visual,
}) => (
  <svg
    viewBox="0 0 220 120"
    className="h-28 w-full select-none rounded-xl border border-[#F7ECEF]/10 bg-[#160513]"
  >
    <line
      x1="18"
      y1="104"
      x2="202"
      y2="104"
      stroke="#F7ECEF"
      strokeOpacity="0.22"
      strokeWidth="1.3"
    />

    {visual === 'supported_rest' && (
      <g>
        <rect
          x="144"
          y="64"
          width="48"
          height="40"
          rx="5"
          fill="#2F1028"
          stroke="#F7ECEF"
          strokeOpacity="0.22"
          strokeWidth="1.1"
        />
        <ellipse
          cx="42"
          cy="94"
          rx="10"
          ry="8.5"
          fill="#EAD7DF"
          fillOpacity="0.25"
          stroke="#F7ECEF"
          strokeOpacity="0.7"
          strokeWidth="1.2"
        />
        <path
          d="M 54 96 L 112 96"
          fill="none"
          stroke="#F5E9EC"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeDasharray="5 2"
        />
        <ellipse
          cx="116"
          cy="95"
          rx="8"
          ry="5.5"
          fill="#F5E9EC"
          fillOpacity="0.3"
          stroke="#F7ECEF"
          strokeWidth="1.2"
        />
        <path
          d="M 118 93 L 122 62 L 176 62"
          fill="none"
          stroke="#F5E9EC"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 84 72 L 84 84 M 80 80 L 84 84 L 88 80"
          fill="none"
          stroke="#E63B51"
          strokeWidth="1.6"
          strokeLinecap="round"
          className="nerve-flow-line"
        />
      </g>
    )}

    {visual === 'calm_rib_breath' && (
      <g>
        <ellipse
          cx="110"
          cy="24"
          rx="9"
          ry="10.5"
          fill="#EAD7DF"
          fillOpacity="0.2"
          stroke="#F7ECEF"
          strokeOpacity="0.65"
          strokeWidth="1.2"
        />
        <line
          x1="110"
          y1="36"
          x2="110"
          y2="98"
          stroke="#F5E9EC"
          strokeWidth="4"
          strokeDasharray="4 2"
        />
        <path
          d="M 88 46 C 82 62, 85 78, 93 84 L 127 84 C 135 78, 138 62, 132 46 Z"
          fill="#D9738F"
          fillOpacity="0.22"
          stroke="#F2798F"
          strokeWidth="1.2"
        />
        <path
          d="M 78 68 L 58 68 M 63 64 L 58 68 L 63 72"
          fill="none"
          stroke="#E63B51"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="M 142 68 L 162 68 M 157 64 L 162 68 L 157 72"
          fill="none"
          stroke="#E63B51"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </g>
    )}

    {visual === 'wall_glide' && (
      <g>
        <line
          x1="158"
          y1="16"
          x2="158"
          y2="104"
          stroke="#F7ECEF"
          strokeOpacity="0.5"
          strokeWidth="2"
        />
        <ellipse
          cx="98"
          cy="30"
          rx="8.5"
          ry="10"
          fill="#EAD7DF"
          fillOpacity="0.22"
          stroke="#F7ECEF"
          strokeWidth="1.2"
        />
        <path
          d="M 97 42 L 97 98"
          fill="none"
          stroke="#F5E9EC"
          strokeWidth="4"
          strokeDasharray="4 2"
        />
        <path
          d="M 99 52 L 152 56 L 152 34"
          fill="none"
          stroke="#F29F58"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 170 58 L 170 34 M 166 39 L 170 34 L 174 39"
          fill="none"
          stroke="#E63B51"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    )}

    {visual === 'soft_knee_stand' && (
      <g>
        <line
          x1="110"
          y1="14"
          x2="110"
          y2="104"
          stroke="#E63B51"
          strokeWidth="1.4"
          strokeDasharray="3 3"
        />
        <ellipse
          cx="110"
          cy="34"
          rx="14"
          ry="8"
          fill="#F5E9EC"
          fillOpacity="0.24"
          stroke="#F7ECEF"
          strokeWidth="1.2"
        />
        <path
          d="M 110 42 L 114 72 L 108 100"
          fill="none"
          stroke="#F5E9EC"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="114" cy="72" r="3.5" fill="#F29F58" />
        <path
          d="M 102 103 C 108 99, 120 100, 132 103 Z"
          fill="#F5E9EC"
          fillOpacity="0.85"
        />
      </g>
    )}

    {visual === 'easy_neck_float' && (
      <g>
        <line
          x1="110"
          y1="14"
          x2="110"
          y2="104"
          stroke="#E63B51"
          strokeWidth="1.3"
          strokeDasharray="3 3"
        />
        <ellipse
          cx="110"
          cy="38"
          rx="11"
          ry="13"
          fill="#EAD7DF"
          fillOpacity="0.22"
          stroke="#F7ECEF"
          strokeWidth="1.2"
        />
        <path
          d="M 110 52 L 110 98"
          fill="none"
          stroke="#F5E9EC"
          strokeWidth="4.2"
          strokeDasharray="4 2"
        />
        <path
          d="M 126 38 L 182 38"
          fill="none"
          stroke="#F2798F"
          strokeOpacity="0.6"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
      </g>
    )}

    {visual === 'ankle_glide' && (
      <g>
        <line
          x1="158"
          y1="24"
          x2="158"
          y2="104"
          stroke="#F7ECEF"
          strokeOpacity="0.45"
          strokeWidth="2"
        />
        <path
          d="M 106 36 L 128 70 L 110 100"
          fill="none"
          stroke="#F5E9EC"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="128" cy="70" r="3.5" fill="#F29F58" />
        <path
          d="M 104 103 C 112 99, 126 100, 140 103 Z"
          fill="#F5E9EC"
          fillOpacity="0.86"
        />
        <path
          d="M 136 70 L 150 70 M 146 66 L 150 70 L 146 74"
          fill="none"
          stroke="#E63B51"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    )}
  </svg>
);

export const PosturalFingerprintMethodWidgets: React.FC<
  PosturalFingerprintMethodWidgetsProps
> = ({
  selectedAreaIds,
  primaryAreaId,
  onToggleArea,
  onRequestPosturalFingerprint,
}) => {
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [manualStepPinned, setManualStepPinned] = useState(false);
  const [activeExerciseIdx, setActiveExerciseIdx] = useState<0 | 1 | 2>(0);

  const activeArea =
    BODY_CONCERN_AREAS.find((a) => a.id === primaryAreaId) ||
    BODY_CONCERN_AREAS.find((a) => selectedAreaIds.includes(a.id)) ||
    BODY_CONCERN_AREAS[4];

  const planExample = getSimplePlanExample(activeArea.id);
  const currentExercise = planExample.exercises[activeExerciseIdx];

  // Keep animations active by default: gently cycle steps & sample exercises automatically
  useEffect(() => {
    if (manualStepPinned) return;
    const timer = window.setInterval(() => {
      setActiveStep((prev) => (prev === 1 ? 2 : prev === 2 ? 3 : 1));
      setActiveExerciseIdx((prev) => (prev === 0 ? 1 : prev === 1 ? 2 : 0));
    }, 3800);
    return () => window.clearInterval(timer);
  }, [manualStepPinned]);

  useEffect(() => {
    setActiveExerciseIdx(0);
  }, [activeArea.id]);

  return (
    <section
      id="how-it-works"
      className="relative z-10 scroll-mt-16 border-b border-[#F7ECEF]/10 bg-[#1D0718]/38 py-10 sm:py-14"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="eli-card-elevated rounded-2xl border border-[#F7ECEF]/16 bg-[#270C21]/92 p-5 sm:p-8">
          {/* Clean, Simple Header */}
          <div className="max-w-2xl">
            <h2 className="text-balance text-2xl font-bold tracking-tight text-[#F7ECEF] sm:text-3xl">
              From your concern to your personal plan.
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#EAD7DF] sm:text-sm">
              Every review is done personally by Eli—not an automated app. See
              how your concern becomes a clear daily plan:
            </p>
          </div>

          {/* Unified 2-Column Block: 3 Simple Steps (Left) + Merged Live-Animated 3D & Plan Preview (Right) */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
            {/* LEFT: Merged & Simplified 01, 02, 03 + Area Buttons + CTA */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-6">
              <div className="space-y-2.5">
                {/* 01 */}
                <button
                  type="button"
                  onClick={() => {
                    setManualStepPinned(true);
                    setActiveStep(1);
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition-all ${
                    activeStep === 1
                      ? 'eli-inner-elevated border-[#E63B51] bg-[#36132E]'
                      : 'border-[#F7ECEF]/12 bg-[#1D0818] hover:border-[#F2798F]/45'
                  }`}
                >
                  <h3 className="text-sm font-bold text-[#F7ECEF] sm:text-base">
                    01 &mdash; Tell me about your body.
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#EAD7DF]">
                    Mark the areas that bother you and share four simple natural
                    standing photos (front, back, left, right).
                  </p>
                </button>

                {/* Compact Bothering Area Selector */}
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {BODY_CONCERN_AREAS.map((area) => {
                    const isSelected = selectedAreaIds.includes(area.id);
                    return (
                      <button
                        key={area.id}
                        type="button"
                        onClick={() => onToggleArea(area.id)}
                        className={`flex min-h-[36px] items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'border-[#E63B51] bg-[#D9384A] text-white'
                            : 'border-[#F7ECEF]/12 bg-[#1A0716] text-[#EAD7DF] hover:border-[#F2798F]/50'
                        }`}
                      >
                        <span className="truncate">{area.shortLabel}</span>
                        {isSelected && <Check className="h-3 w-3 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {/* 02 */}
                <button
                  type="button"
                  onClick={() => {
                    setManualStepPinned(true);
                    setActiveStep(2);
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition-all ${
                    activeStep === 2
                      ? 'eli-inner-elevated border-[#E63B51] bg-[#36132E]'
                      : 'border-[#F7ECEF]/12 bg-[#1D0818] hover:border-[#F2798F]/45'
                  }`}
                >
                  <h3 className="text-sm font-bold text-[#F7ECEF] sm:text-base">
                    02 &mdash; Discover your Postural Fingerprint.
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#EAD7DF]">
                    Eli personally analyzes how your skeleton, muscles, and
                    balance line up to find what is really causing your tension.
                  </p>
                </button>

                {/* 03 */}
                <button
                  type="button"
                  onClick={() => {
                    setManualStepPinned(true);
                    setActiveStep(3);
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition-all ${
                    activeStep === 3
                      ? 'eli-inner-elevated border-[#E63B51] bg-[#36132E]'
                      : 'border-[#F7ECEF]/12 bg-[#1D0818] hover:border-[#F2798F]/45'
                  }`}
                >
                  <h3 className="text-sm font-bold text-[#F7ECEF] sm:text-base">
                    03 &mdash; Receive your personalized guidance.
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#EAD7DF]">
                    You get a clear personal report with visual notes and calm
                    daily exercises tailored to your body.
                  </p>
                </button>
              </div>

              {/* Primary CTA directly inside the unified block */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onRequestPosturalFingerprint}
                  className="eli-inner-elevated inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-[#D9384A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#c52f40]"
                >
                  <span>Request my Postural Fingerprint</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
                <p className="mt-2 text-[11px] leading-relaxed text-[#D4BAC6]">
                  Free initial inquiry &middot; Illustrative example only (not
                  automated diagnosis or guaranteed posture correction).
                </p>
              </div>
            </div>

            {/* RIGHT: Unified Always-Animated 3D Window + Simple Personal Guidance Card */}
            <div className="flex flex-col justify-between gap-3.5 lg:col-span-6">
              <UnifiedPosturalJourney3D
                selectedAreaIds={selectedAreaIds}
                relatedAreaIds={planExample.relatedAreaIds}
                activeStep={activeStep}
                onToggleArea={onToggleArea}
              />

              {/* Simple Visual Guidance Preview (Zero technical jargon) */}
              <div className="eli-inner-elevated rounded-2xl border border-[#F7ECEF]/14 bg-[#1D0818] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#F7ECEF] sm:text-sm">
                    {planExample.planTitle}
                  </p>
                  <span className="text-[11px] text-[#F2798F]">
                    Illustrative example
                  </span>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-[#EAD7DF]">
                  {planExample.eliObservation}
                </p>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
                  <div className="sm:col-span-5">
                    <CleanExerciseAnimatedSvg visual={currentExercise.visual} />
                  </div>

                  <div className="space-y-2 sm:col-span-7">
                    <div className="flex gap-1.5">
                      {planExample.exercises.map((ex, idx) => (
                        <button
                          key={ex.title}
                          type="button"
                          onClick={() => {
                            setManualStepPinned(true);
                            setActiveExerciseIdx(idx as 0 | 1 | 2);
                          }}
                          className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold transition-colors ${
                            activeExerciseIdx === idx
                              ? 'bg-[#D9384A] text-white'
                              : 'bg-[#2A0E23] text-[#D4BAC6] hover:text-white'
                          }`}
                        >
                          Step {idx + 1}
                        </button>
                      ))}
                    </div>

                    <p className="text-xs font-bold text-[#F7ECEF]">
                      {currentExercise.title}
                    </p>
                    <p className="text-xs leading-relaxed text-[#D4BAC6]">
                      {currentExercise.cue}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
