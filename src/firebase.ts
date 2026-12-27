import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

// -----------------------------------------------------------------------------
// In-Memory Direct Email/Password Client Session (Never stored in localStorage)
// -----------------------------------------------------------------------------
export interface DirectClientSession {
  uid: string;
  email: string;
  displayName: string;
  token: string;
}

let activeDirectSession: DirectClientSession | null = null;
const directListeners = new Set<(sess: DirectClientSession | null) => void>();

export function getDirectClientSession(): DirectClientSession | null {
  return activeDirectSession;
}

function setDirectClientSession(next: DirectClientSession | null): void {
  activeDirectSession = next;
  directListeners.forEach((fn) => fn(next));
}

export function subscribeDirectClientSession(
  listener: (sess: DirectClientSession | null) => void
): () => void {
  directListeners.add(listener);
  listener(activeDirectSession);
  return () => {
    directListeners.delete(listener);
  };
}

export async function registerClientWithEmail(params: {
  displayName: string;
  email: string;
  password: string;
}): Promise<DirectClientSession> {
  const resp = await fetch('/api/client/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as {
    token?: string;
    profile?: ClientProfileSummary;
    error?: string;
  };
  if (!resp.ok || !data.token || !data.profile) {
    throw new Error(data.error || 'Could not create account.');
  }
  const sess: DirectClientSession = {
    uid: data.profile.uid,
    email: data.profile.email,
    displayName: data.profile.displayName,
    token: data.token,
  };
  setDirectClientSession(sess);
  void logClientRegisteredByIdOnce(sess.uid);
  return sess;
}

export async function loginClientWithEmail(params: {
  email: string;
  password: string;
}): Promise<DirectClientSession> {
  const resp = await fetch('/api/client/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as {
    token?: string;
    profile?: ClientProfileSummary;
    error?: string;
  };
  if (!resp.ok || !data.token || !data.profile) {
    throw new Error(data.error || 'Invalid email or password.');
  }
  const sess: DirectClientSession = {
    uid: data.profile.uid,
    email: data.profile.email,
    displayName: data.profile.displayName,
    token: data.token,
  };
  setDirectClientSession(sess);
  return sess;
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  setDirectClientSession(null);
  void logClientRegisteredByIdOnce(cred.user.uid);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  if (activeDirectSession) {
    const tok = activeDirectSession.token;
    setDirectClientSession(null);
    try {
      await fetch('/api/client/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok}` },
      });
    } catch {
      // Non-blocking
    }
  }
  if (auth.currentUser) {
    await signOut(auth);
  }
}

async function resolveClientBearerToken(
  user: User | null
): Promise<string | null> {
  if (activeDirectSession) {
    return activeDirectSession.token;
  }
  if (user) {
    return user.getIdToken();
  }
  return null;
}

// -----------------------------------------------------------------------------
// Cookie Consent & Privacy Preferences
// -----------------------------------------------------------------------------
export interface CookieConsentPreferences {
  decided: boolean;
  essential: true;
  analytics: boolean;
  updatedAtIso: string;
}

const COOKIE_CONSENT_KEY = 'eli_cookie_consent_v1';

export function getCookieConsent(): CookieConsentPreferences {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CookieConsentPreferences>;
      return {
        decided: Boolean(parsed.decided),
        essential: true,
        analytics: parsed.analytics !== false,
        updatedAtIso:
          typeof parsed.updatedAtIso === 'string'
            ? parsed.updatedAtIso
            : new Date().toISOString(),
      };
    }
  } catch {
    // Ignore storage read restrictions
  }
  return {
    decided: false,
    essential: true,
    analytics: true,
    updatedAtIso: '',
  };
}

export function saveCookieConsent(
  analytics: boolean
): CookieConsentPreferences {
  const next: CookieConsentPreferences = {
    decided: true,
    essential: true,
    analytics,
    updatedAtIso: new Date().toISOString(),
  };
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(next));
    window.dispatchEvent(
      new CustomEvent<CookieConsentPreferences>('eli-cookie-consent-updated', {
        detail: next,
      })
    );
  } catch {
    // Ignore storage write restrictions
  }
  return next;
}

function isAnalyticsPermitted(): boolean {
  const prefs = getCookieConsent();
  if (prefs.decided && !prefs.analytics) return false;
  return true;
}

