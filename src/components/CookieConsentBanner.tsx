import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import {
  auth,
  getCookieConsent,
  logSessionVisitOnce,
  saveCookieConsent,
} from '../firebase';

interface CookieConsentBannerProps {
  forceOpen: boolean;
  onCloseForceOpen: () => void;
  onOpenPrivacyPolicy: () => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  forceOpen,
  onCloseForceOpen,
  onOpenPrivacyPolicy,
}) => {
  const [visible, setVisible] = useState<boolean>(() => {
    return !getCookieConsent().decided;
  });
  const [customizing, setCustomizing] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState<boolean>(() => {
    return getCookieConsent().analytics;
  });

  useEffect(() => {
    if (forceOpen) {
      setAnalyticsEnabled(getCookieConsent().analytics);
      setVisible(true);
    }
  }, [forceOpen]);

  const handleAcceptAll = () => {
    saveCookieConsent(true);
    setAnalyticsEnabled(true);
    setCustomizing(false);
    setVisible(false);
    onCloseForceOpen();
    void logSessionVisitOnce(auth.currentUser);
  };

  const handleEssentialOnly = () => {
    saveCookieConsent(false);
    setAnalyticsEnabled(false);
    setCustomizing(false);
    setVisible(false);
    onCloseForceOpen();
  };

  const handleSaveCustom = () => {
    saveCookieConsent(analyticsEnabled);
    setCustomizing(false);
    setVisible(false);
    onCloseForceOpen();
    if (analyticsEnabled) {
      void logSessionVisitOnce(auth.currentUser);
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          aria-label="Cookie and personal data consent"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-x-0 bottom-0 z-50 border-t border-[#F7ECEF]/16 bg-[#20091B]/98 px-4 py-3 shadow-2xl sm:px-6"
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#EAD7DF]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F2798F]" />
                <p>
                  We use essential storage for secure Google client sign-in and
                  optional anonymous session analytics to improve posture tools.
                  No advertising trackers are used. Read our{' '}
                  <button
                    type="button"
                    onClick={onOpenPrivacyPolicy}
                    className="font-semibold text-[#F7ECEF] underline hover:text-[#F2798F]"
                  >
                    Privacy &amp; Personal Data Policy
                  </button>
                  .
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomizing((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#F7ECEF]/18 bg-[#2E1027] px-3 py-1.5 text-xs font-semibold text-[#EAD7DF] transition-colors hover:border-[#F2798F] hover:text-white"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#F2798F]" />
                  <span>Preferences</span>
                </button>
                <button
                  type="button"
                  onClick={handleEssentialOnly}
                  className="whitespace-nowrap rounded-lg border border-[#F7ECEF]/18 bg-[#2E1027] px-3 py-1.5 text-xs font-semibold text-[#F7ECEF] transition-colors hover:border-[#F2798F]"
                >
                  Essential Only
                </button>
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="whitespace-nowrap rounded-lg bg-[#D9384A] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#c52f40]"
                >
                  Accept All
                </button>
                {forceOpen && (
                  <button
                    type="button"
                    aria-label="Close cookie preferences"
                    onClick={() => {
                      setVisible(false);
                      onCloseForceOpen();
                    }}
                    className="rounded-lg p-1 text-[#D4BAC6] hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {customizing && (
              <div className="mt-3 flex flex-col gap-2.5 border-t border-[#F7ECEF]/12 pt-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-5">
                  <label className="inline-flex items-center gap-2 text-[#D4BAC6]">
                    <input
                      type="checkbox"
                      checked
                      disabled
                      className="h-3.5 w-3.5 accent-[#D9384A]"
                    />
                    <span>
                      <strong className="text-[#F7ECEF]">Essential</strong>{' '}
                      (Authentication, security &amp; consent state)
                    </span>
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-[#EAD7DF]">
                    <input
                      type="checkbox"
                      checked={analyticsEnabled}
                      onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#D9384A]"
                    />
                    <span>
                      <strong className="text-[#F7ECEF]">
                        Anonymous Visit Statistics
                      </strong>{' '}
                      (Aggregated symptom &amp; spine viewer counts)
                    </span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="self-start whitespace-nowrap rounded-lg bg-[#D9384A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#c52f40] sm:self-auto"
                >
                  Save Preferences
                </button>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
