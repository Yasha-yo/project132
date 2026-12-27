import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertCircle,
  Check,
  Download,
  LogOut,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { BODY_CONCERN_AREAS } from '../data/eliContent';
import {
  deleteClientPersonalData,
  exportClientPersonalDataJson,
  loginClientWithEmail,
  registerClientWithEmail,
  sendClientPortalReply,
  signInWithGoogle,
  signOutUser,
  submitClientSelfCheckIn,
  syncClientCabinet,
  type CarePhase,
  type ClientProfileSummary,
  type DirectClientSession,
  type PortalLeadRecord,
  type PostureProgressSnapshot,
} from '../firebase';

interface ClientCabinetModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  directSession: DirectClientSession | null;
  authReady: boolean;
  onOpenPrivacyPolicy: () => void;
  onStartNewInquiry: () => void;
}

type CabinetTab = 'progress' | 'checkin' | 'messages' | 'privacy';

const PHASE_LABELS: Record<CarePhase, string> = {
  assessment: 'Phase 1 · Postural Assessment',
  decompression: 'Phase 2 · Muscular Decompression',
  joint_stacking: 'Phase 3 · Joint Stacking',
  maintenance: 'Phase 4 · Autonomous Balance',
};

function formatShortDate(iso: string): string {
  if (!iso) return 'Recent';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export const ClientCabinetModal: React.FC<ClientCabinetModalProps> = ({
  open,
  onClose,
  user,
  directSession,
  authReady,
  onOpenPrivacyPolicy,
  onStartNewInquiry,
}) => {
  const [activeTab, setActiveTab] = useState<CabinetTab>('progress');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(true);

  // Direct Email & Password auth form state
  const [authFormMode, setAuthFormMode] = useState<'register' | 'login'>(
    'register'
  );
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  // Synced Cabinet Data
  const [profile, setProfile] = useState<ClientProfileSummary | null>(null);
  const [progressList, setProgressList] = useState<PostureProgressSnapshot[]>(
    []
  );
  const [leads, setLeads] = useState<PortalLeadRecord[]>([]);

  const isSignedIn = Boolean(directSession || user);
  const activeDisplayName =
    profile?.displayName ||
    directSession?.displayName ||
    user?.displayName ||
    'Client';
  const activeEmail =
    profile?.email || directSession?.email || user?.email || '';
  const activeUid = directSession?.uid || user?.uid || 'client';

  // Exercise checklist state
  const [checkedExercises, setCheckedExercises] = useState<
    Record<number, boolean>
  >({});

  // Daily Check-in & Goal state
  const [painInput, setPainInput] = useState<number>(3);
  const [checkInNote, setCheckInNote] = useState('');
  const [savingCheckIn, setSavingCheckIn] = useState(false);
  const [checkInSaved, setCheckInSaved] = useState(false);

  const [goalArea, setGoalArea] = useState('lower-back');
  const [goalText, setGoalText] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  // Messaging state
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Privacy deletion 2-step confirmation
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyPrivacy, setBusyPrivacy] = useState(false);

  const loadCabinet = useCallback(async (currentUser: User | null) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const synced = await syncClientCabinet(currentUser);
      setProfile(synced.profile);
      setProgressList(synced.progress);
      setLeads(synced.leads);
      setGoalArea(synced.profile.primaryConcern || 'lower-back');
      setGoalText(synced.profile.goalNote || '');
      if (synced.progress[0]) {
        setPainInput(synced.progress[0].painLevel);
      }
      if (synced.leads[0]) {
        setSelectedLeadId((prev) => prev || synced.leads[0].id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not load your personal cabinet.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && authReady && (user || directSession)) {
      void loadCabinet(user);
    }
  }, [open, authReady, user, directSession, loadCabinet]);

  const latestProgress = progressList[0] || null;
  const baselineProgress =
    progressList.length > 1 ? progressList[progressList.length - 1] : null;

  const scoreDelta =
    latestProgress && baselineProgress
      ? Math.round(
          (latestProgress.alignmentScore - baselineProgress.alignmentScore) * 10
        ) / 10
      : 0;

  // Chronological chart points (oldest -> newest)
  const chartPoints = useMemo(() => {
    const chron = progressList.slice(0, 12).reverse();
    if (chron.length === 0) return [];
    return chron.map((item, idx) => {
      const x =
        chron.length === 1
          ? 210
          : 28 + (idx / (chron.length - 1)) * 364;
      const yScore = 124 - (Math.min(100, Math.max(0, item.alignmentScore)) / 100) * 98;
      const yPain = 124 - (Math.min(10, Math.max(0, item.painLevel)) / 10) * 98;
      return {
        ...item,
        x,
        yScore,
        yPain,
      };
    });
  }, [progressList]);

  const scorePolyline = chartPoints
    .map((p) => `${p.x.toFixed(1)},${p.yScore.toFixed(1)}`)
    .join(' ');

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authFormMode === 'register' && !consentChecked) {
      setErrorMsg(
        'Please confirm personal data processing consent before registering.'
      );
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      if (authFormMode === 'register') {
        await registerClientWithEmail({
          displayName: nameInput.trim(),
          email: emailInput.trim(),
          password: passwordInput,
        });
      } else {
        await loginClientWithEmail({
          email: emailInput.trim(),
          password: passwordInput,
        });
      }
      setPasswordInput('');
      await loadCabinet(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    if (!consentChecked) {
      setErrorMsg(
        'Please confirm personal data processing consent before registering.'
      );
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      const signedUser = await signInWithGoogle();
      await loadCabinet(signedUser);
    } catch {
      setErrorMsg(
        'Google sign-in is unavailable on this host or was cancelled. Please use Email & Password above.'
      );
      setLoading(false);
    }
  };

  const handleSubmitCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) return;
    setSavingCheckIn(true);
    setErrorMsg(null);
    try {
      const completedCount = Object.values(checkedExercises).filter(Boolean).length;
      const nextProgress = await submitClientSelfCheckIn(user, {
        painLevel: painInput,
        completedExercisesCount: completedCount,
        summary:
          checkInNote.trim() ||
          `Completed ${completedCount} corrective exercise(s). Discomfort level ${painInput}/10.`,
        latestSnapshot: latestProgress || undefined,
      });
      setProgressList(nextProgress);
      setCheckInNote('');
      setCheckInSaved(true);
      setTimeout(() => setCheckInSaved(false), 2400);
      setActiveTab('progress');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not save daily check-in.'
      );
    } finally {
      setSavingCheckIn(false);
    }
  };

  const handleSaveGoal = async () => {
    if (!isSignedIn) return;
    setSavingGoal(true);
    setErrorMsg(null);
    try {
      const synced = await syncClientCabinet(user, {
        primaryConcern: goalArea,
        goalNote: goalText,
      });
      setProfile(synced.profile);
    } catch {
      setErrorMsg('Could not update posture goal.');
    } finally {
      setSavingGoal(false);
    }
  };

  const activeLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) || leads[0] || null,
    [leads, selectedLeadId]
  );

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !activeLead || !replyDraft.trim()) return;
    setSendingReply(true);
    setErrorMsg(null);
    try {
      const msg = await sendClientPortalReply(
        user,
        activeLead.id,
        replyDraft.trim()
      );
      setLeads((prev) =>
        prev.map((l) =>
          l.id === activeLead.id
            ? { ...l, messages: [...l.messages, msg] }
            : l
        )
      );
      setReplyDraft('');
    } catch {
      setErrorMsg('Could not send message.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleExportJson = async () => {
    if (!isSignedIn) return;
    setBusyPrivacy(true);
    try {
      const jsonStr = await exportClientPersonalDataJson(user);
      const blob = new Blob([jsonStr], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `eli-posture-data-${activeUid.slice(0, 8)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('Could not export personal data.');
    } finally {
      setBusyPrivacy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!isSignedIn) return;
    setBusyPrivacy(true);
    try {
      await deleteClientPersonalData(user);
      setProfile(null);
      setProgressList([]);
      setLeads([]);
      setConfirmDelete(false);
      onClose();
    } catch {
      setErrorMsg('Could not complete account erasure.');
    } finally {
      setBusyPrivacy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Client Personal Posture Progress Cabinet"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.18 }}
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#F7ECEF]/18 bg-[#280D22] text-[#F7ECEF] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#F7ECEF]/12 bg-[#32112B] px-5 py-3.5">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/image_7c2705ab.png"
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-lg border border-[#F7ECEF]/16 bg-[#1E0A16] object-cover"
                />
                <div>
                  <h2 className="text-base font-bold tracking-tight sm:text-lg">
                    {isSignedIn
                      ? 'Personal Posture & Alignment Cabinet'
                      : 'Client Registration & Personal Cabinet'}
                  </h2>
                  <p className="text-xs text-[#D4BAC6]">
                    {isSignedIn
                      ? `${activeDisplayName} · ${activeEmail}`
                      : 'Track your posture alignment scores, daily exercises, and specialist updates'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isSignedIn && (
                  <>
                    <button
                      type="button"
                      onClick={() => void loadCabinet(user)}
                      disabled={loading}
                      aria-label="Refresh cabinet data"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#F7ECEF]/16 bg-[#1E0819] px-2.5 py-1.5 text-xs font-semibold text-[#EAD7DF] hover:border-[#F2798F]"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          loading ? 'animate-spin' : ''
                        }`}
                      />
                      <span className="hidden sm:inline">Sync</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void signOutUser()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#F7ECEF]/16 bg-[#1E0819] px-2.5 py-1.5 text-xs font-semibold text-[#EAD7DF] hover:border-[#F2798F]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Sign Out</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-label="Close personal cabinet"
                  onClick={onClose}
                  className="rounded-lg border border-[#F7ECEF]/16 bg-[#1E0819] p-1.5 text-[#EAD7DF] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {errorMsg && (
                <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#FF8A9B]/40 bg-[#4A1228] px-3.5 py-2.5 text-xs text-[#FFD5DC]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {!authReady && !directSession ? (
                <div className="py-14 text-center text-sm text-[#D4BAC6]">
                  Checking session...
                </div>
              ) : !isSignedIn ? (
                /* DIRECT EMAIL & PASSWORD + OPTIONAL GOOGLE REGISTRATION / SIGN-IN */
                <div className="mx-auto max-w-lg space-y-4 py-2">
                  <div className="space-y-1.5">
                    <h3 className="text-xl font-bold text-[#F7ECEF]">
                      {authFormMode === 'register'
                        ? 'Create your private client cabinet'
                        : 'Sign in to your client cabinet'}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#EAD7DF] sm:text-sm">
                      Receive posture alignment updates directly from Eli, track
                      progress metrics, and follow your personal exercise
                      sequence.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3">
                      <TrendingUp className="h-4 w-4 text-[#F2798F]" />
                      <p className="mt-1.5 text-xs font-bold text-[#F7ECEF]">
                        Alignment Metrics
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#D4BAC6]">
                        Progress charts updated by Eli.
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3">
                      <Activity className="h-4 w-4 text-[#F2798F]" />
                      <p className="mt-1.5 text-xs font-bold text-[#F7ECEF]">
                        Daily Exercises
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#D4BAC6]">
                        Personal joint-stacking drills.
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3">
                      <MessageSquare className="h-4 w-4 text-[#F2798F]" />
                      <p className="mt-1.5 text-xs font-bold text-[#F7ECEF]">
                        Direct Replies
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#D4BAC6]">
                        Confidential two-way messages.
                      </p>
                    </div>
                  </div>

                  <div className="flex rounded-xl border border-[#F7ECEF]/14 bg-[#1C0818] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthFormMode('register');
                        setErrorMsg(null);
                      }}
                      className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        authFormMode === 'register'
                          ? 'bg-[#D9384A] text-white'
                          : 'text-[#D4BAC6] hover:text-white'
                      }`}
                    >
                      Create Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthFormMode('login');
                        setErrorMsg(null);
                      }}
                      className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        authFormMode === 'login'
                          ? 'bg-[#D9384A] text-white'
                          : 'text-[#D4BAC6] hover:text-white'
                      }`}
                    >
                      Sign In
                    </button>
                  </div>

                  <form
                    onSubmit={(e) => void handleEmailAuth(e)}
                    className="space-y-3"
                  >
                    {authFormMode === 'register' && (
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={nameInput}
                        onChange={(e) => setNameInput(e.target.value)}
                        placeholder="Your Name *"
                        className="w-full rounded-xl border border-[#F7ECEF]/20 bg-[#1D0818] px-3.5 py-2.5 text-sm text-[#F7ECEF] placeholder-[#D4BAC6]/60 focus:border-[#F2798F] focus:outline-none"
                      />
                    )}
                    <input
                      type="email"
                      required
                      maxLength={160}
                      autoComplete="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="Email Address *"
                      className="w-full rounded-xl border border-[#F7ECEF]/20 bg-[#1D0818] px-3.5 py-2.5 text-sm text-[#F7ECEF] placeholder-[#D4BAC6]/60 focus:border-[#F2798F] focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      maxLength={128}
                      autoComplete={
                        authFormMode === 'register'
                          ? 'new-password'
                          : 'current-password'
                      }
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Password (min. 6 characters) *"
                      className="w-full rounded-xl border border-[#F7ECEF]/20 bg-[#1D0818] px-3.5 py-2.5 text-sm text-[#F7ECEF] placeholder-[#D4BAC6]/60 focus:border-[#F2798F] focus:outline-none"
                    />

                    {authFormMode === 'register' && (
                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3 text-xs leading-relaxed text-[#EAD7DF]">
                        <input
                          type="checkbox"
                          checked={consentChecked}
                          onChange={(e) => setConsentChecked(e.target.checked)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[#D9384A]"
                        />
                        <span>
                          I agree to create a confidential client cabinet and
                          process my personal posture progress data in
                          accordance with the{' '}
                          <button
                            type="button"
                            onClick={onOpenPrivacyPolicy}
                            className="font-semibold text-white underline hover:text-[#F2798F]"
                          >
                            Privacy &amp; Personal Data Policy
                          </button>
                          .
                        </span>
                      </label>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9384A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c52f40] disabled:opacity-60"
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>
                        {loading
                          ? 'Signing in...'
                          : authFormMode === 'register'
                          ? 'Create Account & Open Cabinet'
                          : 'Sign In to Cabinet'}
                      </span>
                    </button>
                  </form>

                  <div className="relative py-1 text-center text-[11px] text-[#D4BAC6]/80">
                    <span>or</span>
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleGoogleAuth()}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#F7ECEF]/20 bg-[#1D0818] px-5 py-2.5 text-xs font-semibold text-[#EAD7DF] transition-colors hover:border-[#F2798F] hover:text-white disabled:opacity-60 sm:text-sm"
                  >
                    <span>Continue with Google</span>
                  </button>
                </div>
              ) : (
                /* SIGNED-IN PERSONAL CABINET */
                <div className="space-y-5">
                  {/* Segmented Navigation */}
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#F7ECEF]/14 bg-[#1C0818] p-1">
                    {(
                      [
                        { id: 'progress', label: 'Alignment Progress' },
                        { id: 'checkin', label: 'Daily Self-Check' },
                        {
                          id: 'messages',
                          label: `Messages (${leads.length})`,
                        },
                        { id: 'privacy', label: 'Privacy & Data' },
                      ] as { id: CabinetTab; label: string }[]
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                          activeTab === t.id
                            ? 'bg-[#D9384A] text-white'
                            : 'text-[#D4BAC6] hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {/* TAB 1: ALIGNMENT PROGRESS */}
                  {activeTab === 'progress' && (
                    <div className="space-y-5">
                      {latestProgress ? (
                        <>
                          {/* Clean Unboxed Phase Metadata + KPI Strip */}
                          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-[#D4BAC6]">
                            <span>
                              <strong className="text-[#F7ECEF]">
                                {PHASE_LABELS[latestProgress.phase]}
                              </strong>{' '}
                              &middot; Last updated{' '}
                              {formatShortDate(latestProgress.createdAtIso)} by{' '}
                              {latestProgress.authorName}
                            </span>
                            {scoreDelta !== 0 && (
                              <span className="font-mono-num font-semibold text-emerald-300">
                                {scoreDelta > 0 ? `+${scoreDelta}%` : `${scoreDelta}%`}{' '}
                                vs baseline
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                            <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3">
                              <p className="text-[11px] text-[#D4BAC6]">
                                Alignment Score
                              </p>
                              <p className="mt-1 font-mono-num text-xl font-bold text-[#F7ECEF]">
                                {latestProgress.alignmentScore}%
                              </p>
                            </div>
                            <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3">
                              <p className="text-[11px] text-[#D4BAC6]">
                                Head Plumb Drift
                              </p>
                              <p className="mt-1 font-mono-num text-xl font-bold text-[#F7ECEF]">
                                {latestProgress.headOffsetMm} mm
                              </p>
                            </div>
                            <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3">
                              <p className="text-[11px] text-[#D4BAC6]">
                                Shoulder Tilt
                              </p>
                              <p className="mt-1 font-mono-num text-xl font-bold text-[#F7ECEF]">
                                {latestProgress.shoulderTiltDeg}&deg;
                              </p>
                            </div>
                            <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3">
                              <p className="text-[11px] text-[#D4BAC6]">
                                Pelvic Tilt
                              </p>
                              <p className="mt-1 font-mono-num text-xl font-bold text-[#F7ECEF]">
                                {latestProgress.pelvicTiltDeg}&deg;
                              </p>
                            </div>
                            <div className="col-span-2 rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-3 sm:col-span-1">
                              <p className="text-[11px] text-[#D4BAC6]">
                                Discomfort
                              </p>
                              <p className="mt-1 font-mono-num text-xl font-bold text-[#F2798F]">
                                {latestProgress.painLevel}/10
                              </p>
                            </div>
                          </div>

                          {/* Alignment Trend Chart + Assigned Exercises */}
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                            <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-4 lg:col-span-7">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-[#F7ECEF]">
                                  Postural Alignment Trend (0&ndash;100%)
                                </span>
                                <span className="font-mono-num text-[#D4BAC6]">
                                  {chartPoints.length} snapshot(s)
                                </span>
                              </div>
                              <svg
                                viewBox="0 0 420 148"
                                className="mt-3 h-40 w-full select-none"
                              >
                                {[25, 50, 75, 100].map((pct) => {
                                  const y = 124 - (pct / 100) * 98;
                                  return (
                                    <g key={pct}>
                                      <line
                                        x1="24"
                                        y1={y}
                                        x2="396"
                                        y2={y}
                                        stroke="#F7ECEF"
                                        strokeOpacity="0.09"
                                        strokeDasharray="3 3"
                                      />
                                      <text
                                        x="4"
                                        y={y + 3}
                                        fill="#D4BAC6"
                                        fontSize="9"
                                      >
                                        {pct}%
                                      </text>
                                    </g>
                                  );
                                })}
                                {chartPoints.length > 1 && (
                                  <polyline
                                    fill="none"
                                    stroke="#E63B51"
                                    strokeWidth="2.5"
                                    points={scorePolyline}
                                  />
                                )}
                                {chartPoints.map((pt) => (
                                  <g key={pt.id}>
                                    <circle
                                      cx={pt.x}
                                      cy={pt.yScore}
                                      r="4.5"
                                      fill={
                                        pt.authorRole === 'admin'
                                          ? '#FFFFFF'
                                          : '#F2798F'
                                      }
                                      stroke="#D9384A"
                                      strokeWidth="2"
                                    />
                                    <text
                                      x={pt.x}
                                      y="141"
                                      textAnchor="middle"
                                      fill="#D4BAC6"
                                      fontSize="9"
                                    >
                                      {formatShortDate(pt.createdAtIso)}
                                    </text>
                                  </g>
                                ))}
                              </svg>
                              <p className="mt-1 text-[11px] text-[#D4BAC6]">
                                White markers indicate specialist assessments
                                sent by Eli; rose markers indicate your daily
                                self-checks.
                              </p>
                            </div>

                            <div className="flex flex-col justify-between rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-4 lg:col-span-5">
                              <div>
                                <h3 className="text-xs font-bold text-[#F7ECEF]">
                                  Assigned Daily Corrective Sequence
                                </h3>
                                <p className="mt-1 text-xs leading-relaxed text-[#EAD7DF]">
                                  {latestProgress.summary}
                                </p>

                                {latestProgress.exercises.length > 0 && (
                                  <div className="mt-3 space-y-2 border-t border-[#F7ECEF]/10 pt-3">
                                    {latestProgress.exercises.map((ex, idx) => (
                                      <label
                                        key={idx}
                                        className="flex cursor-pointer items-start gap-2 text-xs text-[#EAD7DF]"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={Boolean(
                                            checkedExercises[idx]
                                          )}
                                          onChange={(e) =>
                                            setCheckedExercises((prev) => ({
                                              ...prev,
                                              [idx]: e.target.checked,
                                            }))
                                          }
                                          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#D9384A]"
                                        />
                                        <span
                                          className={
                                            checkedExercises[idx]
                                              ? 'line-through opacity-70'
                                              : ''
                                          }
                                        >
                                          {ex}
                                        </span>
                                      </label>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => setActiveTab('checkin')}
                                className="mt-4 w-full rounded-lg bg-[#D9384A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#c52f40]"
                              >
                                Log Today’s Self-Check
                              </button>
                            </div>
                          </div>

                          {/* Chronological History Table */}
                          <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-4">
                            <h3 className="text-xs font-bold text-[#F7ECEF]">
                              Progress History
                            </h3>
                            <div className="mt-3 divide-y divide-[#F7ECEF]/10">
                              {progressList.map((entry) => (
                                <div
                                  key={entry.id}
                                  className="flex flex-col gap-1.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div>
                                    <p className="font-semibold text-[#F7ECEF]">
                                      {entry.authorRole === 'admin'
                                        ? 'Specialist Update — Eli Z. Goetter'
                                        : 'Client Self-Check'}
                                      <span className="font-normal text-[#D4BAC6]">
                                        {' '}
                                        &middot;{' '}
                                        {formatShortDate(entry.createdAtIso)}
                                      </span>
                                    </p>
                                    <p className="text-[#EAD7DF]">
                                      {entry.summary}
                                    </p>
                                  </div>
                                  <div className="shrink-0 font-mono-num text-[11px] text-[#F2798F]">
                                    Score {entry.alignmentScore}% &middot; Drift{' '}
                                    {entry.headOffsetMm}mm &middot; Pain{' '}
                                    {entry.painLevel}/10
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="py-10 text-center text-sm text-[#D4BAC6]">
                          Loading posture profile...
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 2: DAILY SELF-CHECK & GOAL */}
                  {activeTab === 'checkin' && (
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                      <form
                        onSubmit={(e) => void handleSubmitCheckIn(e)}
                        className="space-y-4 rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-4"
                      >
                        <h3 className="text-sm font-bold text-[#F7ECEF]">
                          Log Daily Posture &amp; Comfort Check-In
                        </h3>

                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <label
                              htmlFor="pain-slider"
                              className="text-[#EAD7DF]"
                            >
                              Current muscular tension / discomfort:
                            </label>
                            <span className="font-mono-num font-bold text-[#F2798F]">
                              {painInput} / 10
                            </span>
                          </div>
                          <input
                            id="pain-slider"
                            type="range"
                            min={0}
                            max={10}
                            step={1}
                            value={painInput}
                            onChange={(e) =>
                              setPainInput(Number(e.target.value))
                            }
                            className="mt-2 h-1.5 w-full accent-[#D9384A]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#EAD7DF]">
                            How does your stance or breathing feel today?
                          </label>
                          <textarea
                            rows={3}
                            maxLength={800}
                            value={checkInNote}
                            onChange={(e) => setCheckInNote(e.target.value)}
                            placeholder="e.g., Shoulders felt more level after morning rib breathing..."
                            className="mt-1.5 w-full rounded-xl border border-[#F7ECEF]/18 bg-[#140510] px-3 py-2 text-xs text-[#F7ECEF] placeholder-[#D4BAC6]/60 focus:border-[#F2798F] focus:outline-none sm:text-sm"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={savingCheckIn}
                          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9384A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#c52f40] disabled:opacity-60"
                        >
                          {checkInSaved ? (
                            <>
                              <Check className="h-4 w-4" />
                              <span>Saved to Progress Timeline</span>
                            </>
                          ) : (
                            <span>
                              {savingCheckIn
                                ? 'Saving...'
                                : 'Save Daily Check-In'}
                            </span>
                          )}
                        </button>
                      </form>

                      <div className="space-y-4 rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-4">
                        <h3 className="text-sm font-bold text-[#F7ECEF]">
                          Personal Alignment Focus &amp; Goal
                        </h3>

                        <div>
                          <label className="block text-xs font-semibold text-[#EAD7DF]">
                            Primary Focus Region
                          </label>
                          <select
                            value={goalArea}
                            onChange={(e) => setGoalArea(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#F7ECEF]/18 bg-[#140510] px-3 py-2 text-xs text-[#F7ECEF] focus:border-[#F2798F] focus:outline-none sm:text-sm"
                          >
                            {BODY_CONCERN_AREAS.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#EAD7DF]">
                            Personal Movement Goal
                          </label>
                          <textarea
                            rows={3}
                            maxLength={400}
                            value={goalText}
                            onChange={(e) => setGoalText(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#F7ECEF]/18 bg-[#140510] px-3 py-2 text-xs text-[#F7ECEF] focus:border-[#F2798F] focus:outline-none sm:text-sm"
                          />
                        </div>

                        <button
                          type="button"
                          disabled={savingGoal}
                          onClick={() => void handleSaveGoal()}
                          className="w-full rounded-xl border border-[#F7ECEF]/20 bg-[#2C0F25] px-4 py-2.5 text-xs font-semibold text-[#F7ECEF] hover:border-[#F2798F]"
                        >
                          {savingGoal ? 'Updating...' : 'Update Goal'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: MESSAGES & INQUIRIES */}
                  {activeTab === 'messages' && (
                    <div>
                      {leads.length === 0 ? (
                        <div className="space-y-3 rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-6 text-center">
                          <p className="text-sm font-semibold text-[#F7ECEF]">
                            No submitted posture inquiries yet
                          </p>
                          <p className="text-xs text-[#D4BAC6]">
                            Select the areas bothering you on the main symptom
                            widget to start a thread with Eli.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onStartNewInquiry();
                            }}
                            className="rounded-xl bg-[#D9384A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c52f40]"
                          >
                            Start Posture Inquiry
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                          <div className="space-y-2 lg:col-span-4">
                            {leads.map((l) => (
                              <button
                                key={l.id}
                                type="button"
                                onClick={() => setSelectedLeadId(l.id)}
                                className={`w-full rounded-xl border p-3 text-left text-xs transition-colors ${
                                  activeLead?.id === l.id
                                    ? 'border-[#E63B51] bg-[#36132E]'
                                    : 'border-[#F7ECEF]/12 bg-[#1D0818] hover:border-[#F2798F]/50'
                                }`}
                              >
                                <p className="font-bold text-[#F7ECEF]">
                                  {l.areas.join(', ')}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[#D4BAC6]">
                                  Status: {l.status} &middot;{' '}
                                  {formatShortDate(l.createdAtIso)}
                                </p>
                              </button>
                            ))}
                          </div>

                          {activeLead && (
                            <div className="flex flex-col justify-between rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-4 lg:col-span-8">
                              <div className="space-y-3">
                                <div className="border-b border-[#F7ECEF]/10 pb-2.5 text-xs">
                                  <p className="font-bold text-[#F7ECEF]">
                                    Areas: {activeLead.areas.join(', ')} &middot;{' '}
                                    Format: {activeLead.format}
                                  </p>
                                  {activeLead.clientNote && (
                                    <p className="mt-1 text-[#EAD7DF]">
                                      Note: {activeLead.clientNote}
                                    </p>
                                  )}
                                </div>

                                <div className="max-h-56 space-y-2 overflow-y-auto">
                                  {activeLead.messages.length === 0 ? (
                                    <p className="py-4 text-xs text-[#D4BAC6]">
                                      Your inquiry is with Eli. Replies appear
                                      here and via your contact channel.
                                    </p>
                                  ) : (
                                    activeLead.messages.map((m) => (
                                      <div
                                        key={m.id}
                                        className={`rounded-xl p-3 text-xs ${
                                          m.senderRole === 'admin'
                                            ? 'border border-[#F2798F]/35 bg-[#34122C]'
                                            : 'border border-[#F7ECEF]/10 bg-[#140510]'
                                        }`}
                                      >
                                        <p className="font-bold text-[#F7ECEF]">
                                          {m.senderName}{' '}
                                          <span className="font-normal text-[#D4BAC6]">
                                            &middot;{' '}
                                            {formatShortDate(m.createdAtIso)}
                                          </span>
                                        </p>
                                        <p className="mt-1 whitespace-pre-wrap leading-relaxed text-[#EAD7DF]">
                                          {m.body}
                                        </p>
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>

                              <form
                                onSubmit={(e) => void handleSendReply(e)}
                                className="mt-3 flex gap-2 border-t border-[#F7ECEF]/10 pt-3"
                              >
                                <input
                                  type="text"
                                  maxLength={2000}
                                  value={replyDraft}
                                  onChange={(e) =>
                                    setReplyDraft(e.target.value)
                                  }
                                  placeholder="Write a message to Eli..."
                                  className="flex-1 rounded-xl border border-[#F7ECEF]/18 bg-[#140510] px-3 py-2 text-xs text-[#F7ECEF] placeholder-[#D4BAC6]/60 focus:border-[#F2798F] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={sendingReply || !replyDraft.trim()}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#D9384A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#c52f40] disabled:opacity-50"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  <span>Send</span>
                                </button>
                              </form>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 4: PRIVACY & PERSONAL DATA CONTROLS */}
                  {activeTab === 'privacy' && (
                    <div className="space-y-4 rounded-xl border border-[#F7ECEF]/12 bg-[#1D0818] p-4 text-xs leading-relaxed text-[#EAD7DF]">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#F2798F]" />
                        <div>
                          <h3 className="text-sm font-bold text-[#F7ECEF]">
                            Personal Data Portability &amp; Right to Erasure
                          </h3>
                          <p className="mt-1 text-[#D4BAC6]">
                            Your posture progress snapshots and messages are
                            isolated strictly to your authenticated client
                            account and Eli Z. Goetter. You may export or
                            permanently erase your records below.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                          type="button"
                          disabled={busyPrivacy}
                          onClick={() => void handleExportJson()}
                          className="inline-flex items-center gap-2 rounded-xl border border-[#F7ECEF]/20 bg-[#2E1027] px-4 py-2.5 text-xs font-semibold text-[#F7ECEF] hover:border-[#F2798F]"
                        >
                          <Download className="h-3.5 w-3.5 text-[#F2798F]" />
                          <span>Download My Personal Data (JSON)</span>
                        </button>

                        {!confirmDelete ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            className="inline-flex items-center gap-2 rounded-xl border border-[#FF8A9B]/35 bg-[#3A1022] px-4 py-2.5 text-xs font-semibold text-[#FFB4C0] hover:border-[#FF8A9B]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete Account &amp; All Posture Data</span>
                          </button>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#FF8A9B]/50 bg-[#4A1228] px-3 py-2">
                            <span className="font-semibold text-white">
                              Permanently erase all records?
                            </span>
                            <button
                              type="button"
                              disabled={busyPrivacy}
                              onClick={() => void handleDeleteAccount()}
                              className="rounded-lg bg-[#D9384A] px-3 py-1 font-semibold text-white hover:bg-[#c52f40]"
                            >
                              Confirm Erase
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(false)}
                              className="rounded-lg border border-white/20 px-2.5 py-1 text-[#EAD7DF]"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