// -----------------------------------------------------------------------------
// Sanitization & Telemetry Helpers
// -----------------------------------------------------------------------------
const VALID_BODY_AREA_IDS = new Set([
  'neck-jaw',
  'uneven-shoulders',
  'upper-back',
  'breath-ribcage',
  'lower-back',
  'hips-pelvis',
  'knees-thighs',
  'ankles-gait',
]);

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function sanitizeSafeId(val: string, fallback: string): string {
  const cleaned = val.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned.length >= 6 ? cleaned : fallback;
}

export function getOrCreateVisitorSessionId(): string {
  const key = 'eli_visitor_session_id';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      return existing;
    }
    const generated = `sess_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 10)}`;
    const safe = sanitizeSafeId(generated, 'sess_default_01');
    sessionStorage.setItem(key, safe);
    return safe;
  } catch {
    return 'sess_fallback_01';
  }
}

function detectDeviceType(): 'desktop' | 'mobile' | 'tablet' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function detectReferrerHost(): string {
  if (typeof document === 'undefined' || !document.referrer) return 'direct';
  try {
    const host = new URL(document.referrer).hostname;
    return clampStr(host || 'direct', 120) || 'direct';
  } catch {
    return 'direct';
  }
}

async function postTelemetryEvent(params: {
  user: User | null;
  eventType:
    | 'page_visit'
    | 'recommendations_generated'
    | 'condition_inspected'
    | 'client_registered';
  focusArea: string;
  conditionId?: string;
}): Promise<void> {
  if (!isAnalyticsPermitted()) return;

  const clientUid =
    activeDirectSession?.uid ||
    (params.user && params.user.emailVerified ? params.user.uid : '');
  const isClient = Boolean(clientUid);
  const sessionId = getOrCreateVisitorSessionId();
  const visitorType = isClient ? ('client' as const) : ('guest' as const);
  const visitorUid = isClient ? clientUid : 'guest';
  const safeFocusArea = VALID_BODY_AREA_IDS.has(params.focusArea)
    ? params.focusArea
    : 'none';
  const deviceType = detectDeviceType();
  const referrerHost = detectReferrerHost();

  try {
    await fetch('/api/telemetry/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        visitorType,
        visitorUid,
        eventType: params.eventType,
        focusArea: safeFocusArea,
        conditionId: params.conditionId || 'none',
        deviceType,
        referrerHost,
      }),
    });
  } catch {
    // Non-blocking
  }

  try {
    await addDoc(collection(db, 'visits'), {
      sessionId,
      visitorType,
      visitorUid:
        params.user && params.user.emailVerified ? params.user.uid : 'guest',
      eventType: params.eventType,
      focusArea: safeFocusArea,
      deviceType,
      referrerHost,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking mirror
  }
}

export async function logSessionVisitOnce(user: User | null): Promise<void> {
  if (!isAnalyticsPermitted()) return;
  const guardKey = 'eli_visit_logged_v2';
  try {
    if (sessionStorage.getItem(guardKey) === '1') return;
    sessionStorage.setItem(guardKey, '1');
  } catch {
    return;
  }
  await postTelemetryEvent({
    user,
    eventType: 'page_visit',
    focusArea: 'none',
  });
}

export async function logRecommendationGeneratedOnce(
  focusArea: string,
  user: User | null
): Promise<void> {
  if (!VALID_BODY_AREA_IDS.has(focusArea) || !isAnalyticsPermitted()) return;
  const guardKey = `eli_rec_logged_${focusArea}`;
  try {
    if (sessionStorage.getItem(guardKey) === '1') return;
    sessionStorage.setItem(guardKey, '1');
  } catch {
    return;
  }
  await postTelemetryEvent({
    user,
    eventType: 'recommendations_generated',
    focusArea,
  });
}

export async function logConditionInspectedOnce(
  conditionId: string,
  focusArea: string,
  user: User | null
): Promise<void> {
  if (!isAnalyticsPermitted()) return;
  const guardKey = `eli_cond_logged_${conditionId}`;
  try {
    if (sessionStorage.getItem(guardKey) === '1') return;
    sessionStorage.setItem(guardKey, '1');
  } catch {
    return;
  }
  await postTelemetryEvent({
    user,
    eventType: 'condition_inspected',
    focusArea,
    conditionId,
  });
}

async function logClientRegisteredByIdOnce(uid: string): Promise<void> {
  if (!uid || !isAnalyticsPermitted()) return;
  const guardKey = `eli_reg_logged_${uid}`;
  try {
    if (sessionStorage.getItem(guardKey) === '1') return;
    sessionStorage.setItem(guardKey, '1');
  } catch {
    return;
  }
  await postTelemetryEvent({
    user: auth.currentUser,
    eventType: 'client_registered',
    focusArea: 'none',
  });
}

// -----------------------------------------------------------------------------
// Domain Types
// -----------------------------------------------------------------------------
export type LeadPathType = 'direct' | 'guided';
export type LeadFormat = 'online' | 'in-person' | 'unsure' | 'partnership';
export type LeadStatus =
  | 'new'
  | 'in_review'
  | 'replied'
  | 'scheduled'
  | 'archived';

export type PainType =
  | 'unspecified'
  | 'stiffness'
  | 'aching_load'
  | 'asymmetry_pull'
  | 'restricted_motion'
  | 'sharp_acute';

export type PainTrigger =
  | 'unspecified'
  | 'desk_work'
  | 'standing_walking'
  | 'morning_stiffness'
  | 'sport_training'
  | 'old_injury';

export type PainDuration = 'unspecified' | 'days' | 'weeks' | 'months_years';

export type CarePhase =
  | 'assessment'
  | 'decompression'
  | 'joint_stacking'
  | 'maintenance';

export interface PortalLeadMessage {
  id: string;
  leadId: string;
  senderUid: string;
  senderRole: 'admin' | 'client';
  senderName: string;
  body: string;
  deliveryChannel: 'portal' | 'email_logged';
  createdAtIso: string;
}

export interface PortalLeadRecord {
  id: string;
  clientUid: string;
  clientEmail?: string;
  visitorSessionId: string;
  pathType: LeadPathType;
  primaryArea: string;
  areas: string[];
  format: LeadFormat;
  clientName: string;
  contactValue: string;
  location: string;
  painType: PainType | string;
  painTrigger: PainTrigger | string;
  painDuration: PainDuration | string;
  clientNote: string;
  recommendationSummary: string;
  status: LeadStatus;
  adminNotes: string;
  createdAtIso: string;
  updatedAtIso: string;
  messages: PortalLeadMessage[];
}

export interface ClientProfileSummary {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  primaryConcern: string;
  goalNote: string;
  joinedAtIso: string;
  lastSeenAtIso: string;
}

export interface PostureProgressSnapshot {
  id: string;
  clientUid: string;
  authorRole: 'admin' | 'client';
  authorName: string;
  alignmentScore: number;
  headOffsetMm: number;
  shoulderTiltDeg: number;
  pelvicTiltDeg: number;
  painLevel: number;
  phase: CarePhase;
  summary: string;
  exercises: string[];
  completedExercisesCount: number;
  createdAtIso: string;
}

export interface AnalyticsVisitRecord {
  id: string;
  sessionId: string;
  visitorType: 'guest' | 'client';
  visitorUid: string;
  eventType:
    | 'page_visit'
    | 'recommendations_generated'
    | 'condition_inspected'
    | 'client_registered';
  focusArea: string;
  conditionId: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  referrerHost: string;
  createdAtIso: string;
}

export interface CreateLeadInput {
  user: User | null;
  pathType: LeadPathType;
  primaryArea: string;
  areas: string[];
  format: LeadFormat;
  clientName: string;
  contactValue: string;
  location?: string;
  painType?: PainType;
  painTrigger?: PainTrigger;
  painDuration?: PainDuration;
  clientNote?: string;
  recommendationSummary?: string;
}

export async function submitLeadInquiry(
  input: CreateLeadInput
): Promise<string> {
  const validAreas = Array.from(
    new Set(input.areas.filter((a) => VALID_BODY_AREA_IDS.has(a)))
  ).slice(0, 8);
  const safePrimary = VALID_BODY_AREA_IDS.has(input.primaryArea)
    ? input.primaryArea
    : validAreas[0] || 'lower-back';
  if (validAreas.length === 0) {
    validAreas.push(safePrimary);
  }

  const isVerifiedFirebaseClient = Boolean(
    input.user && input.user.emailVerified
  );
  const visitorSessionId = getOrCreateVisitorSessionId();
  const safeName = clampStr(input.clientName, 100) || 'Client';
  const safeContact = clampStr(input.contactValue, 160);
  const safeLocation = clampStr(input.location || '', 120);
  const safePainType = input.painType || ('unspecified' as const);
  const safePainTrigger = input.painTrigger || ('unspecified' as const);
  const safePainDuration = input.painDuration || ('unspecified' as const);
  const safeNote = clampStr(input.clientNote || '', 1500);
  const safeRecSummary = clampStr(input.recommendationSummary || '', 1800);

  // 1. Primary guaranteed save to server practice store (/api/leads)
  let serverLeadId = '';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const bearer = await resolveClientBearerToken(input.user);
  if (bearer) {
    headers.Authorization = `Bearer ${bearer}`;
  }

  const apiResp = await fetch('/api/leads', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      visitorSessionId,
      pathType: input.pathType,
      primaryArea: safePrimary,
      areas: validAreas,
      format: input.format,
      clientName: safeName,
      contactValue: safeContact,
      location: safeLocation,
      painType: safePainType,
      painTrigger: safePainTrigger,
      painDuration: safePainDuration,
      clientNote: safeNote,
      recommendationSummary: safeRecSummary,
    }),
  });
  if (!apiResp.ok) {
    throw new Error('Could not send request. Please check your details.');
  }
  const apiJson = (await apiResp.json()) as { id?: string };
  serverLeadId = apiJson.id || '';

  // 2. Non-blocking mirror to Firestore when reachable
  try {
    await addDoc(collection(db, 'leads'), {
      clientUid:
        isVerifiedFirebaseClient && input.user ? input.user.uid : 'guest',
      visitorSessionId,
      pathType: input.pathType,
      primaryArea: safePrimary,
      areas: validAreas,
      format: input.format,
      clientName: safeName,
      contactValue: safeContact,
      location: safeLocation,
      painType: safePainType,
      painTrigger: safePainTrigger,
      painDuration: safePainDuration,
      clientNote: safeNote,
      recommendationSummary: safeRecSummary,
      status: 'new' as const,
      adminNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Primary server store succeeded; ignore regional/offline Firestore error
  }

  return serverLeadId;
}

// -----------------------------------------------------------------------------
// Authenticated Client Personal Progress Cabinet API + Optional Firestore Sync
// -----------------------------------------------------------------------------
export interface ClientCabinetSyncResponse {
  profile: ClientProfileSummary;
  progress: PostureProgressSnapshot[];
  leads: PortalLeadRecord[];
}

export async function syncClientCabinet(
  user: User | null,
  updates?: {
    displayName?: string;
    primaryConcern?: string;
    goalNote?: string;
  }
): Promise<ClientCabinetSyncResponse> {
  const bearer = await resolveClientBearerToken(user);
  if (!bearer) {
    throw new Error('Please sign in to open your personal cabinet.');
  }

  if (user && user.emailVerified && !activeDirectSession) {
    const ref = doc(db, 'client_profiles', user.uid);
    try {
      const snap = await getDoc(ref);
      const displayName =
        clampStr(updates?.displayName || user.displayName || 'Client', 100) ||
        'Client';
      const primaryConcern =
        clampStr(updates?.primaryConcern || '', 64) ||
        (snap.exists()
          ? String(snap.data().primaryConcern || 'lower-back')
          : 'lower-back');
      const goalNote =
        updates?.goalNote !== undefined
          ? clampStr(updates.goalNote, 400)
          : snap.exists()
          ? String(snap.data().goalNote || '')
          : 'Restore effortless spinal alignment and reduce daily tension.';

      if (!snap.exists()) {
        await setDoc(ref, {
          uid: user.uid,
          email: clampStr(user.email || 'client@google.user', 160),
          displayName,
          primaryConcern,
          goalNote,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (updates) {
        await updateDoc(ref, {
          displayName,
          primaryConcern,
          goalNote,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-blocking Firestore mirror
    }
  }

  const resp = await fetch('/api/client/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify(updates || {}),
  });
  if (!resp.ok) {
    throw new Error('Could not synchronize your personal cabinet.');
  }
  return (await resp.json()) as ClientCabinetSyncResponse;
}

export async function submitClientSelfCheckIn(
  user: User | null,
  input: {
    painLevel: number;
    completedExercisesCount: number;
    summary: string;
    latestSnapshot?: PostureProgressSnapshot;
  }
): Promise<PostureProgressSnapshot[]> {
  const bearer = await resolveClientBearerToken(user);
  if (!bearer) {
    throw new Error('Please sign in to save your check-in.');
  }

  const resp = await fetch('/api/client/check-in', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearer}`,
    },
    body: JSON.stringify({
      painLevel: input.painLevel,
      completedExercisesCount: input.completedExercisesCount,
      summary: input.summary,
    }),
  });
  if (!resp.ok) {
    throw new Error('Could not save daily check-in.');
  }
  const data = (await resp.json()) as {
    entry: PostureProgressSnapshot;
    progress: PostureProgressSnapshot[];
  };

  if (user && user.emailVerified && !activeDirectSession) {
    try {
      await addDoc(collection(db, 'client_profiles', user.uid, 'progress'), {
        clientUid: user.uid,
        authorRole: 'client' as const,
        authorName: clampStr(user.displayName || 'Client', 100) || 'Client',
        alignmentScore: data.entry.alignmentScore,
        headOffsetMm: data.entry.headOffsetMm,
        shoulderTiltDeg: data.entry.shoulderTiltDeg,
        pelvicTiltDeg: data.entry.pelvicTiltDeg,
        painLevel: data.entry.painLevel,
        phase: data.entry.phase,
        summary:
          clampStr(data.entry.summary, 1200) || 'Daily posture check-in.',
        exercises: data.entry.exercises.slice(0, 6),
        completedExercisesCount: data.entry.completedExercisesCount,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking Firestore mirror
    }
  }

  return data.progress;
}

export async function sendClientPortalReply(
  user: User | null,
  leadId: string,
  body: string
): Promise<PortalLeadMessage> {
  const bearer = await resolveClientBearerToken(user);
  if (!bearer) {
    throw new Error('Please sign in to send a message.');
  }
  const resp = await fetch(
    `/api/client/leads/${encodeURIComponent(leadId)}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearer}`,
      },
      body: JSON.stringify({ body: clampStr(body, 2000) }),
    }
  );
  if (!resp.ok) {
    throw new Error('Could not send message.');
  }
  const json = (await resp.json()) as { message: PortalLeadMessage };
  return json.message;
}

export async function exportClientPersonalDataJson(
  user: User | null
): Promise<string> {
  const bearer = await resolveClientBearerToken(user);
  if (!bearer) {
    throw new Error('Please sign in to export your data.');
  }
  const resp = await fetch('/api/client/export', {
    headers: { Authorization: `Bearer ${bearer}` },
  });
  if (!resp.ok) {
    throw new Error('Could not export personal data.');
  }
  const payload = await resp.json();
  return JSON.stringify(payload, null, 2);
}

export async function deleteClientPersonalData(
  user: User | null
): Promise<void> {
  const bearer = await resolveClientBearerToken(user);
  if (!bearer) {
    throw new Error('Please sign in to manage your account.');
  }
  const resp = await fetch('/api/client/account', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${bearer}` },
  });
  if (!resp.ok) {
    throw new Error('Could not delete server account records.');
  }
  if (user && user.emailVerified && !activeDirectSession) {
    try {
      await deleteDoc(doc(db, 'client_profiles', user.uid));
    } catch {
      // Ignore if already absent
    }
  }
  await signOutUser();
}

// -----------------------------------------------------------------------------
// Login & Password Admin Panel API Helpers (Memory-Only Bearer Token)
// -----------------------------------------------------------------------------
export interface AdminAuthStatus {
  configured: boolean;
}

export async function getAdminAuthStatus(): Promise<AdminAuthStatus> {
  const resp = await fetch('/api/admin/auth-status');
  if (!resp.ok) {
    return { configured: false };
  }
  return (await resp.json()) as AdminAuthStatus;
}

export async function setupAdminCredentials(
  username: string,
  password: string
): Promise<{ token: string; username: string }> {
  const resp = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = (await resp.json()) as {
    token?: string;
    username?: string;
    error?: string;
  };
  if (!resp.ok || !data.token) {
    throw new Error(data.error || 'Could not initialize admin credentials.');
  }
  return { token: data.token, username: data.username || username };
}

export async function loginAdminWithPassword(
  username: string,
  password: string
): Promise<{ token: string; username: string }> {
  const resp = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = (await resp.json()) as {
    token?: string;
    username?: string;
    error?: string;
  };
  if (!resp.ok || !data.token) {
    throw new Error(data.error || 'Invalid login or password.');
  }
  return { token: data.token, username: data.username || username };
}

export async function logoutAdminSession(token: string): Promise<void> {
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Non-blocking
  }
}

export type WhatsAppProviderType =
  | 'self_hosted_bot'
  | 'telegram_bot'
  | 'green_api'
  | 'meta_cloud';

export interface EmbeddedWhatsAppBotStatus {
  state: 'disconnected' | 'connecting' | 'qr_ready' | 'connected';
  connectedPhone: string;
  qrText: string;
  qrDataUrl: string;
  pairingCode: string;
  lastError: string;
}

export interface AdminWhatsAppConfig {
  enabled: boolean;
  provider: WhatsAppProviderType;
  recipientPhone: string;
  notifyNewLeads: boolean;
  notifyNewRegistrations: boolean;
  hasTelegramBotToken: boolean;
  telegramBotTokenPreview: string;
  telegramChatId: string;
  greenApiHost: string;
  greenIdInstance: string;
  hasGreenApiToken: boolean;
  greenApiTokenPreview: string;
  metaPhoneNumberId: string;
  hasMetaAccessToken: boolean;
  metaAccessTokenPreview: string;
  updatedAtIso: string;
}

export interface WhatsAppDeliveryLogEntry {
  id: string;
  eventType: 'new_lead' | 'new_registration' | 'test';
  provider: WhatsAppProviderType;
  recipientMasked: string;
  ok: boolean;
  detail: string;
  createdAtIso: string;
}

export interface AdminDashboardPayload {
  visits: AnalyticsVisitRecord[];
  leads: PortalLeadRecord[];
  clients: ClientProfileSummary[];
  progressByClient: Record<string, PostureProgressSnapshot[]>;
  whatsappConfig?: AdminWhatsAppConfig;
  whatsappLogs?: WhatsAppDeliveryLogEntry[];
  whatsappBotStatus?: EmbeddedWhatsAppBotStatus;
}

export async function fetchAdminDashboardData(
  token: string
): Promise<AdminDashboardPayload> {
  const resp = await fetch('/api/admin/dashboard', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (resp.status === 401) {
    throw new Error('UNAUTHORIZED');
  }
  if (!resp.ok) {
    throw new Error('Failed to load admin analytics.');
  }
  return (await resp.json()) as AdminDashboardPayload;
}

export async function fetchEmbeddedWhatsAppBotStatus(token: string): Promise<{
  whatsappBotStatus: EmbeddedWhatsAppBotStatus;
  whatsappConfig: AdminWhatsAppConfig;
}> {
  const resp = await fetch('/api/admin/whatsapp/bot/status', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) {
    throw new Error('Failed to check WhatsApp Bot status.');
  }
  return (await resp.json()) as {
    whatsappBotStatus: EmbeddedWhatsAppBotStatus;
    whatsappConfig: AdminWhatsAppConfig;
  };
}

export async function connectEmbeddedWhatsAppBot(
  token: string,
  reset = false
): Promise<EmbeddedWhatsAppBotStatus> {
  const resp = await fetch('/api/admin/whatsapp/bot/connect', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ reset }),
  });
  if (!resp.ok) {
    throw new Error('Failed to start embedded WhatsApp Bot.');
  }
  const data = (await resp.json()) as {
    whatsappBotStatus: EmbeddedWhatsAppBotStatus;
  };
  return data.whatsappBotStatus;
}

