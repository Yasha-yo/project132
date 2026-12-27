import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { BODY_CONCERN_AREAS } from '../data/eliContent';
import {
  buildPersonalizedRecommendation,
  PAIN_DURATION_OPTIONS,
  PAIN_TRIGGER_OPTIONS,
  PAIN_TYPE_OPTIONS,
} from '../data/painRecommendations';
import {
  logRecommendationGeneratedOnce,
  submitLeadInquiry,
  type DirectClientSession,
  type LeadFormat,
  type PainDuration,
  type PainTrigger,
  type PainType,
} from '../firebase';

export type WidgetMode =
  | 'choose_path'
  | 'direct_contact'
  | 'guided_program'
  | 'submitted';

interface QuickIntakeWidgetProps {
  user: User | null;
  directSession?: DirectClientSession | null;
  selectedAreaIds: string[];
  primaryAreaId: string;
  onToggleArea: (areaId: string) => void;
  format: LeadFormat;
  onFormatChange: (fmt: LeadFormat) => void;
  onOpenClientCabinet: () => void;
  onOpenPrivacyPolicy: () => void;
  directRequestSignal?: number;
}

export const QuickIntakeWidget: React.FC<QuickIntakeWidgetProps> = ({
  user,
  directSession = null,
  selectedAreaIds,
  primaryAreaId,
  onToggleArea,
  format,
  onFormatChange,
  onOpenClientCabinet,
  onOpenPrivacyPolicy,
  directRequestSignal = 0,
}) => {
  const [mode, setMode] = useState<WidgetMode>('choose_path');

  // Guided Pain Profiler answers
  const [painType, setPainType] = useState<PainType>('stiffness');
  const [painTrigger, setPainTrigger] = useState<PainTrigger>('desk_work');
  const [painDuration, setPainDuration] = useState<PainDuration>('months_years');
  const [showRecommendations, setShowRecommendations] = useState(false);

  // Contact form fields & explicit personal data consent
  const [clientName, setClientName] = useState(
    directSession?.displayName || user?.displayName || ''
  );
  const [contactValue, setContactValue] = useState(
    directSession?.email || user?.email || ''
  );
  const [clientNote, setClientNote] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  React.useEffect(() => {
    const knownName = directSession?.displayName || user?.displayName || '';
    const knownEmail = directSession?.email || user?.email || '';
    if (knownName && !clientName) setClientName(knownName);
    if (knownEmail && !contactValue) setContactValue(knownEmail);
  }, [user, directSession, clientName, contactValue]);

  React.useEffect(() => {
    if (directRequestSignal > 0) {
      setMode('direct_contact');
      setFormError(null);
      setClientNote((prev) =>
        prev.trim().length > 0
          ? prev
          : 'I would like to request my personal Postural Fingerprint assessment.'
      );
    }
  }, [directRequestSignal]);

  const activeArea = useMemo(
    () =>
      BODY_CONCERN_AREAS.find((a) => a.id === primaryAreaId) ||
      BODY_CONCERN_AREAS.find((a) => selectedAreaIds.includes(a.id)) ||
      BODY_CONCERN_AREAS[4],
    [primaryAreaId, selectedAreaIds]
  );

  const generatedRec = useMemo(
    () =>
      buildPersonalizedRecommendation({
        primaryAreaId: activeArea.id,
        selectedAreaIds:
          selectedAreaIds.length > 0 ? selectedAreaIds : [activeArea.id],
        painType,
        painTrigger,
        painDuration,
      }),
    [activeArea.id, selectedAreaIds, painType, painTrigger, painDuration]
  );

  const handleGenerateRecommendations = () => {
    setShowRecommendations(true);
    void logRecommendationGeneratedOnce(activeArea.id, user);
  };

  const validateContact = (): boolean => {
    if (clientName.trim().length < 1) {
      setFormError('Enter your name.');
      return false;
    }
    if (contactValue.trim().length < 3) {
      setFormError('Enter your email, phone, or WhatsApp.');
      return false;
    }
    if (!privacyAccepted) {
      setFormError('Please confirm consent to process your contact details.');
      return false;
    }
    setFormError(null);
    return true;
  };

  const handleSubmit = async (pathType: 'direct' | 'guided') => {
    if (!validateContact()) return;
    setIsSubmitting(true);
    setFormError(null);
    try {
      await submitLeadInquiry({
        user,
        pathType,
        primaryArea: activeArea.id,
        areas: selectedAreaIds.length > 0 ? selectedAreaIds : [activeArea.id],
        format,
        clientName,
        contactValue,
        location: '',
        painType: pathType === 'guided' ? painType : 'unspecified',
        painTrigger: pathType === 'guided' ? painTrigger : 'unspecified',
        painDuration: pathType === 'guided' ? painDuration : 'unspecified',
        clientNote,
        recommendationSummary:
          pathType === 'guided' ? generatedRec.summaryForRecord : '',
      });
      setMode('submitted');
    } catch {
      setFormError('Could not send request. Please check your details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="eli-card-elevated flex h-full flex-col justify-between rounded-2xl border border-[#F7ECEF]/16 bg-[#36132E]/93 p-5 sm:p-6">
      <AnimatePresence mode="wait" initial={false}>
        {/* SCREEN 1: ONLY CLEAN AREA BUTTONS + 2 BOTTOM ACTION BUTTONS */}
        {mode === 'choose_path' && (
          <motion.div
            key="choose_path"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="flex h-full flex-col justify-between gap-5"
          >
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[#F7ECEF] sm:text-2xl">
                What’s bothering you today?
              </h2>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-2">
                {BODY_CONCERN_AREAS.map((area) => {
                  const isSelected = selectedAreaIds.includes(area.id);
                  return (
                    <button
                      key={area.id}
                      type="button"
                      onClick={() => {
                        onToggleArea(area.id);
                        setFormError(null);
                      }}
                      className={`flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors sm:min-h-[50px] sm:px-4 sm:text-sm ${
                        isSelected
                          ? 'border-[#E63B51] bg-[#D9384A] text-white'
                          : 'border-[#F7ECEF]/14 bg-[#240B1F] text-[#EAD7DF] hover:border-[#F2798F]/60'
                      }`}
                    >
                      <span className="truncate">{area.shortLabel}</span>
                      {isSelected && <Check className="h-4 w-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom 2 Clean Action Buttons — No verbose subtexts */}
            <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setMode('direct_contact');
                  setFormError(null);
                }}
                className="flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#D9384A] px-4 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#c52f40] sm:text-sm"
              >
                <span>Contact Specialist Directly</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('guided_program');
                  setShowRecommendations(false);
                  setFormError(null);
                }}
                className="flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#F7ECEF]/22 bg-[#250C20] px-4 py-3 text-xs font-semibold text-[#F7ECEF] transition-colors hover:border-[#F2798F] sm:text-sm"
              >
                <span>Describe Pain &amp; Get Recommendations</span>
              </button>
            </div>
          </motion.div>
        )}

        {/* SCREEN 2: COMPACT DIRECT CONTACT FORM */}
        {mode === 'direct_contact' && (
          <motion.div
            key="direct_contact"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="flex h-full flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMode('choose_path')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4BAC6] hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back</span>
                </button>
                <span className="truncate text-xs font-semibold text-[#F2798F]">
                  {selectedAreaIds
                    .map(
                      (id) =>
                        BODY_CONCERN_AREAS.find((a) => a.id === id)?.shortLabel
                    )
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </div>

              <h3 className="mt-3 text-lg font-bold text-[#F7ECEF]">
                Contact Specialist Directly
              </h3>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  maxLength={100}
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Your Name *"
                  className="w-full rounded-xl border border-[#F7ECEF]/20 bg-[#1F091A] px-3.5 py-2.5 text-sm text-[#F7ECEF] placeholder-[#D4BAC6]/65 focus:border-[#F2798F] focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={160}
                  value={contactValue}
                  onChange={(e) => setContactValue(e.target.value)}
                  placeholder="Email, Phone, or WhatsApp *"
                  className="w-full rounded-xl border border-[#F7ECEF]/20 bg-[#1F091A] px-3.5 py-2.5 text-sm text-[#F7ECEF] placeholder-[#D4BAC6]/65 focus:border-[#F2798F] focus:outline-none"
                />
              </div>

              <div className="mt-2.5 flex rounded-xl border border-[#F7ECEF]/15 bg-[#1F091A] p-1">
                {(
                  [
                    { id: 'online', label: 'Online' },
                    { id: 'in-person', label: 'In-Person' },
                    { id: 'unsure', label: 'Not Sure' },
                  ] as { id: LeadFormat; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onFormatChange(opt.id)}
                    className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      format === opt.id
                        ? 'bg-[#D9384A] text-white'
                        : 'text-[#D4BAC6] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                maxLength={1500}
                value={clientNote}
                onChange={(e) => setClientNote(e.target.value)}
                placeholder="Briefly describe what bothers you (optional)..."
                className="mt-2.5 w-full rounded-xl border border-[#F7ECEF]/20 bg-[#1F091A] px-3.5 py-2.5 text-sm text-[#F7ECEF] placeholder-[#D4BAC6]/65 focus:border-[#F2798F] focus:outline-none"
              />

              <label className="mt-2.5 flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-[#D4BAC6]">
                <input
                  type="checkbox"
                  checked={privacyAccepted}
                  onChange={(e) => {
                    setPrivacyAccepted(e.target.checked);
                    if (e.target.checked) setFormError(null);
                  }}
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#D9384A]"
                />
                <span>
                  I consent to confidential processing of my contact and posture
                  inquiry under the{' '}
                  <button
                    type="button"
                    onClick={onOpenPrivacyPolicy}
                    className="font-semibold text-[#F7ECEF] underline hover:text-[#F2798F]"
                  >
                    Privacy &amp; Personal Data Policy
                  </button>
                  .
                </span>
              </label>

              {formError && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#FF8A9B]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{formError}</span>
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit('direct')}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9384A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#c52f40] disabled:opacity-60"
            >
              <span>{isSubmitting ? 'Sending...' : 'Send Request'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.div>
        )}

        {/* SCREEN 3: COMPACT GUIDED PAIN PROFILER & RECOMMENDATIONS */}
        {mode === 'guided_program' && (
          <motion.div
            key="guided_program"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="flex h-full flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  showRecommendations
                    ? setShowRecommendations(false)
                    : setMode('choose_path')
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4BAC6] hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{showRecommendations ? 'Back to options' : 'Back'}</span>
              </button>
              <span className="truncate text-xs font-semibold text-[#F2798F]">
                {activeArea.shortLabel}
              </span>
            </div>

            {!showRecommendations ? (
              <>
                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-[#EAD7DF]">
                      Type of discomfort
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {PAIN_TYPE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPainType(opt.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            painType === opt.id
                              ? 'border-[#E63B51] bg-[#D9384A] text-white'
                              : 'border-[#F7ECEF]/14 bg-[#1F091A] text-[#EAD7DF] hover:border-[#F2798F]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#EAD7DF]">
                      When it bothers you most
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {PAIN_TRIGGER_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPainTrigger(opt.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            painTrigger === opt.id
                              ? 'border-[#E63B51] bg-[#D9384A] text-white'
                              : 'border-[#F7ECEF]/14 bg-[#1F091A] text-[#EAD7DF] hover:border-[#F2798F]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#EAD7DF]">
                      How long
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {PAIN_DURATION_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPainDuration(opt.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            painDuration === opt.id
                              ? 'border-[#E63B51] bg-[#D9384A] text-white'
                              : 'border-[#F7ECEF]/14 bg-[#1F091A] text-[#EAD7DF] hover:border-[#F2798F]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateRecommendations}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9384A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#c52f40]"
                >
                  <span>Get Recommendations</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </>
            ) : (
              <div className="space-y-2.5">
                {generatedRec.isAcuteMedicalNotice && (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-950/40 p-3 text-xs text-amber-100">
                    <strong>See a physician first:</strong> Sharp or radiating
                    pain requires medical evaluation before exercise.
                  </div>
                )}

                <div className="rounded-xl border border-[#F7ECEF]/14 bg-[#1F091A] p-3.5">
                  <p className="text-xs font-bold text-[#F2798F]">
                    {generatedRec.immediateResetTitle}
                  </p>
                  <ol className="mt-2 space-y-1 text-xs leading-relaxed text-[#EAD7DF]">
                    {generatedRec.immediateResetSteps.map((st, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-mono-num font-semibold text-[#F2798F]">
                          {idx + 1}.
                        </span>
                        <span>{st}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-2 border-t border-[#F7ECEF]/10 pt-2 text-xs text-[#D4BAC6]">
                    <strong className="text-[#F7ECEF]">Avoid:</strong>{' '}
                    {generatedRec.whatToStopForcing}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    maxLength={100}
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Your Name *"
                    className="w-full rounded-xl border border-[#F7ECEF]/20 bg-[#1F091A] px-3 py-2 text-xs text-[#F7ECEF] placeholder-[#D4BAC6]/65 focus:border-[#F2798F] focus:outline-none sm:text-sm"
                  />
                  <input
                    type="text"
                    maxLength={160}
                    value={contactValue}
                    onChange={(e) => setContactValue(e.target.value)}
                    placeholder="Email, Phone, or WhatsApp *"
                    className="w-full rounded-xl border border-[#F7ECEF]/20 bg-[#1F091A] px-3 py-2 text-xs text-[#F7ECEF] placeholder-[#D4BAC6]/65 focus:border-[#F2798F] focus:outline-none sm:text-sm"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-[#D4BAC6]">
                  <input
                    type="checkbox"
                    checked={privacyAccepted}
                    onChange={(e) => {
                      setPrivacyAccepted(e.target.checked);
                      if (e.target.checked) setFormError(null);
                    }}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#D9384A]"
                  />
                  <span>
                    I agree to confidential processing of my posture profile per
                    the{' '}
                    <button
                      type="button"
                      onClick={onOpenPrivacyPolicy}
                      className="font-semibold text-[#F7ECEF] underline hover:text-[#F2798F]"
                    >
                      Privacy Policy
                    </button>
                    .
                  </span>
                </label>

                {formError && (
                  <p className="text-xs font-medium text-[#FF8A9B]">
                    {formError}
                  </p>
                )}

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSubmit('guided')}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9384A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#c52f40] disabled:opacity-60 sm:text-sm"
                >
                  <span>
                    {isSubmitting
                      ? 'Sending...'
                      : 'Send Profile & Contact Specialist'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </motion.div>
        )}

        {/* SCREEN 4: CLEAN CONFIRMATION + INVITE TO CLIENT CABINET */}
        {mode === 'submitted' && (
          <motion.div
            key="submitted"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="flex h-full flex-col justify-center gap-4 py-4"
          >
            <div className="flex items-center gap-2 text-emerald-300">
              <Check className="h-5 w-5 shrink-0" />
              <h3 className="text-lg font-bold text-[#F7ECEF]">
                Request received
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-[#EAD7DF]">
              Thank you, <strong>{clientName}</strong>. Eli will contact you at{' '}
              <strong>{contactValue}</strong>. You can also open your Personal
              Cabinet to track posture alignment progress and view replies.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={onOpenClientCabinet}
                className="rounded-xl bg-[#D9384A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#c52f40]"
              >
                {user || directSession
                  ? 'Open My Progress Cabinet'
                  : 'Register / Open My Cabinet'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRecommendations(false);
                  setClientNote('');
                  setMode('choose_path');
                }}
                className="rounded-xl border border-[#F7ECEF]/18 px-4 py-2.5 text-xs font-semibold text-[#EAD7DF] hover:text-white"
              >
                Done
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
