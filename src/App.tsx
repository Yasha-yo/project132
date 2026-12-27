import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, User as UserIcon, X } from 'lucide-react';
import { ATTRIBUTION } from 'open-anatomy-3d';
import { GiantAnimatedSpineBackground } from './components/GiantAnimatedSpineBackground';
import { InteractiveAnatomyViewer } from './components/InteractiveAnatomyViewer';
import { QuickIntakeWidget } from './components/QuickIntakeWidget';
import { PosturalFingerprintMethodWidgets } from './components/PosturalFingerprintMethodWidgets';
import { SpineNervesAndAuthorSection } from './components/SpineNervesAndAuthorSection';
import { ClientCabinetModal } from './components/ClientCabinetModal';
import { AdminDashboard } from './components/AdminDashboard';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { DIRECT_EMAILS } from './data/eliContent';
import {
  auth,
  logSessionVisitOnce,
  subscribeDirectClientSession,
  type DirectClientSession,
  type LeadFormat,
} from './firebase';

function isPrivateAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const cleanPath = window.location.pathname.replace(/\/+$/, '');
  return window.location.hash === '#admin' || cleanPath === '/admin';
}

export default function App() {
  // Client Auth state (Direct Email/Password + Google)
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [directSession, setDirectSession] =
    useState<DirectClientSession | null>(null);

  // Active View: Public Landing vs Private Admin Route (/admin or /#admin)
  const [activeView, setActiveView] = useState<'site' | 'admin'>(() =>
    isPrivateAdminRoute() ? 'admin' : 'site'
  );
  const [clientCabinetOpen, setClientCabinetOpen] = useState(false);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);
  const [cookieSettingsOpen, setCookieSettingsOpen] = useState(false);

  // Synchronized Multi-Select Symptom Selector + Full-Window 3D Skeleton & Muscles
  const [primaryAreaId, setPrimaryAreaId] = useState<string>('lower-back');
  const [selectedAreaIds, setSelectedAreaIds] = useState<string[]>([
    'lower-back',
  ]);
  const [activeFocusAreaId, setActiveFocusAreaId] = useState<string | null>(
    'lower-back'
  );
  const [intakeFormat, setIntakeFormat] = useState<LeadFormat>('online');
  const [directRequestSignal, setDirectRequestSignal] = useState(0);

  // Mobile Navigation state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const unsubDirect = subscribeDirectClientSession((sess) => {
      setDirectSession(sess);
    });
    return unsubDirect;
  }, []);

  // Subscribe to Firebase Google Auth for Client Cabinet & consent-aware session visit telemetry
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      void logSessionVisitOnce(nextUser);
    });
    return unsub;
  }, []);

  // Sync URL hash / popstate for private /admin or /#admin access
  useEffect(() => {
    const syncRoute = () => {
      setActiveView(isPrivateAdminRoute() ? 'admin' : 'site');
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const closeAdminView = () => {
    setActiveView('site');
    const cleanPath = window.location.pathname.replace(/\/+$/, '');
    const targetUrl = cleanPath === '/admin' ? '/' : window.location.pathname;
    window.history.replaceState(null, '', targetUrl);
  };

  const scrollToQuickWidget = () => {
    const el = document.getElementById('quick-help');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Unified multi-select toggle shared between Left Button Window and Right 3D Skeleton
  const handleToggleArea = useCallback((areaId: string) => {
    setSelectedAreaIds((prev) => {
      if (prev.includes(areaId)) {
        const next = prev.filter((id) => id !== areaId);
        if (next.length > 0) {
          const last = next[next.length - 1];
          setPrimaryAreaId(last);
          setActiveFocusAreaId(last);
        } else {
          setActiveFocusAreaId(null);
        }
        return next;
      }
      const next = [...prev, areaId].slice(0, 8);
      setPrimaryAreaId(areaId);
      setActiveFocusAreaId(areaId);
      return next;
    });
  }, []);

  const handleSelectFocusArea = useCallback((areaId: string) => {
    setPrimaryAreaId(areaId);
    setActiveFocusAreaId(areaId);
    setSelectedAreaIds((prev) =>
      prev.includes(areaId) ? prev : [...prev, areaId].slice(0, 8)
    );
  }, []);

  const handleRequestPosturalFingerprint = useCallback(() => {
    setIntakeFormat('online');
    setDirectRequestSignal((n) => n + 1);
    scrollToQuickWidget();
  }, []);

  const handleSelectAreasFromSpine = useCallback((areaIds: string[]) => {
    const clean = Array.from(new Set(areaIds)).slice(0, 8);
    if (clean.length > 0) {
      setSelectedAreaIds(clean);
      setPrimaryAreaId(clean[0]);
      setActiveFocusAreaId(clean[0]);
    }
    scrollToQuickWidget();
  }, []);

  const isClientSignedIn = Boolean(directSession || user);

  if (activeView === 'admin') {
    return <AdminDashboard onBackToSite={closeAdminView} />;
  }

  return (
    <div className="relative min-h-screen bg-[#240B1F] text-[#F7ECEF]">
      {/* GIANT ANIMATED 3D LIBRARY SPINE BACKGROUND */}
      <GiantAnimatedSpineBackground />

      {/* TOP NAVIGATION BAR — Clean Public Navigation with Brand Logo */}
      <header className="sticky top-0 z-40 border-b border-[#F7ECEF]/12 bg-[#2B0E24]/95 shadow-xl backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-4 sm:h-[74px] sm:px-8">
          {/* Zone 1: Official Brand Logo (2 - лого) */}
          <a
            href="#"
            aria-label="Eli Z. Goetter Neuromuscular"
            className="group flex shrink-0 items-center gap-2.5"
          >
            <div className="h-13 w-24 overflow-hidden rounded-xl border border-[#F7ECEF]/14 bg-[#1E0A16] shadow-md transition-colors group-hover:border-[#F2798F]/45 sm:h-15 sm:w-28">
              <img
                src="/assets/aistudio/image_6a249931.png"
                alt="Eli Z. Goetter — Neuromuscular"
                className="h-full w-full scale-[1.36] object-contain"
              />
            </div>
          </a>

          {/* Zone 2: Concise single-line public links */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm text-[#EAD7DF] lg:flex"
          >
            <a
              href="#quick-help"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-white"
            >
              Symptom Check
            </a>
            <a
              href="#how-it-works"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-white"
            >
              How It Works
            </a>
            <a
              href="#about"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-white"
            >
              Spinal Conditions
            </a>
          </nav>

          {/* Zone 3: 1 primary action — Client Personal Cabinet */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setClientCabinetOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D9384A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#c52f40] sm:px-4 sm:py-2 sm:text-sm"
            >
              <UserIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{isClientSignedIn ? 'My Cabinet' : 'Client Sign In'}</span>
            </button>
            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="rounded-lg border border-[#F7ECEF]/20 bg-[#2A0E23] p-2 text-[#F7ECEF] lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="border-t border-[#F7ECEF]/12 bg-[#2B0E24] px-4 py-3.5 lg:hidden"
            >
              <div className="flex flex-col gap-2.5 text-sm text-[#EAD7DF]">
                <a
                  href="#quick-help"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1 hover:text-white"
                >
                  Symptom Check
                </a>
                <a
                  href="#how-it-works"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1 hover:text-white"
                >
                  From Your Concern to Personal Plan
                </a>
                <a
                  href="#about"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1 hover:text-white"
                >
                  Spinal Conditions &amp; About Eli
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setClientCabinetOpen(true);
                  }}
                  className="py-1 text-left text-[#F2798F]"
                >
                  {isClientSignedIn
                    ? 'My Posture Progress Cabinet'
                    : 'Client Registration / Sign In'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="relative z-10">
        {/* SECTION 1: CLEAN HERO + SYMPTOM BUTTON WINDOW (LEFT) & PURE 3D SKELETON + MUSCLES WINDOW (RIGHT) */}
        <section
          id="quick-help"
          className="relative scroll-mt-16 overflow-hidden border-b border-[#F7ECEF]/10 bg-gradient-to-b from-[#3B1532]/52 via-[#311129]/40 to-[#240B1F]/35"
        >
          <div className="relative z-10 mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-12">
            <div className="max-w-3xl">
              <h1 className="text-balance text-2xl font-bold leading-[1.1] tracking-tight text-[#F7ECEF] drop-shadow-md sm:text-4xl lg:text-5xl">
                Your body is unique. Your care should be too.
              </h1>
              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#EAD7DF] sm:text-base">
                Personal neuromuscular therapy and online posture
                guidance—strictly one-on-one and confidential.
              </p>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:mt-6 sm:gap-5 lg:grid-cols-12 lg:items-stretch">
              <div className="lg:col-span-7">
                <QuickIntakeWidget
                  user={user}
                  directSession={directSession}
                  selectedAreaIds={selectedAreaIds}
                  primaryAreaId={primaryAreaId}
                  onToggleArea={handleToggleArea}
                  format={intakeFormat}
                  onFormatChange={setIntakeFormat}
                  onOpenClientCabinet={() => setClientCabinetOpen(true)}
                  onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
                  directRequestSignal={directRequestSignal}
                />
              </div>

              <div className="lg:col-span-5">
                <InteractiveAnatomyViewer
                  selectedAreaIds={selectedAreaIds}
                  activeFocusAreaId={activeFocusAreaId}
                  onToggleArea={handleToggleArea}
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: CONNECTED 3-STAGE NARRATIVE "FROM YOUR CONCERN TO YOUR PERSONAL PLAN." */}
        <PosturalFingerprintMethodWidgets
          selectedAreaIds={selectedAreaIds}
          primaryAreaId={primaryAreaId}
          onToggleArea={handleToggleArea}
          onSelectFocusArea={handleSelectFocusArea}
          onRequestPosturalFingerprint={handleRequestPosturalFingerprint}
        />

        {/* SECTION 3: 4 ANIMATED OFFICIAL SPINAL CONDITIONS (LEFT) + COMPACT AUTHOR BLOCK (RIGHT) */}
        <SpineNervesAndAuthorSection
          onSelectAreasInHero={handleSelectAreasFromSpine}
        />
      </main>

      {/* QUIET PRODUCTION FOOTER — With Official Brand Logo */}
      <footer className="relative z-10 border-t border-[#F7ECEF]/12 bg-[#1B0717]/94 py-7 text-xs text-[#D4BAC6]">
        <div className="mx-auto max-w-6xl space-y-3.5 px-4 sm:px-8">
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center">
            <div className="h-16 w-28 shrink-0 overflow-hidden rounded-xl border border-[#F7ECEF]/14 bg-[#1E0A16] shadow-md">
              <img
                src="/assets/aistudio/image_6a249931.png"
                alt="Eli Z. Goetter — Neuromuscular"
                className="h-full w-full scale-[1.36] object-contain"
              />
            </div>
            <div>
              <p className="font-semibold text-[#F7ECEF]">
                Eli Z. Goetter &mdash; Personalized Neuromuscular Therapy &amp;
                Online Posture Assessment
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[#D4BAC6]">
                <span>{DIRECT_EMAILS[0]}</span>
                <span aria-hidden="true">&middot;</span>
                <span>{DIRECT_EMAILS[1]}</span>
                <span aria-hidden="true">&middot;</span>
                <button
                  type="button"
                  onClick={() => setClientCabinetOpen(true)}
                  className="underline hover:text-white"
                >
                  Client Cabinet
                </button>
                <span aria-hidden="true">&middot;</span>
                <button
                  type="button"
                  onClick={() => setPrivacyPolicyOpen(true)}
                  className="underline hover:text-white"
                >
                  Privacy Policy
                </button>
                <span aria-hidden="true">&middot;</span>
                <button
                  type="button"
                  onClick={() => setCookieSettingsOpen(true)}
                  className="underline hover:text-white"
                >
                  Cookie Settings
                </button>
              </p>
            </div>
          </div>

          <p className="leading-relaxed opacity-85">
            Important Notice: Postural assessment, neuromuscular therapy, and
            corrective exercise guidance are educational and restorative
            services—not a medical diagnosis, medical treatment, or guarantee of
            pain elimination. If you have pain or an injury, see a doctor first.
          </p>

          <p className="leading-relaxed opacity-65">{ATTRIBUTION}</p>
        </div>
      </footer>

      {/* Client Personal Posture Progress Cabinet Modal */}
      <ClientCabinetModal
        open={clientCabinetOpen}
        onClose={() => setClientCabinetOpen(false)}
        user={user}
        directSession={directSession}
        authReady={authReady}
        onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
        onStartNewInquiry={scrollToQuickWidget}
      />

      {/* Privacy & Personal Data Protection Modal */}
      <PrivacyPolicyModal
        open={privacyPolicyOpen}
        onClose={() => setPrivacyPolicyOpen(false)}
        onOpenCookieSettings={() => setCookieSettingsOpen(true)}
      />

      {/* Cookie & Analytics Consent Banner */}
      <CookieConsentBanner
        forceOpen={cookieSettingsOpen}
        onCloseForceOpen={() => setCookieSettingsOpen(false)}
        onOpenPrivacyPolicy={() => setPrivacyPolicyOpen(true)}
      />
    </div>
  );
}