export async function requestEmbeddedWhatsAppPairingCode(
  token: string,
  phone: string
): Promise<{
  pairingCode: string;
  whatsappBotStatus: EmbeddedWhatsAppBotStatus;
}> {
  const resp = await fetch('/api/admin/whatsapp/bot/pair-code', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ phone }),
  });
  const data = (await resp.json()) as {
    pairingCode?: string;
    whatsappBotStatus?: EmbeddedWhatsAppBotStatus;
    error?: string;
  };
  if (!resp.ok || !data.pairingCode || !data.whatsappBotStatus) {
    throw new Error(data.error || 'Could not generate pairing code.');
  }
  return {
    pairingCode: data.pairingCode,
    whatsappBotStatus: data.whatsappBotStatus,
  };
}

export async function disconnectEmbeddedWhatsAppBot(
  token: string
): Promise<EmbeddedWhatsAppBotStatus> {
  const resp = await fetch('/api/admin/whatsapp/bot/disconnect', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) {
    throw new Error('Failed to disconnect WhatsApp Bot.');
  }
  const data = (await resp.json()) as {
    whatsappBotStatus: EmbeddedWhatsAppBotStatus;
  };
  return data.whatsappBotStatus;
}

export async function detectTelegramBotChatId(
  token: string,
  telegramBotToken?: string
): Promise<{
  chatId: string;
  chatLabel: string;
  whatsappConfig: AdminWhatsAppConfig;
}> {
  const resp = await fetch('/api/admin/whatsapp/telegram-detect', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ telegramBotToken }),
  });
  const data = (await resp.json()) as {
    chatId?: string;
    chatLabel?: string;
    whatsappConfig?: AdminWhatsAppConfig;
    error?: string;
  };
  if (!resp.ok || !data.chatId || !data.whatsappConfig) {
    throw new Error(data.error || 'Could not auto-detect Telegram Chat ID.');
  }
  return {
    chatId: data.chatId,
    chatLabel: data.chatLabel || data.chatId,
    whatsappConfig: data.whatsappConfig,
  };
}

