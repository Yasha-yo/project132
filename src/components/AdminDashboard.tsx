import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import QRCode from 'qrcode';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Bell,
  Check,
  ExternalLink,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Unplug,
  Users,
} from 'lucide-react';
import { BODY_CONCERN_AREAS } from '../data/eliContent';
import {
  connectEmbeddedWhatsAppBot,
  deleteAdminLeadRecord,
  detectTelegramBotChatId,
  disconnectEmbeddedWhatsAppBot,
  fetchAdminDashboardData,
  fetchEmbeddedWhatsAppBotStatus,
  getAdminAuthStatus,
  loginAdminWithPassword,
  logoutAdminSession,
  requestEmbeddedWhatsAppPairingCode,
  saveAdminWhatsAppConfig,
  sendAdminClientProgress,
  sendAdminLeadReply,
  sendAdminWhatsAppTest,
  setupAdminCredentials,
  updateAdminLeadRecord,
  type AdminAuthStatus,
  type AdminWhatsAppConfig,
  type AnalyticsVisitRecord,
  type CarePhase,
  type ClientProfileSummary,
  type EmbeddedWhatsAppBotStatus,
  type LeadStatus,
  type PortalLeadRecord,
  type PostureProgressSnapshot,
  type WhatsAppDeliveryLogEntry,
  type WhatsAppProviderType,
} from '../firebase';

interface AdminDashboardProps {
  onBackToSite: () => void;
}

type AdminSection =
  | 'analytics'
  | 'clients'
  | 'inquiries'
  | 'whatsapp'
  | 'visitors';

const CONDITION_NAMES: Record<string, string> = {
  hyperkyphosis: 'Thoracic Hyperkyphosis',
  scoliosis: 'Scoliosis',
  hyperlordosis: 'Lumbar Hyperlordosis',
  cervical_kyphosis: 'Neck Curve Loss',
};

