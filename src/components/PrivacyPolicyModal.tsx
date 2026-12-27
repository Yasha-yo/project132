import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { DIRECT_EMAILS } from '../data/eliContent';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
  onOpenCookieSettings: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  open,
  onClose,
  onOpenCookieSettings,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Privacy Policy and Personal Data Processing Terms"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18 }}
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#F7ECEF]/18 bg-[#280D22] text-[#F7ECEF] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#F7ECEF]/12 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-[#F2798F]" />
                <div>
                  <h2 className="text-base font-bold sm:text-lg">
                    Privacy Policy &amp; Personal Data Protection
                  </h2>
                  <p className="text-xs text-[#D4BAC6]">
                    GDPR / CCPA Compliant Notice &middot; Eli Z. Goetter Private
                    Practice
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close privacy policy"
                onClick={onClose}
                className="rounded-lg border border-[#F7ECEF]/15 bg-[#1C0818] p-1.5 text-[#EAD7DF] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-[#EAD7DF] sm:text-sm">
              <section className="space-y-1.5">
                <h3 className="font-bold text-[#F7ECEF]">
                  1. Data Controller &amp; Confidentiality Commitment
                </h3>
                <p>
                  Personal data submitted on this website is processed strictly
                  for one-on-one postural assessment, neuromuscular consultation
                  scheduling, and client alignment tracking by{' '}
                  <strong>Eli Z. Goetter</strong> ({DIRECT_EMAILS[0]} /{' '}
                  {DIRECT_EMAILS[1]}). Client identities, posture records, and
                  messages are never sold, shared with advertising networks, or
                  used for third-party marketing.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-[#F7ECEF]">
                  2. Categories of Personal Data Processed
                </h3>
                <ul className="list-disc space-y-1 pl-5">
                  <li>
                    <strong>Consultation Inquiries:</strong> Your name, contact
                    channel (email, phone, or WhatsApp), selected areas of
                    discomfort, and optional movement notes submitted with your
                    explicit consent.
                  </li>
                  <li>
                    <strong>Personal Progress Cabinet (Google Sign-In):</strong>{' '}
                    Verified Google account identifier, display name, email,
                    postural alignment scores/angles sent by Eli, and voluntary
                    daily exercise check-ins.
                  </li>
                  <li>
                    <strong>Optional Session Statistics:</strong> Non-identifying
                    browser tab session counts, device viewport category
                    (desktop/tablet/mobile), and aggregate spine condition views
                    (disabled immediately if you select{' '}
                    <em>Essential Only</em>).
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-[#F7ECEF]">
                  3. Cookies &amp; Browser Storage
                </h3>
                <p>
                  We use strictly necessary browser storage to remember your
                  cookie choice (<code className="font-mono-num">eli_cookie_consent_v1</code>)
                  and maintain your authenticated Google client session. No
                  cross-site tracking pixels or third-party ad cookies are
                  installed.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-bold text-[#F7ECEF]">
                  4. Your Data Rights (Access, Portability &amp; Erasure)
                </h3>
                <p>
                  You have the right to inspect, export, rectify, or permanently
                  erase your personal data at any time:
                </p>
                <ul className="list-disc space-y-1 pl-5">
                  <li>
                    <strong>Self-Service Export &amp; Deletion:</strong> Sign in
                    to <strong>My Cabinet &rarr; Privacy &amp; Data</strong> to
                    download a complete JSON copy of your records or permanently
                    delete your account and posture history in one click.
                  </li>
                  <li>
                    <strong>Direct Email Request:</strong> Guest inquiry
                    submitters may email {DIRECT_EMAILS[0]} to request immediate
                    deletion of any contact inquiry.
                  </li>
                </ul>
              </section>

              <section className="rounded-xl border border-[#F7ECEF]/14 bg-[#1C0818] p-3.5 text-xs text-[#D4BAC6]">
                <div className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#F2798F]" />
                  <p>
                    <strong className="text-[#F7ECEF]">
                      Educational &amp; Non-Medical Scope:
                    </strong>{' '}
                    Postural mapping, neuromuscular therapy, and spinal anatomy
                    animations on this site are educational and restorative
                    services—not medical diagnosis or medical treatment. Consult
                    a licensed physician for acute pain, trauma, or neurological
                    symptoms.
                  </p>
                </div>
              </section>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F7ECEF]/12 bg-[#200A1B] px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCookieSettings();
                }}
                className="rounded-lg border border-[#F7ECEF]/18 bg-[#2E1027] px-3.5 py-2 text-xs font-semibold text-[#EAD7DF] hover:border-[#F2798F] hover:text-white"
              >
                Manage Cookie Preferences
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-[#D9384A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c52f40]"
              >
                Close
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