export async function saveAdminWhatsAppConfig(
  token: string,
  input: {
    enabled: boolean;
    provider: WhatsAppProviderType;
    recipientPhone: string;
    notifyNewLeads: boolean;
    notifyNewRegistrations: boolean;
    telegramBotToken?: string;
    telegramChatId?: string;
    greenApiHost?: string;
    greenIdInstance?: string;
    greenApiToken?: string;
    metaPhoneNumberId?: string;
    metaAccessToken?: string;
  }
): Promise<{
  whatsappConfig: AdminWhatsAppConfig;
  whatsappLogs: WhatsAppDeliveryLogEntry[];
  whatsappBotStatus?: EmbeddedWhatsAppBotStatus;
}> {
  const resp = await fetch('/api/admin/whatsapp', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!resp.ok) {
    throw new Error('Failed to save notification settings.');
  }
  return (await resp.json()) as {
    whatsappConfig: AdminWhatsAppConfig;
    whatsappLogs: WhatsAppDeliveryLogEntry[];
    whatsappBotStatus?: EmbeddedWhatsAppBotStatus;
  };
}

export async function sendAdminWhatsAppTest(token: string): Promise<{
  ok: boolean;
  detail: string;
  whatsappLogs: WhatsAppDeliveryLogEntry[];
}> {
  const resp = await fetch('/api/admin/whatsapp/test', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) {
    throw new Error('Failed to trigger test alert.');
  }
  return (await resp.json()) as {
    ok: boolean;
    detail: string;
    whatsappLogs: WhatsAppDeliveryLogEntry[];
  };
}