function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onBackToSite,
}) => {
  // Login / Password Session State (Strictly in React Memory — never localStorage)
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string>('Admin');

  const [loginInput, setLoginInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard Workspace State
  const [section, setSection] = useState<AdminSection>('analytics');
  const [loadingData, setLoadingData] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [visits, setVisits] = useState<AnalyticsVisitRecord[]>([]);
  const [leads, setLeads] = useState<PortalLeadRecord[]>([]);
  const [clients, setClients] = useState<ClientProfileSummary[]>([]);
  const [progressByClient, setProgressByClient] = useState<
    Record<string, PostureProgressSnapshot[]>
  >({});

  // Client Progress Sender State
  const [selectedClientUid, setSelectedClientUid] = useState<string | null>(
    null
  );
  const [clientSearch, setClientSearch] = useState('');
  const [progScore, setProgScore] = useState<number>(74);
  const [progHeadMm, setProgHeadMm] = useState<number>(14);
  const [progShoulderDeg, setProgShoulderDeg] = useState<number>(1.8);
  const [progPelvicDeg, setProgPelvicDeg] = useState<number>(9);
  const [progPain, setProgPain] = useState<number>(2);
  const [progPhase, setProgPhase] = useState<CarePhase>('joint_stacking');
  const [progSummary, setProgSummary] = useState<string>(
    'Pelvic tilt and ribcage stack improved on latest 4-angle check. Continue daily low-friction sequence.'
  );
  const [progExercisesText, setProgExercisesText] = useState<string>(
    'Supine 90/90 diaphragmatic rib expansion — 6 slow breaths\nWall-supported thoracic extension glide — 8 reps\nUnforced barefoot hip-stacking stance — 60 sec'
  );
  const [sendingProgress, setSendingProgress] = useState(false);
  const [progressSentBanner, setProgressSentBanner] = useState(false);

  // Inquiries CRM State
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [leadSearch, setLeadSearch] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<LeadStatus>('new');
  const [editNotes, setEditNotes] = useState('');
  const [savingLead, setSavingLead] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [confirmDeleteLeadId, setConfirmDeleteLeadId] = useState<string | null>(
    null
  );

  // Visitor Log Filter
  const [visitEventFilter, setVisitEventFilter] = useState<string>('all');

  // WhatsApp & Telegram Bot Notification Settings State
  const [waSavedConfig, setWaSavedConfig] =
    useState<AdminWhatsAppConfig | null>(null);
  const [waLogs, setWaLogs] = useState<WhatsAppDeliveryLogEntry[]>([]);
  const [waEnabled, setWaEnabled] = useState<boolean>(false);
  const [waProvider, setWaProvider] =
    useState<WhatsAppProviderType>('self_hosted_bot');
  const [waPhone, setWaPhone] = useState<string>('');
  const [waNotifyLeads, setWaNotifyLeads] = useState<boolean>(true);
  const [waNotifyRegs, setWaNotifyRegs] = useState<boolean>(true);

  // Embedded Self-Hosted WhatsApp Bot State
  const [waBotStatus, setWaBotStatus] = useState<EmbeddedWhatsAppBotStatus>({
    state: 'disconnected',
    connectedPhone: '',
    qrText: '',
    qrDataUrl: '',
    pairingCode: '',
    lastError: '',
  });
  const [waBusyBot, setWaBusyBot] = useState<boolean>(false);
  const [waPairPhoneInput, setWaPairPhoneInput] = useState<string>('');
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Telegram Bot State
  const [waTelegramToken, setWaTelegramToken] = useState<string>('');
  const [waTelegramChatId, setWaTelegramChatId] = useState<string>('');
  const [waDetectingTg, setWaDetectingTg] = useState<boolean>(false);

  // External WhatsApp Gateways State
  const [waGreenHost, setWaGreenHost] = useState<string>(
    'https://api.green-api.com'
  );
  const [waGreenInstance, setWaGreenInstance] = useState<string>('');
  const [waGreenToken, setWaGreenToken] = useState<string>('');
  const [waMetaPhoneId, setWaMetaPhoneId] = useState<string>('');
  const [waMetaToken, setWaMetaToken] = useState<string>('');
  const [savingWa, setSavingWa] = useState<boolean>(false);
  const [testingWa, setTestingWa] = useState<boolean>(false);
  const [waFeedback, setWaFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const hydrateWhatsAppState = useCallback((cfg?: AdminWhatsAppConfig) => {
    if (!cfg) return;
    setWaSavedConfig(cfg);
    setWaEnabled(cfg.enabled);
    setWaProvider(cfg.provider);
    setWaPhone(cfg.recipientPhone);
    setWaNotifyLeads(cfg.notifyNewLeads);
    setWaNotifyRegs(cfg.notifyNewRegistrations);
    setWaTelegramChatId(cfg.telegramChatId || '');
    setWaGreenHost(cfg.greenApiHost || 'https://api.green-api.com');
    setWaGreenInstance(cfg.greenIdInstance || '');
    setWaMetaPhoneId(cfg.metaPhoneNumberId || '');
  }, []);

  useEffect(() => {
    void getAdminAuthStatus().then(setAuthStatus);
  }, []);

  // Draw live WhatsApp QR payload onto canvas safely without data: image src
  useEffect(() => {
    if (!waBotStatus.qrText || !qrCanvasRef.current) return;
    void QRCode.toCanvas(qrCanvasRef.current, waBotStatus.qrText, {
      width: 244,
      margin: 2,
      color: { dark: '#180814', light: '#FFFFFF' },
    }).catch(() => {
      // Ignore canvas render error
    });
  }, [waBotStatus.qrText, section, waProvider]);

  // Poll embedded WhatsApp Bot pairing progress while QR / pairing is active
  useEffect(() => {
    if (
      !adminToken ||
      section !== 'whatsapp' ||
      (waBotStatus.state !== 'connecting' && waBotStatus.state !== 'qr_ready')
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      void fetchEmbeddedWhatsAppBotStatus(adminToken)
        .then((res) => {
          setWaBotStatus(res.whatsappBotStatus);
          if (res.whatsappBotStatus.state === 'connected') {
            hydrateWhatsAppState(res.whatsappConfig);
            setWaFeedback({
              ok: true,
              text: `WhatsApp Bot linked (+${res.whatsappBotStatus.connectedPhone})! Click "Save & Send Test Alert" to verify.`,
            });
          }
        })
        .catch(() => {
          // Ignore transient poll errors
        });
    }, 2200);

    return () => window.clearInterval(timer);
  }, [adminToken, section, waBotStatus.state, hydrateWhatsAppState]);

  const refreshDashboard = useCallback(
    async (token: string) => {
      setLoadingData(true);
      setActionError(null);
      try {
        const payload = await fetchAdminDashboardData(token);
        setVisits(payload.visits);
        setLeads(payload.leads);
        setClients(payload.clients);
        setProgressByClient(payload.progressByClient);
        hydrateWhatsAppState(payload.whatsappConfig);
        if (payload.whatsappLogs) {
          setWaLogs(payload.whatsappLogs);
        }
        if (payload.whatsappBotStatus) {
          setWaBotStatus(payload.whatsappBotStatus);
        }
        if (payload.clients[0]) {
          setSelectedClientUid((prev) => prev || payload.clients[0].uid);
        }
        if (payload.leads[0]) {
          setSelectedLeadId((prev) => prev || payload.leads[0].id);
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'UNAUTHORIZED') {
          setAdminToken(null);
          setAuthError('Session expired. Please sign in again.');
        } else {
          setActionError('Could not load dashboard metrics.');
        }
      } finally {
        setLoadingData(false);
      }
    },
    [hydrateWhatsAppState]
  );

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const needsSetup = authStatus !== null && !authStatus.configured;
      const result = needsSetup
        ? await setupAdminCredentials(loginInput, passwordInput)
        : await loginAdminWithPassword(loginInput, passwordInput);

      setAdminToken(result.token);
      setAdminUsername(result.username);
      setPasswordInput('');
      setAuthStatus({ configured: true });
      await refreshDashboard(result.token);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      await logoutAdminSession(adminToken);
    }
    setAdminToken(null);
  };

  // Sync CRM editor fields when active lead changes
  const activeLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) || leads[0] || null,
    [leads, selectedLeadId]
  );

  useEffect(() => {
    if (activeLead) {
      setEditStatus(activeLead.status);
      setEditNotes(activeLead.adminNotes);
    }
  }, [activeLead]);

  const activeClient = useMemo(
    () =>
      clients.find((c) => c.uid === selectedClientUid) || clients[0] || null,
    [clients, selectedClientUid]
  );

  // Computed Visit & Funnel Analytics
  const analytics = useMemo(() => {
    const pageVisits = visits.filter((v) => v.eventType === 'page_visit');
    const uniqueSessions = new Set(visits.map((v) => v.sessionId));
    const guestSessions = new Set(
      visits.filter((v) => v.visitorType === 'guest').map((v) => v.sessionId)
    );
    const clientSessions = new Set(
      visits.filter((v) => v.visitorType === 'client').map((v) => v.sessionId)
    );
    const painChecks = visits.filter(
      (v) => v.eventType === 'recommendations_generated'
    ).length;

    const deviceCounts = { desktop: 0, tablet: 0, mobile: 0 };
    for (const v of pageVisits.length > 0 ? pageVisits : visits) {
      deviceCounts[v.deviceType] = (deviceCounts[v.deviceType] || 0) + 1;
    }

    // Aggregate top bothering areas across inquiries & guided checks
    const areaTally: Record<string, number> = {};
    for (const l of leads) {
      for (const a of l.areas) {
        areaTally[a] = (areaTally[a] || 0) + 1;
      }
    }
    for (const v of visits) {
      if (v.focusArea && v.focusArea !== 'none') {
        areaTally[v.focusArea] = (areaTally[v.focusArea] || 0) + 1;
      }
    }
    const topAreas = BODY_CONCERN_AREAS.map((area) => ({
      id: area.id,
      label: area.shortLabel,
      count: areaTally[area.id] || 0,
    })).sort((a, b) => b.count - a.count);

    // Aggregate inspected spinal conditions
    const condTally: Record<string, number> = {
      hyperkyphosis: 0,
      scoliosis: 0,
      hyperlordosis: 0,
      cervical_kyphosis: 0,
    };
    for (const v of visits) {
      if (
        v.eventType === 'condition_inspected' &&
        v.conditionId &&
        condTally[v.conditionId] !== undefined
      ) {
        condTally[v.conditionId] += 1;
      }
    }

    // Top Referrers
    const refMap: Record<string, number> = {};
    for (const v of pageVisits.length > 0 ? pageVisits : visits) {
      const host = v.referrerHost || 'direct';
      refMap[host] = (refMap[host] || 0) + 1;
    }
    const topReferrers = Object.entries(refMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const sessCount = Math.max(uniqueSessions.size, 1);
    const conversionPct =
      uniqueSessions.size > 0
        ? Math.min(100, Math.round((leads.length / sessCount) * 1000) / 10)
        : 0;

    return {
      totalPageVisits: pageVisits.length,
      uniqueSessionsCount: uniqueSessions.size,
      guestSessionsCount: guestSessions.size,
      clientSessionsCount: clientSessions.size,
      painChecks,
      conversionPct,
      deviceCounts,
      topAreas,
      condTally,
      topReferrers,
    };
  }, [visits, leads]);

  const handleSendProgressToClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !activeClient) return;
    setSendingProgress(true);
    setActionError(null);
    try {
      const exercises = progExercisesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 6);

      const updatedHistory = await sendAdminClientProgress(
        adminToken,
        activeClient.uid,
        {
          alignmentScore: progScore,
          headOffsetMm: progHeadMm,
          shoulderTiltDeg: progShoulderDeg,
          pelvicTiltDeg: progPelvicDeg,
          painLevel: progPain,
          phase: progPhase,
          summary: progSummary,
          exercises,
        }
      );

      setProgressByClient((prev) => ({
        ...prev,
        [activeClient.uid]: updatedHistory,
      }));
      setProgressSentBanner(true);
      setTimeout(() => setProgressSentBanner(false), 2600);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to send client progress.'
      );
    } finally {
      setSendingProgress(false);
    }
  };

  const handleSaveLeadMeta = async () => {
    if (!adminToken || !activeLead) return;
    setSavingLead(true);
    setActionError(null);
    try {
      const updated = await updateAdminLeadRecord(
        adminToken,
        activeLead.id,
        editStatus,
        editNotes
      );
      setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    } catch {
      setActionError('Could not update inquiry status.');
    } finally {
      setSavingLead(false);
    }
  };

  const handleSendLeadReply = async (
    channel: 'portal' | 'email_logged'
  ) => {
    if (!adminToken || !activeLead || !replyText.trim()) return;
    setSendingReply(true);
    setActionError(null);
    try {
      const updated = await sendAdminLeadReply(
        adminToken,
        activeLead.id,
        replyText.trim(),
        channel
      );
      setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      setEditStatus(updated.status);
      setReplyText('');
    } catch {
      setActionError('Could not send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleDeleteLead = async (leadId: string) => {
    if (!adminToken) return;
    try {
      await deleteAdminLeadRecord(adminToken, leadId);
      setLeads((prev) => prev.filter((l) => l.id !== leadId));
      setConfirmDeleteLeadId(null);
    } catch {
      setActionError('Could not delete inquiry.');
    }
  };

  const handleStartEmbeddedWaBot = async (reset = false) => {
    if (!adminToken) return;
    setWaBusyBot(true);
    setWaFeedback(null);
    try {
      const status = await connectEmbeddedWhatsAppBot(adminToken, reset);
      setWaBotStatus(status);
      setWaProvider('self_hosted_bot');
      setWaEnabled(true);
    } catch (err) {
      setWaFeedback({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : 'Could not start embedded WhatsApp Bot.',
      });
    } finally {
      setWaBusyBot(false);
    }
  };

  const handleRequestWaPairingCode = async () => {
    if (!adminToken) return;
    const targetPhone = (waPairPhoneInput || waPhone).trim();
    if (targetPhone.replace(/\D/g, '').length < 7) {
      setWaFeedback({
        ok: false,
        text: 'Enter your phone number with country code (e.g. +79991234567) to get an 8-digit pairing code.',
      });
      return;
    }
    setWaBusyBot(true);
    setWaFeedback(null);
    try {
      const res = await requestEmbeddedWhatsAppPairingCode(
        adminToken,
        targetPhone
      );
      setWaBotStatus(res.whatsappBotStatus);
      if (!waPhone) {
        setWaPhone(targetPhone);
      }
    } catch (err) {
      setWaFeedback({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : 'Could not request WhatsApp 8-digit pairing code.',
      });
    } finally {
      setWaBusyBot(false);
    }
  };

  const handleDisconnectEmbeddedWaBot = async () => {
    if (!adminToken) return;
    setWaBusyBot(true);
    setWaFeedback(null);
    try {
      const status = await disconnectEmbeddedWhatsAppBot(adminToken);
      setWaBotStatus(status);
      setWaFeedback({
        ok: true,
        text: 'Embedded WhatsApp Bot unlinked from server.',
      });
    } catch (err) {
      setWaFeedback({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : 'Could not disconnect WhatsApp Bot.',
      });
    } finally {
      setWaBusyBot(false);
    }
  };

  const handleDetectTelegramChatId = async () => {
    if (!adminToken) return;
    setWaDetectingTg(true);
    setWaFeedback(null);
    try {
      const res = await detectTelegramBotChatId(
        adminToken,
        waTelegramToken.trim() || undefined
      );
      hydrateWhatsAppState(res.whatsappConfig);
      setWaTelegramChatId(res.chatId);
      setWaTelegramToken('');
      setWaEnabled(true);
      setWaProvider('telegram_bot');
      setWaFeedback({
        ok: true,
        text: `Telegram Chat ID detected (${res.chatLabel}: ${res.chatId}) and saved! Click "Save & Send Test Alert" to verify.`,
      });
    } catch (err) {
      setWaFeedback({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : 'Could not detect Chat ID. Open your Telegram bot, press /start, then click Auto-Detect again.',
      });
    } finally {
      setWaDetectingTg(false);
    }
  };

  const handleSaveWhatsAppSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!adminToken) return false;
    setSavingWa(true);
    setWaFeedback(null);
    setActionError(null);
    try {
      const saved = await saveAdminWhatsAppConfig(adminToken, {
        enabled: waEnabled,
        provider: waProvider,
        recipientPhone: waPhone,
        notifyNewLeads: waNotifyLeads,
        notifyNewRegistrations: waNotifyRegs,
        telegramBotToken: waTelegramToken.trim() || undefined,
        telegramChatId: waTelegramChatId.trim(),
        greenApiHost: waGreenHost.trim(),
        greenIdInstance: waGreenInstance.trim(),
        greenApiToken: waGreenToken.trim() || undefined,
        metaPhoneNumberId: waMetaPhoneId.trim(),
        metaAccessToken: waMetaToken.trim() || undefined,
      });
      hydrateWhatsAppState(saved.whatsappConfig);
      setWaLogs(saved.whatsappLogs);
      if (saved.whatsappBotStatus) {
        setWaBotStatus(saved.whatsappBotStatus);
      }
      setWaTelegramToken('');
      setWaGreenToken('');
      setWaMetaToken('');
      setWaFeedback({
        ok: true,
        text: 'Notification bot settings saved on server.',
      });
      return true;
    } catch {
      setWaFeedback({
        ok: false,
        text: 'Could not save notification settings.',
      });
      return false;
    } finally {
      setSavingWa(false);
    }
  };

  const handleTestWhatsApp = async () => {
    if (!adminToken) return;
    setTestingWa(true);
    setWaFeedback(null);
    try {
      const okSave = await handleSaveWhatsAppSettings();
      if (!okSave) {
        setTestingWa(false);
        return;
      }
      const res = await sendAdminWhatsAppTest(adminToken);
      setWaLogs(res.whatsappLogs);
      setWaFeedback({
        ok: res.ok,
        text: res.ok
          ? `Test alert sent! (${res.detail})`
          : `Delivery failed: ${res.detail}`,
      });
    } catch {
      setWaFeedback({
        ok: false,
        text: 'Could not trigger test alert.',
      });
    } finally {
      setTestingWa(false);
    }
  };

  // ---------------------------------------------------------------------------
  // VIEW 1: LOGIN & PASSWORD AUTH GATE (WITH ADMIN PANEL LOGO 3)
  // ---------------------------------------------------------------------------
  if (!adminToken) {
    const isSetupMode = authStatus !== null && !authStatus.configured;
    return (
      <div className="flex min-h-screen flex-col justify-center bg-[#180814] px-4 py-12 text-[#F7ECEF]">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-[#F7ECEF]/16 bg-[#260C20] p-6 shadow-2xl sm:p-8">
          <button
            type="button"
            onClick={onBackToSite}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4BAC6] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Website</span>
          </button>

          <div className="mt-5 flex justify-center">
            <div className="h-32 w-48 overflow-hidden rounded-2xl bg-white shadow-lg">
              <img
                src="/assets/aistudio/image_99aa5eea.png"
                alt="Eli Z. Goetter — Admin Panel"
                className="h-full w-full scale-[1.34] object-contain"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#F2798F]" />
            <h1 className="text-lg font-bold tracking-tight">
              {isSetupMode
                ? 'Initialize Administrator Access'
                : 'Administrator Sign In'}
            </h1>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-[#D4BAC6]">
            {isSetupMode
              ? 'First-run setup: create a strong administrator login and password to lock access.'
              : 'Enter your administrator credentials to continue.'}
          </p>

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="admin-login-input"
                className="block text-xs font-semibold text-[#EAD7DF]"
              >
                Login
              </label>
              <input
                id="admin-login-input"
                type="text"
                autoComplete="username"
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                placeholder="Enter login"
                className="mt-1 w-full rounded-xl border border-[#F7ECEF]/20 bg-[#170613] px-3.5 py-2.5 text-sm text-[#F7ECEF] focus:border-[#F2798F] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password-input"
                className="block text-xs font-semibold text-[#EAD7DF]"
              >
                Password
              </label>
              <input
                id="admin-password-input"
                type="password"
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter password"
                className="mt-1 w-full rounded-xl border border-[#F7ECEF]/20 bg-[#170613] px-3.5 py-2.5 text-sm text-[#F7ECEF] focus:border-[#F2798F] focus:outline-none"
              />
            </div>

            {authError && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-[#FF8A9B]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{authError}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#D9384A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c52f40] disabled:opacity-60"
            >
              {authLoading
                ? 'Verifying...'
                : isSetupMode
                ? 'Save Credentials & Sign In'
                : 'Sign In to Admin Panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Filtered Lists
  const filteredClients = clients.filter((c) => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.displayName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.primaryConcern.toLowerCase().includes(q)
    );
  });

  const filteredLeads = leads.filter((l) => {
    if (statusFilter !== 'all' && l.status !== statusFilter) return false;
    const q = leadSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      l.clientName.toLowerCase().includes(q) ||
      l.contactValue.toLowerCase().includes(q) ||
      l.clientNote.toLowerCase().includes(q) ||
      l.areas.some((a) => a.toLowerCase().includes(q))
    );
  });

  const filteredVisits = visits.filter((v) =>
    visitEventFilter === 'all' ? true : v.eventType === visitEventFilter
  );

  // ---------------------------------------------------------------------------
  // VIEW 2: AUTHENTICATED ADMIN CONSOLE (SIDEBAR + MAIN WORKSPACE)
  // ---------------------------------------------------------------------------
  return (
    <div className="min-h-screen bg-[#160712] text-[#F7ECEF] lg:flex">
      {/* Sidebar */}
      <aside className="flex flex-col justify-between border-b border-[#F7ECEF]/12 bg-[#210A1C] p-4 lg:w-64 lg:shrink-0 lg:border-r lg:border-b-0">
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="h-24 w-full overflow-hidden rounded-xl bg-white shadow-md">
              <img
                src="/assets/aistudio/image_99aa5eea.png"
                alt="Eli Z. Goetter — Admin Panel"
                className="h-full w-full scale-[1.35] object-contain"
              />
            </div>
            <p className="px-1 text-xs text-[#D4BAC6]">
              Signed in as <strong className="text-[#F7ECEF]">{adminUsername}</strong>
            </p>
          </div>

          <nav className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
            {(
              [
                {
                  id: 'analytics',
                  label: 'Visit Statistics',
                  icon: BarChart3,
                },
                {
                  id: 'clients',
                  label: `Client Progress (${clients.length})`,
                  icon: Activity,
                },
                {
                  id: 'inquiries',
                  label: `Inquiries (${leads.length})`,
                  icon: MessageSquare,
                },
                {
                  id: 'whatsapp',
                  label: waSavedConfig?.enabled
                    ? 'WhatsApp / Bot Alerts (On)'
                    : 'WhatsApp / Bot Alerts',
                  icon: Bell,
                },
                {
                  id: 'visitors',
                  label: `Session Log (${visits.length})`,
                  icon: Users,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#D9384A] text-white'
                      : 'text-[#D4BAC6] hover:bg-[#2F1028] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-[#F7ECEF]/12 pt-4 lg:flex-col lg:items-stretch">
          <button
            type="button"
            onClick={onBackToSite}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#F7ECEF]/16 bg-[#180714] px-3 py-2 text-xs font-semibold text-[#EAD7DF] hover:border-[#F2798F]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>View Landing</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#F7ECEF]/16 bg-[#180714] px-3 py-2 text-xs font-semibold text-[#EAD7DF] hover:border-[#F2798F]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 p-4 sm:p-7">
        {/* Top Workspace Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#F7ECEF]/12 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              {section === 'analytics' && 'Visit & Traffic Analytics'}
              {section === 'clients' &&
                'Client Posture Alignment & Progress Sender'}
              {section === 'inquiries' && 'Client Inquiries & Direct Messaging'}
              {section === 'whatsapp' &&
                'Self-Hosted WhatsApp Bot & Telegram Bot Alerts'}
              {section === 'visitors' && 'Live Visitor & Funnel Session Stream'}
            </h1>
            <p className="text-xs text-[#D4BAC6]">
              Practice Administration &middot; Confidential Client Records
            </p>
          </div>

          <button
            type="button"
            disabled={loadingData}
            onClick={() => void refreshDashboard(adminToken)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#F7ECEF]/18 bg-[#240B1F] px-3.5 py-2 text-xs font-semibold text-[#F7ECEF] hover:border-[#F2798F]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`}
            />
            <span>Refresh Data</span>
          </button>
        </div>

        {actionError && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-[#FF8A9B]/40 bg-[#4A1228] px-4 py-2.5 text-xs text-[#FFD5DC]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* 1. VISIT & TRAFFIC ANALYTICS */}
        {section === 'analytics' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-3.5">
                <p className="text-xs text-[#D4BAC6]">Page Visits</p>
                <p className="mt-1 font-mono-num text-2xl font-bold">
                  {analytics.totalPageVisits}
                </p>
              </div>
              <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-3.5">
                <p className="text-xs text-[#D4BAC6]">Unique Sessions</p>
                <p className="mt-1 font-mono-num text-2xl font-bold">
                  {analytics.uniqueSessionsCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-3.5">
                <p className="text-xs text-[#D4BAC6]">Guest Sessions</p>
                <p className="mt-1 font-mono-num text-2xl font-bold">
                  {analytics.guestSessionsCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-3.5">
                <p className="text-xs text-[#D4BAC6]">Registered Clients</p>
                <p className="mt-1 font-mono-num text-2xl font-bold text-emerald-300">
                  {clients.length}
                </p>
              </div>
              <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-3.5">
                <p className="text-xs text-[#D4BAC6]">Pain Profiler Runs</p>
                <p className="mt-1 font-mono-num text-2xl font-bold">
                  {analytics.painChecks}
                </p>
              </div>
              <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-3.5">
                <p className="text-xs text-[#D4BAC6]">Lead Conversion</p>
                <p className="mt-1 font-mono-num text-2xl font-bold text-[#F2798F]">
                  {analytics.conversionPct}%
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Top Bothering Body Areas */}
              <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-4 sm:p-5 lg:col-span-6">
                <h2 className="text-sm font-bold text-[#F7ECEF]">
                  Most Selected Bothering Body Regions
                </h2>
                <div className="mt-3.5 space-y-2.5">
                  {analytics.topAreas.map((item) => {
                    const maxVal = Math.max(
                      analytics.topAreas[0]?.count || 1,
                      1
                    );
                    const pct = Math.round((item.count / maxVal) * 100);
                    return (
                      <div key={item.id} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#EAD7DF]">{item.label}</span>
                          <span className="font-mono-num font-semibold text-[#F7ECEF]">
                            {item.count}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded bg-[#150611]">
                          <div
                            className="h-full rounded bg-[#D9384A]"
                            style={{ width: `${Math.max(pct, item.count > 0 ? 6 : 0)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Spinal Deformity Views + Device & Referrer Split */}
              <div className="space-y-5 lg:col-span-6">
                <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-4 sm:p-5">
                  <h2 className="text-sm font-bold text-[#F7ECEF]">
                    Inspected Spinal Deformity Animations
                  </h2>
                  <div className="mt-3 space-y-2 text-xs">
                    {Object.entries(CONDITION_NAMES).map(([id, title]) => (
                      <div
                        key={id}
                        className="flex items-center justify-between border-b border-[#F7ECEF]/8 py-1.5 last:border-0"
                      >
                        <span className="text-[#EAD7DF]">{title}</span>
                        <span className="font-mono-num font-semibold text-[#F2798F]">
                          {analytics.condTally[id] || 0} views
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-4">
                    <h3 className="text-xs font-bold text-[#F7ECEF]">
                      Devices
                    </h3>
                    <div className="mt-2.5 space-y-1.5 text-xs text-[#EAD7DF]">
                      <div className="flex justify-between">
                        <span>Desktop</span>
                        <span className="font-mono-num font-semibold">
                          {analytics.deviceCounts.desktop}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Mobile</span>
                        <span className="font-mono-num font-semibold">
                          {analytics.deviceCounts.mobile}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Tablet</span>
                        <span className="font-mono-num font-semibold">
                          {analytics.deviceCounts.tablet}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-4">
                    <h3 className="text-xs font-bold text-[#F7ECEF]">
                      Top Traffic Sources
                    </h3>
                    <div className="mt-2.5 space-y-1.5 text-xs text-[#EAD7DF]">
                      {analytics.topReferrers.length === 0 ? (
                        <p className="text-[#D4BAC6]">No visits recorded yet</p>
                      ) : (
                        analytics.topReferrers.map(([host, cnt]) => (
                          <div key={host} className="flex justify-between gap-2">
                            <span className="truncate">{host}</span>
                            <span className="font-mono-num font-semibold">
                              {cnt}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. CLIENT POSTURE PROGRESS SENDER */}
        {section === 'clients' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-4">
              <input
                type="text"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder="Search registered clients..."
                className="w-full rounded-xl border border-[#F7ECEF]/18 bg-[#230B1E] px-3.5 py-2 text-xs text-[#F7ECEF] placeholder-[#D4BAC6]/65 focus:border-[#F2798F] focus:outline-none"
              />

              {filteredClients.length === 0 ? (
                <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-5 text-xs text-[#D4BAC6]">
                  No clients have registered yet. Once a client creates an
                  account via Email &amp; Password or Google, their profile
                  appears here so you can send alignment progress updates.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredClients.map((cl) => {
                    const history = progressByClient[cl.uid] || [];
                    const latest = history[0];
                    const selected = activeClient?.uid === cl.uid;
                    return (
                      <button
                        key={cl.uid}
                        type="button"
                        onClick={() => setSelectedClientUid(cl.uid)}
                        className={`w-full rounded-xl border p-3.5 text-left text-xs transition-colors ${
                          selected
                            ? 'border-[#E63B51] bg-[#36132E]'
                            : 'border-[#F7ECEF]/12 bg-[#230B1E] hover:border-[#F2798F]/50'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-bold text-[#F7ECEF]">
                            {cl.displayName}
                          </span>
                          {latest && (
                            <span className="font-mono-num font-semibold text-emerald-300">
                              {latest.alignmentScore}%
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-[#D4BAC6]">
                          {cl.email}
                        </p>
                        <p className="mt-1 text-[11px] text-[#F2798F]">
                          Focus: {cl.primaryConcern} &middot; {history.length}{' '}
                          entries
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-8">
              {activeClient ? (
                <div className="space-y-5">
                  <form
                    onSubmit={(e) => void handleSendProgressToClient(e)}
                    className="space-y-4 rounded-xl border border-[#F7ECEF]/14 bg-[#230B1E] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#F7ECEF]/10 pb-3">
                      <div>
                        <h2 className="text-base font-bold text-[#F7ECEF]">
                          Send Alignment Update to {activeClient.displayName}
                        </h2>
                        <p className="text-xs text-[#D4BAC6]">
                          Goal: {activeClient.goalNote || 'Not specified'}
                        </p>
                      </div>
                      <span className="font-mono-num text-xs text-[#F2798F]">
                        {activeClient.email}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      <div>
                        <label className="block text-[11px] text-[#D4BAC6]">
                          Alignment (0–100%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={1}
                          value={progScore}
                          onChange={(e) => setProgScore(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-2.5 py-1.5 font-mono-num text-xs text-[#F7ECEF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#D4BAC6]">
                          Head Drift (mm)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={80}
                          step={1}
                          value={progHeadMm}
                          onChange={(e) =>
                            setProgHeadMm(Number(e.target.value))
                          }
                          className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-2.5 py-1.5 font-mono-num text-xs text-[#F7ECEF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#D4BAC6]">
                          Shoulder Tilt (&deg;)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={25}
                          step={0.1}
                          value={progShoulderDeg}
                          onChange={(e) =>
                            setProgShoulderDeg(Number(e.target.value))
                          }
                          className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-2.5 py-1.5 font-mono-num text-xs text-[#F7ECEF]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#D4BAC6]">
                          Pelvic Tilt (&deg;)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={35}
                          step={0.5}
                          value={progPelvicDeg}
                          onChange={(e) =>
                            setProgPelvicDeg(Number(e.target.value))
                          }
                          className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-2.5 py-1.5 font-mono-num text-xs text-[#F7ECEF]"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[11px] text-[#D4BAC6]">
                          Pain (0–10)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={1}
                          value={progPain}
                          onChange={(e) => setProgPain(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-2.5 py-1.5 font-mono-num text-xs text-[#F7ECEF]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#EAD7DF]">
                        Care Phase
                      </label>
                      <select
                        value={progPhase}
                        onChange={(e) =>
                          setProgPhase(e.target.value as CarePhase)
                        }
                        className="mt-1 w-full rounded-xl border border-[#F7ECEF]/18 bg-[#160612] px-3 py-2 text-xs text-[#F7ECEF]"
                      >
                        <option value="assessment">
                          Phase 1 — Postural Assessment
                        </option>
                        <option value="decompression">
                          Phase 2 — Muscular Decompression
                        </option>
                        <option value="joint_stacking">
                          Phase 3 — Joint Stacking &amp; Re-Alignment
                        </option>
                        <option value="maintenance">
                          Phase 4 — Autonomous Balance &amp; Maintenance
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#EAD7DF]">
                        Clinical Progress Summary (Visible in Client Cabinet)
                      </label>
                      <textarea
                        rows={2}
                        maxLength={1200}
                        value={progSummary}
                        onChange={(e) => setProgSummary(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#F7ECEF]/18 bg-[#160612] px-3 py-2 text-xs text-[#F7ECEF]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#EAD7DF]">
                        Assigned Daily Exercises (One per line, max 6)
                      </label>
                      <textarea
                        rows={3}
                        value={progExercisesText}
                        onChange={(e) => setProgExercisesText(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#F7ECEF]/18 bg-[#160612] px-3 py-2 text-xs text-[#F7ECEF]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={sendingProgress}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9384A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#c52f40] disabled:opacity-60 sm:text-sm"
                    >
                      {progressSentBanner ? (
                        <>
                          <Check className="h-4 w-4" />
                          <span>Sent to Client’s Personal Cabinet</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          <span>
                            {sendingProgress
                              ? 'Sending...'
                              : 'Send Posture Progress Update'}
                          </span>
                        </>
                      )}
                    </button>
                  </form>

                  {/* Client History */}
                  <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-4">
                    <h3 className="text-xs font-bold text-[#F7ECEF]">
                      Recorded Alignment Timeline for {activeClient.displayName}
                    </h3>
                    <div className="mt-3 divide-y divide-[#F7ECEF]/10">
                      {(progressByClient[activeClient.uid] || []).map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-col justify-between gap-1 py-2.5 text-xs sm:flex-row"
                        >
                          <div>
                            <p className="font-semibold text-[#F7ECEF]">
                              {item.authorRole === 'admin'
                                ? 'Sent by Admin'
                                : 'Client Daily Self-Check'}{' '}
                              <span className="font-normal text-[#D4BAC6]">
                                &middot; {formatDateTime(item.createdAtIso)}
                              </span>
                            </p>
                            <p className="text-[#EAD7DF]">{item.summary}</p>
                          </div>
                          <div className="shrink-0 font-mono-num text-[11px] text-[#F2798F]">
                            {item.alignmentScore}% &middot; {item.headOffsetMm}mm
                            &middot; Pain {item.painLevel}/10
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-6 text-xs text-[#D4BAC6]">
                  Select a registered client on the left to view their history
                  and send posture alignment updates.
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. INQUIRIES & DIRECT MESSAGING CRM */}
        {section === 'inquiries' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    'all',
                    'new',
                    'in_review',
                    'replied',
                    'scheduled',
                    'archived',
                  ] as const
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      statusFilter === st
                        ? 'bg-[#D9384A] text-white'
                        : 'border border-[#F7ECEF]/14 bg-[#230B1E] text-[#D4BAC6] hover:text-white'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={leadSearch}
                onChange={(e) => setLeadSearch(e.target.value)}
                placeholder="Search name, contact, area..."
                className="w-full rounded-xl border border-[#F7ECEF]/18 bg-[#230B1E] px-3.5 py-2 text-xs text-[#F7ECEF] sm:w-64"
              />
            </div>

            {filteredLeads.length === 0 ? (
              <div className="rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-6 text-xs text-[#D4BAC6]">
                No client inquiries match the current filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="space-y-2 lg:col-span-4">
                  {filteredLeads.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setSelectedLeadId(l.id)}
                      className={`w-full rounded-xl border p-3.5 text-left text-xs transition-colors ${
                        activeLead?.id === l.id
                          ? 'border-[#E63B51] bg-[#36132E]'
                          : 'border-[#F7ECEF]/12 bg-[#230B1E] hover:border-[#F2798F]/50'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-bold text-[#F7ECEF]">
                          {l.clientName}
                        </span>
                        <span className="font-mono-num text-[11px] text-[#F2798F]">
                          {l.status}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-[#EAD7DF]">
                        {l.contactValue}
                      </p>
                      <p className="mt-1 text-[11px] text-[#D4BAC6]">
                        {l.areas.join(', ')} &middot;{' '}
                        {formatDateTime(l.createdAtIso)}
                      </p>
                    </button>
                  ))}
                </div>

                {activeLead && (
                  <div className="space-y-4 rounded-xl border border-[#F7ECEF]/14 bg-[#230B1E] p-4 sm:p-5 lg:col-span-8">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F7ECEF]/10 pb-3">
                      <div>
                        <h2 className="text-base font-bold text-[#F7ECEF]">
                          {activeLead.clientName}
                        </h2>
                        <p className="text-xs text-[#EAD7DF]">
                          Contact: <strong>{activeLead.contactValue}</strong>{' '}
                          &middot; Format: {activeLead.format} &middot;{' '}
                          {activeLead.clientUid !== 'guest'
                            ? 'Registered Client'
                            : 'Guest Visitor'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!activeLead.contactValue.includes('@') &&
                          activeLead.contactValue.replace(/\D/g, '').length >=
                            7 && (
                            <a
                              href={`https://wa.me/${activeLead.contactValue.replace(
                                /\D/g,
                                ''
                              )}?text=${encodeURIComponent(
                                `Hello ${activeLead.clientName}, thank you for your posture inquiry.`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:border-emerald-300"
                            >
                              <Phone className="h-3.5 w-3.5" />
                              <span>WhatsApp Client</span>
                            </a>
                          )}
                        {activeLead.contactValue.includes('@') && (
                          <a
                            href={`mailto:${activeLead.contactValue}?subject=${encodeURIComponent(
                              'Your Posture Assessment Inquiry — Eli Z. Goetter'
                            )}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-3 py-1.5 text-xs font-semibold text-[#EAD7DF] hover:border-[#F2798F]"
                          >
                            <Mail className="h-3.5 w-3.5 text-[#F2798F]" />
                            <span>Email Client</span>
                          </a>
                        )}
                        {confirmDeleteLeadId !== activeLead.id ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteLeadId(activeLead.id)}
                            className="rounded-lg border border-[#FF8A9B]/30 bg-[#360F1E] p-1.5 text-[#FFB4C0] hover:border-[#FF8A9B]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleDeleteLead(activeLead.id)}
                            className="rounded-lg bg-[#D9384A] px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Confirm Delete
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-[#EAD7DF]">
                      <p>
                        <strong>Selected Areas:</strong>{' '}
                        {activeLead.areas.join(', ')}
                      </p>
                      {activeLead.pathType === 'guided' && (
                        <p>
                          <strong>Pain Profile:</strong> {activeLead.painType}{' '}
                          &middot; {activeLead.painTrigger} &middot;{' '}
                          {activeLead.painDuration}
                        </p>
                      )}
                      {activeLead.clientNote && (
                        <p>
                          <strong>Client Note:</strong> {activeLead.clientNote}
                        </p>
                      )}
                      {activeLead.recommendationSummary && (
                        <p className="text-[#D4BAC6]">
                          <strong>Guided Summary:</strong>{' '}
                          {activeLead.recommendationSummary}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 border-t border-[#F7ECEF]/10 pt-3 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-semibold text-[#D4BAC6]">
                          Workflow Status
                        </label>
                        <select
                          value={editStatus}
                          onChange={(e) =>
                            setEditStatus(e.target.value as LeadStatus)
                          }
                          className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-2.5 py-2 text-xs text-[#F7ECEF]"
                        >
                          <option value="new">new</option>
                          <option value="in_review">in_review</option>
                          <option value="replied">replied</option>
                          <option value="scheduled">scheduled</option>
                          <option value="archived">archived</option>
                        </select>
                      </div>
                      <div className="sm:col-span-8">
                        <label className="block text-[11px] font-semibold text-[#D4BAC6]">
                          Internal Clinical Notes
                        </label>
                        <div className="mt-1 flex gap-2">
                          <input
                            type="text"
                            maxLength={2000}
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="Private clinical note..."
                            className="flex-1 rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-3 py-2 text-xs text-[#F7ECEF]"
                          />
                          <button
                            type="button"
                            disabled={savingLead}
                            onClick={() => void handleSaveLeadMeta()}
                            className="whitespace-nowrap rounded-lg border border-[#F7ECEF]/20 bg-[#33122C] px-3 py-2 text-xs font-semibold text-white hover:border-[#F2798F]"
                          >
                            {savingLead ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Message Thread */}
                    <div className="space-y-2.5 border-t border-[#F7ECEF]/10 pt-3">
                      <h3 className="text-xs font-bold text-[#F7ECEF]">
                        Direct Client Thread ({activeLead.messages.length})
                      </h3>
                      <div className="max-h-48 space-y-2 overflow-y-auto">
                        {activeLead.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`rounded-xl p-2.5 text-xs ${
                              m.senderRole === 'admin'
                                ? 'border border-[#F2798F]/35 bg-[#33122C]'
                                : 'border border-[#F7ECEF]/10 bg-[#160612]'
                            }`}
                          >
                            <p className="font-semibold text-[#F7ECEF]">
                              {m.senderName} &middot; {m.deliveryChannel} &middot;{' '}
                              {formatDateTime(m.createdAtIso)}
                            </p>
                            <p className="mt-1 text-[#EAD7DF]">{m.body}</p>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          maxLength={2000}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Write reply to client’s Personal Cabinet..."
                          className="flex-1 rounded-xl border border-[#F7ECEF]/18 bg-[#160612] px-3 py-2 text-xs text-[#F7ECEF]"
                        />
                        <button
                          type="button"
                          disabled={sendingReply || !replyText.trim()}
                          onClick={() => void handleSendLeadReply('portal')}
                          className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#D9384A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c52f40] disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Send Reply</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 4. SELF-HOSTED WHATSAPP BOT & TELEGRAM BOT ALERTS */}
        {section === 'whatsapp' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={(e) => void handleSaveWhatsAppSettings(e)}
              className="space-y-4 rounded-xl border border-[#F7ECEF]/14 bg-[#230B1E] p-4 sm:p-6 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F7ECEF]/10 pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#F7ECEF]">
                    Instant Bot Alerts (WhatsApp &amp; Telegram)
                  </h2>
                  <p className="text-xs text-[#D4BAC6]">
                    Run your own WhatsApp Bot directly on this server (linked via
                    QR code) or connect an official Telegram Bot — no third-party
                    middlemen.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#F7ECEF]/16 bg-[#160612] px-3 py-2 text-xs font-semibold text-[#F7ECEF]">
                  <input
                    type="checkbox"
                    checked={waEnabled}
                    onChange={(e) => setWaEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#D9384A]"
                  />
                  <span>{waEnabled ? 'Enabled' : 'Disabled'}</span>
                </label>
              </div>

              {/* Event Triggers */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#F7ECEF]/12 bg-[#160612] p-3 text-xs text-[#EAD7DF]">
                  <input
                    type="checkbox"
                    checked={waNotifyLeads}
                    onChange={(e) => setWaNotifyLeads(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#D9384A]"
                  />
                  <div>
                    <p className="font-bold text-[#F7ECEF]">
                      New Posture Inquiries
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#D4BAC6]">
                      Direct requests &amp; Guided Pain Profiler submissions.
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#F7ECEF]/12 bg-[#160612] p-3 text-xs text-[#EAD7DF]">
                  <input
                    type="checkbox"
                    checked={waNotifyRegs}
                    onChange={(e) => setWaNotifyRegs(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#D9384A]"
                  />
                  <div>
                    <p className="font-bold text-[#F7ECEF]">
                      New Client Registrations
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#D4BAC6]">
                      Email &amp; Password sign-ups and first-time Google logins.
                    </p>
                  </div>
                </label>
              </div>

              {/* Bot / Gateway Selector */}
              <div>
                <label className="block text-xs font-semibold text-[#EAD7DF]">
                  Delivery Bot / Channel
                </label>
                <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: 'self_hosted_bot',
                        title: 'WhatsApp Bot (On Server)',
                        sub: 'Scan QR or 8-digit code — Free, 24/7',
                      },
                      {
                        id: 'telegram_bot',
                        title: 'Telegram Bot (@BotFather)',
                        sub: 'Official Telegram Bot — Free, 10 sec',
                      },
                      {
                        id: 'green_api',
                        title: 'Green-API',
                        sub: 'External WhatsApp Cloud instance',
                      },
                      {
                        id: 'meta_cloud',
                        title: 'Meta Cloud API',
                        sub: 'Official WhatsApp Business API',
                      },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setWaProvider(p.id)}
                      className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                        waProvider === p.id
                          ? 'border-[#E63B51] bg-[#36132E] text-white'
                          : 'border-[#F7ECEF]/14 bg-[#160612] text-[#D4BAC6] hover:text-white'
                      }`}
                    >
                      <p className="font-bold">{p.title}</p>
                      <p className="mt-0.5 text-[11px] opacity-80">{p.sub}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Recipient WhatsApp Phone (for WhatsApp channels) */}
              {waProvider !== 'telegram_bot' && (
                <div>
                  <label className="block text-xs font-semibold text-[#EAD7DF]">
                    Recipient WhatsApp Number (with country code)
                  </label>
                  <input
                    type="text"
                    maxLength={28}
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder={
                      waBotStatus.connectedPhone
                        ? `+${waBotStatus.connectedPhone}`
                        : '+79991234567 or +13035550199'
                    }
                    className="mt-1 w-full rounded-xl border border-[#F7ECEF]/18 bg-[#160612] px-3.5 py-2.5 text-sm text-[#F7ECEF] placeholder-[#D4BAC6]/55 focus:border-[#F2798F] focus:outline-none"
                  />
                  {waProvider === 'self_hosted_bot' && (
                    <p className="mt-1 text-[11px] text-[#D4BAC6]">
                      Leave equal to your linked WhatsApp number to send alerts to
                      your own &ldquo;Message Yourself&rdquo; chat, or enter any
                      other number.
                    </p>
                  )}
                </div>
              )}

              {/* 1. EMBEDDED SELF-HOSTED WHATSAPP BOT (RUNS DIRECTLY ON VPS) */}
              {waProvider === 'self_hosted_bot' && (
                <div className="space-y-3.5 rounded-xl border border-[#F7ECEF]/14 bg-[#160612] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Smartphone className="h-4 w-4 text-[#F2798F]" />
                      <span className="font-bold text-[#F7ECEF]">
                        Embedded Server WhatsApp Bot
                      </span>
                    </div>

                    <span
                      className={`rounded-lg px-2.5 py-1 font-mono-num text-[11px] font-semibold ${
                        waBotStatus.state === 'connected'
                          ? 'border border-emerald-400/40 bg-emerald-950/60 text-emerald-300'
                          : waBotStatus.state === 'qr_ready' ||
                            waBotStatus.state === 'connecting'
                          ? 'border border-amber-300/40 bg-amber-950/50 text-amber-200'
                          : 'border border-[#F7ECEF]/16 bg-[#230B1E] text-[#D4BAC6]'
                      }`}
                    >
                      {waBotStatus.state === 'connected' &&
                        `CONNECTED (+${waBotStatus.connectedPhone})`}
                      {waBotStatus.state === 'qr_ready' && 'WAITING FOR SCAN'}
                      {waBotStatus.state === 'connecting' && 'STARTING BOT...'}
                      {waBotStatus.state === 'disconnected' && 'NOT LINKED'}
                    </span>
                  </div>

                  {waBotStatus.lastError && (
                    <p className="rounded-lg border border-[#FF8A9B]/35 bg-[#3B1021] px-3 py-2 text-[11px] text-[#FFD5DC]">
                      {waBotStatus.lastError}
                    </p>
                  )}

                  {waBotStatus.state === 'connected' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-emerald-950/25 p-3">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-emerald-200">
                          Linked to WhatsApp +{waBotStatus.connectedPhone}
                        </p>
                        <p className="text-[11px] text-[#D4BAC6]">
                          Session keys are stored encrypted on your VPS and
                          auto-reconnect after server restarts.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={waBusyBot}
                        onClick={() => void handleDisconnectEmbeddedWaBot()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF8A9B]/35 bg-[#360F1E] px-3 py-1.5 text-xs font-semibold text-[#FFB4C0] hover:border-[#FF8A9B] disabled:opacity-50"
                      >
                        <Unplug className="h-3.5 w-3.5" />
                        <span>Unlink Device</span>
                      </button>
                    </div>
                  )}

                  {waBotStatus.state === 'disconnected' && (
                    <div className="space-y-3">
                      <p className="text-[#D4BAC6]">
                        Click below to launch the WhatsApp bot directly on your
                        server and link your WhatsApp in 10 seconds via QR code
                        (or 8-digit phone code).
                      </p>
                      <button
                        type="button"
                        disabled={waBusyBot}
                        onClick={() => void handleStartEmbeddedWaBot(true)}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                      >
                        <QrCode className="h-4 w-4" />
                        <span>
                          {waBusyBot
                            ? 'Starting Bot...'
                            : 'Start Bot & Generate WhatsApp QR'}
                        </span>
                      </button>
                    </div>
                  )}

                  {(waBotStatus.state === 'connecting' ||
                    waBotStatus.state === 'qr_ready') && (
                    <div className="space-y-4">
                      <div className="flex flex-col items-center gap-4 rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E] p-4 sm:flex-row">
                        <div className="flex h-[248px] w-[248px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-lg">
                          {waBotStatus.qrText ? (
                            <canvas
                              ref={qrCanvasRef}
                              aria-label="WhatsApp Linked Devices QR Code"
                              className="h-full w-full"
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-2 px-4 text-center text-xs font-semibold text-[#230B1E]">
                              <RefreshCw className="h-5 w-5 animate-spin text-[#D9384A]" />
                              <span>Generating live WhatsApp QR...</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 text-[#EAD7DF]">
                          <p className="font-bold text-white">
                            Scan from your phone:
                          </p>
                          <ol className="list-decimal space-y-1 pl-4 text-[11px] text-[#D4BAC6]">
                            <li>Open WhatsApp on your phone.</li>
                            <li>
                              Tap <strong className="text-white">Settings</strong>{' '}
                              (or menu &#8942;) &rarr;{' '}
                              <strong className="text-white">
                                Linked Devices
                              </strong>
                              .
                            </li>
                            <li>
                              Tap{' '}
                              <strong className="text-white">
                                Link a Device
                              </strong>{' '}
                              and point your camera at this QR code.
                            </li>
                          </ol>

                          <div className="flex flex-wrap gap-2 pt-2">
                            <button
                              type="button"
                              disabled={waBusyBot}
                              onClick={() => void handleStartEmbeddedWaBot(true)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-3 py-1.5 text-[11px] font-semibold text-[#EAD7DF] hover:border-[#F2798F]"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>Refresh QR</span>
                            </button>
                            <button
                              type="button"
                              disabled={waBusyBot}
                              onClick={() =>
                                void handleDisconnectEmbeddedWaBot()
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F7ECEF]/14 bg-[#160612] px-3 py-1.5 text-[11px] text-[#D4BAC6] hover:text-white"
                            >
                              <span>Cancel</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Optional 8-digit phone pairing code (no camera needed) */}
                      <div className="space-y-2 rounded-xl border border-[#F7ECEF]/10 bg-[#1D0818] p-3">
                        <p className="font-semibold text-[#EAD7DF]">
                          Opening from your phone? Link with an 8-digit code
                          instead of scanning QR:
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            maxLength={24}
                            value={waPairPhoneInput}
                            onChange={(e) =>
                              setWaPairPhoneInput(e.target.value)
                            }
                            placeholder={
                              waPhone || 'Your WhatsApp number (+79991234567)'
                            }
                            className="flex-1 rounded-lg border border-[#F7ECEF]/18 bg-[#160612] px-3 py-2 text-xs text-[#F7ECEF]"
                          />
                          <button
                            type="button"
                            disabled={waBusyBot}
                            onClick={() => void handleRequestWaPairingCode()}
                            className="whitespace-nowrap rounded-lg border border-[#F2798F]/40 bg-[#33122C] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#F2798F] disabled:opacity-50"
                          >
                            Get 8-Digit Code
                          </button>
                        </div>
                        {waBotStatus.pairingCode && (
                          <div className="mt-2 rounded-lg border border-emerald-400/35 bg-emerald-950/40 p-2.5 text-center">
                            <p className="text-[11px] text-emerald-200">
                              In WhatsApp &rarr; Linked Devices &rarr;{' '}
                              <strong>Link with phone number instead</strong>,
                              enter:
                            </p>
                            <p className="mt-1 font-mono-num text-lg font-bold tracking-widest text-white">
                              {waBotStatus.pairingCode}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 2. OFFICIAL TELEGRAM BOT (@BotFather) */}
              {waProvider === 'telegram_bot' && (
                <div className="space-y-3 rounded-xl border border-[#F7ECEF]/12 bg-[#160612] p-3.5 text-xs">
                  <div className="space-y-1.5 text-[#D4BAC6]">
                    <p className="font-bold text-[#F7ECEF]">
                      Connect a Telegram Bot in 20 seconds:
                    </p>
                    <p>
                      1. Open{' '}
                      <a
                        href="https://t.me/BotFather"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-300 underline hover:text-emerald-200"
                      >
                        <span>@BotFather</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      , send <code className="text-[#F2798F]">/newbot</code>, and
                      paste the HTTP API Token below.
                    </p>
                    <p>
                      2. Open your newly created bot in Telegram, press{' '}
                      <strong className="text-white">Start (/start)</strong>, and
                      click{' '}
                      <strong className="text-white">
                        Auto-Detect My Chat ID
                      </strong>
                      .
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#EAD7DF]">
                      Telegram Bot Token{' '}
                      {waSavedConfig?.hasTelegramBotToken && (
                        <span className="font-normal text-emerald-300">
                          (Saved {waSavedConfig.telegramBotTokenPreview} — leave
                          blank to keep)
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      maxLength={128}
                      value={waTelegramToken}
                      onChange={(e) => setWaTelegramToken(e.target.value)}
                      placeholder={
                        waSavedConfig?.hasTelegramBotToken
                          ? 'Saved on server — enter new token to replace'
                          : '123456789:AAH...'
                      }
                      className="mt-1 w-full rounded-xl border border-[#F7ECEF]/18 bg-[#230B1E] px-3 py-2 text-xs text-[#F7ECEF] focus:border-[#F2798F] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#EAD7DF]">
                      Your Telegram Chat ID
                    </label>
                    <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        maxLength={32}
                        value={waTelegramChatId}
                        onChange={(e) => setWaTelegramChatId(e.target.value)}
                        placeholder="e.g. 482910384"
                        className="flex-1 rounded-xl border border-[#F7ECEF]/18 bg-[#230B1E] px-3 py-2 font-mono-num text-xs text-[#F7ECEF] focus:border-[#F2798F] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={waDetectingTg}
                        onClick={() => void handleDetectTelegramChatId()}
                        className="whitespace-nowrap rounded-xl border border-emerald-400/40 bg-emerald-950/50 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:border-emerald-300 disabled:opacity-50"
                      >
                        {waDetectingTg
                          ? 'Detecting...'
                          : 'Auto-Detect My Chat ID'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. GREEN-API */}
              {waProvider === 'green_api' && (
                <div className="space-y-3 rounded-xl border border-[#F7ECEF]/12 bg-[#160612] p-3.5 text-xs">
                  <p className="text-[#D4BAC6]">
                    Connect via an external{' '}
                    <strong className="text-white">Green-API</strong> instance by
                    pasting <code className="text-[#F2798F]">idInstance</code>{' '}
                    and <code className="text-[#F2798F]">apiTokenInstance</code>.
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#EAD7DF]">
                        API Host (*.api.green-api.com)
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={waGreenHost}
                        onChange={(e) => setWaGreenHost(e.target.value)}
                        placeholder="https://api.green-api.com"
                        className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#230B1E] px-3 py-2 text-xs text-[#F7ECEF]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#EAD7DF]">
                        idInstance
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        value={waGreenInstance}
                        onChange={(e) => setWaGreenInstance(e.target.value)}
                        placeholder="7103123456"
                        className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#230B1E] px-3 py-2 text-xs text-[#F7ECEF]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#EAD7DF]">
                      apiTokenInstance{' '}
                      {waSavedConfig?.hasGreenApiToken && (
                        <span className="font-normal text-emerald-300">
                          (Saved {waSavedConfig.greenApiTokenPreview})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      maxLength={128}
                      value={waGreenToken}
                      onChange={(e) => setWaGreenToken(e.target.value)}
                      placeholder={
                        waSavedConfig?.hasGreenApiToken
                          ? 'Saved on server — enter new token to replace'
                          : 'Paste apiTokenInstance'
                      }
                      className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#230B1E] px-3 py-2 text-xs text-[#F7ECEF]"
                    />
                  </div>
                </div>
              )}

              {/* 4. META CLOUD API */}
              {waProvider === 'meta_cloud' && (
                <div className="space-y-3 rounded-xl border border-[#F7ECEF]/12 bg-[#160612] p-3.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#EAD7DF]">
                      Meta WhatsApp Phone Number ID
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={waMetaPhoneId}
                      onChange={(e) => setWaMetaPhoneId(e.target.value)}
                      placeholder="109876543210123"
                      className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#230B1E] px-3 py-2 text-xs text-[#F7ECEF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#EAD7DF]">
                      Permanent Access Token{' '}
                      {waSavedConfig?.hasMetaAccessToken && (
                        <span className="font-normal text-emerald-300">
                          (Saved {waSavedConfig.metaAccessTokenPreview})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      maxLength={512}
                      value={waMetaToken}
                      onChange={(e) => setWaMetaToken(e.target.value)}
                      placeholder={
                        waSavedConfig?.hasMetaAccessToken
                          ? 'Saved on server — enter new token to replace'
                          : 'EAAG...'
                      }
                      className="mt-1 w-full rounded-lg border border-[#F7ECEF]/18 bg-[#230B1E] px-3 py-2 text-xs text-[#F7ECEF]"
                    />
                  </div>
                </div>
              )}

              {waFeedback && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    waFeedback.ok
                      ? 'border-emerald-400/40 bg-emerald-950/45 text-emerald-200'
                      : 'border-[#FF8A9B]/40 bg-[#4A1228] text-[#FFD5DC]'
                  }`}
                >
                  {waFeedback.text}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={savingWa || testingWa}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D9384A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#c52f40] disabled:opacity-60"
                >
                  <Check className="h-4 w-4" />
                  <span>{savingWa ? 'Saving...' : 'Save Settings'}</span>
                </button>

                <button
                  type="button"
                  disabled={savingWa || testingWa}
                  onClick={() => void handleTestWhatsApp()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#F7ECEF]/20 bg-[#160612] px-4 py-2.5 text-xs font-semibold text-[#F7ECEF] hover:border-[#F2798F] disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5 text-[#F2798F]" />
                  <span>
                    {testingWa
                      ? 'Sending Test...'
                      : 'Save & Send Test Alert'}
                  </span>
                </button>
              </div>
            </form>

            {/* Delivery Log */}
            <div className="rounded-xl border border-[#F7ECEF]/14 bg-[#230B1E] p-4 sm:p-6 lg:col-span-5">
              <h2 className="text-base font-bold text-[#F7ECEF]">
                Recent Bot Delivery Log
              </h2>
              <p className="mt-0.5 text-xs text-[#D4BAC6]">
                Last 40 outgoing registration &amp; inquiry alerts
              </p>

              {waLogs.length === 0 ? (
                <div className="mt-4 rounded-xl border border-[#F7ECEF]/10 bg-[#160612] p-5 text-xs text-[#D4BAC6]">
                  No bot alerts sent yet. Pair your WhatsApp Bot via QR (or
                  connect a Telegram Bot) and click &ldquo;Save &amp; Send Test
                  Alert&rdquo; to verify delivery.
                </div>
              ) : (
                <div className="mt-4 max-h-[480px] space-y-2 overflow-y-auto">
                  {waLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-[#F7ECEF]/10 bg-[#160612] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#F7ECEF]">
                          {entry.eventType === 'new_lead' && 'Posture Inquiry'}
                          {entry.eventType === 'new_registration' &&
                            'Client Registration'}
                          {entry.eventType === 'test' && 'Test Alert'}
                        </span>
                        <span
                          className={`font-mono-num text-[11px] font-semibold ${
                            entry.ok ? 'text-emerald-300' : 'text-[#FF8A9B]'
                          }`}
                        >
                          {entry.ok ? 'SENT' : 'FAILED'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#EAD7DF]">
                        {entry.detail}
                      </p>
                      <p className="mt-1 font-mono-num text-[10px] text-[#D4BAC6]">
                        {entry.provider} &middot; {entry.recipientMasked} &middot;{' '}
                        {formatDateTime(entry.createdAtIso)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 5. VISITORS & SESSION LOG */}
        {section === 'visitors' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Events' },
                  { id: 'page_visit', label: 'Page Visits' },
                  {
                    id: 'recommendations_generated',
                    label: 'Pain Profiler Runs',
                  },
                  {
                    id: 'condition_inspected',
                    label: 'Spinal Deformity Views',
                  },
                  { id: 'client_registered', label: 'Client Sign-Ins' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setVisitEventFilter(f.id)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    visitEventFilter === f.id
                      ? 'bg-[#D9384A] text-white'
                      : 'border border-[#F7ECEF]/14 bg-[#230B1E] text-[#D4BAC6] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#F7ECEF]/12 bg-[#230B1E]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#F7ECEF]/12 bg-[#1A0716] text-[#D4BAC6]">
                  <tr>
                    <th className="px-3.5 py-2.5">Timestamp</th>
                    <th className="px-3.5 py-2.5">Visitor</th>
                    <th className="px-3.5 py-2.5">Event</th>
                    <th className="px-3.5 py-2.5">Area / Condition</th>
                    <th className="px-3.5 py-2.5">Device</th>
                    <th className="px-3.5 py-2.5">Referrer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7ECEF]/8">
                  {filteredVisits.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-3.5 py-6 text-center text-[#D4BAC6]"
                      >
                        No session events recorded for this filter yet.
                      </td>
                    </tr>
                  ) : (
                    filteredVisits.slice(0, 120).map((v) => (
                      <tr key={v.id} className="hover:bg-[#2C0F25]">
                        <td className="whitespace-nowrap px-3.5 py-2.5 font-mono-num text-[#D4BAC6]">
                          {formatDateTime(v.createdAtIso)}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5">
                          {v.visitorType === 'client'
                            ? 'Registered Client'
                            : 'Guest'}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 font-semibold text-[#F7ECEF]">
                          {v.eventType}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-[#F2798F]">
                          {v.conditionId && v.conditionId !== 'none'
                            ? v.conditionId
                            : v.focusArea}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-[#EAD7DF]">
                          {v.deviceType}
                        </td>
                        <td className="max-w-[180px] truncate px-3.5 py-2.5 font-mono-num text-[#D4BAC6]">
                          {v.referrerHost}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