export async function updateAdminLeadRecord(
  token: string,
  leadId: string,
  status: LeadStatus,
  adminNotes: string
): Promise<PortalLeadRecord> {
  const resp = await fetch(`/api/admin/leads/${encodeURIComponent(leadId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status, adminNotes }),
  });
  if (!resp.ok) {
    throw new Error('Failed to save lead status.');
  }
  const data = (await resp.json()) as { lead: PortalLeadRecord };
  return data.lead;
}

export async function deleteAdminLeadRecord(
  token: string,
  leadId: string
): Promise<void> {
  const resp = await fetch(`/api/admin/leads/${encodeURIComponent(leadId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) {
    throw new Error('Failed to delete lead.');
  }
}

export async function sendAdminLeadReply(
  token: string,
  leadId: string,
  body: string,
  deliveryChannel: 'portal' | 'email_logged'
): Promise<PortalLeadRecord> {
  const resp = await fetch(
    `/api/admin/leads/${encodeURIComponent(leadId)}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ body, deliveryChannel }),
    }
  );
  if (!resp.ok) {
    throw new Error('Failed to send reply.');
  }
  const data = (await resp.json()) as { lead: PortalLeadRecord };
  return data.lead;
}

export async function sendAdminClientProgress(
  token: string,
  clientUid: string,
  payload: {
    alignmentScore: number;
    headOffsetMm: number;
    shoulderTiltDeg: number;
    pelvicTiltDeg: number;
    painLevel: number;
    phase: CarePhase;
    summary: string;
    exercises: string[];
  }
): Promise<PostureProgressSnapshot[]> {
  const resp = await fetch(
    `/api/admin/clients/${encodeURIComponent(clientUid)}/progress`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }
  );
  const data = (await resp.json()) as {
    progress?: PostureProgressSnapshot[];
    error?: string;
  };
  if (!resp.ok || !data.progress) {
    throw new Error(data.error || 'Could not send posture progress update.');
  }
  return data.progress;
}

export type { Timestamp };
