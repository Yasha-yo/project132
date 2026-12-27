import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigRaw = fs.readFileSync(
  path.join(__dirname, 'firebase-applet-config.json'),
  'utf-8'
);
const firebaseConfig = JSON.parse(firebaseConfigRaw) as { projectId: string };
const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

// -----------------------------------------------------------------------------
// Data Types (Node 22 strip-types compatible)
// -----------------------------------------------------------------------------
export interface ServerVisitEvent {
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

export interface ServerLeadMessage {
  id: string;
  leadId: string;
  senderUid: string;
  senderRole: 'admin' | 'client';
  senderName: string;
  body: string;
  deliveryChannel: 'portal' | 'email_logged';
  createdAtIso: string;
}

export interface ServerLead {
  id: string;
  clientUid: string;
  clientEmail: string;
  visitorSessionId: string;
  pathType: 'direct' | 'guided';
  primaryArea: string;
  areas: string[];
  format: 'online' | 'in-person' | 'unsure' | 'partnership';
  clientName: string;
  contactValue: string;
  location: string;
  painType: string;
  painTrigger: string;
  painDuration: string;
  clientNote: string;
  recommendationSummary: string;
  status: 'new' | 'in_review' | 'replied' | 'scheduled' | 'archived';
  adminNotes: string;
  createdAtIso: string;
  updatedAtIso: string;
  messages: ServerLeadMessage[];
}

export interface ServerPostureProgressEntry {
  id: string;
  clientUid: string;
  authorRole: 'admin' | 'client';
  authorName: string;
  alignmentScore: number;
  headOffsetMm: number;
  shoulderTiltDeg: number;
  pelvicTiltDeg: number;
  painLevel: number;
  phase:
    | 'assessment'
    | 'decompression'
    | 'joint_stacking'
    | 'maintenance';
  summary: string;
  exercises: string[];
  completedExercisesCount: number;
  createdAtIso: string;
}

export interface PublicClientProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  primaryConcern: string;
  goalNote: string;
  joinedAtIso: string;
  lastSeenAtIso: string;
}

export interface ServerClientAccount extends PublicClientProfile {
  passwordCredential?: {
    saltHex: string;
    scryptHashHex: string;
  };
}

interface AdminCredentialHash {
  username: string;
  saltHex: string;
  scryptHashHex: string;
  claimedAtIso: string;
}

export type WhatsAppProviderType =
  | 'self_hosted_bot'
  | 'telegram_bot'
  | 'green_api'
  | 'meta_cloud';

export interface ServerWhatsAppConfig {
  enabled: boolean;
  provider: WhatsAppProviderType;
  recipientPhone: string;
  notifyNewLeads: boolean;
  notifyNewRegistrations: boolean;
  telegramBotToken: string;
  telegramChatId: string;
  greenApiHost: string;
  greenIdInstance: string;
  greenApiToken: string;
  metaPhoneNumberId: string;
  metaAccessToken: string;
  updatedAtIso: string;
}

export interface PublicWhatsAppConfig {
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

export interface EmbeddedWhatsAppBotStatus {
  state: 'disconnected' | 'connecting' | 'qr_ready' | 'connected';
  connectedPhone: string;
  qrText: string;
  qrDataUrl: string;
  pairingCode: string;
  lastError: string;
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

interface PracticeServerStore {
  adminCred: AdminCredentialHash | null;
  whatsappConfig: ServerWhatsAppConfig | null;
  whatsappLogs: WhatsAppDeliveryLogEntry[];
  visits: ServerVisitEvent[];
  leads: ServerLead[];
  clients: Record<string, ServerClientAccount>;
  progressByClient: Record<string, ServerPostureProgressEntry[]>;
}

const STORE_DIR = path.join(__dirname, '.data');
const STORE_PATH = path.join(STORE_DIR, 'practice_store.json');

function toPublicClientProfile(acc: ServerClientAccount): PublicClientProfile {
  return {
    uid: acc.uid,
    email: acc.email,
    displayName: acc.displayName,
    photoUrl: acc.photoUrl,
    primaryConcern: acc.primaryConcern,
    goalNote: acc.goalNote,
    joinedAtIso: acc.joinedAtIso,
    lastSeenAtIso: acc.lastSeenAtIso,
  };
}

function loadStore(): PracticeServerStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(STORE_PATH, 'utf-8')
      ) as Partial<PracticeServerStore>;
      return {
        adminCred: parsed.adminCred ?? null,
        whatsappConfig: parsed.whatsappConfig ?? null,
        whatsappLogs: Array.isArray(parsed.whatsappLogs)
          ? parsed.whatsappLogs.slice(0, 40)
          : [],
        visits: Array.isArray(parsed.visits) ? parsed.visits.slice(-1500) : [],
        leads: Array.isArray(parsed.leads) ? parsed.leads.slice(-500) : [],
        clients:
          parsed.clients && typeof parsed.clients === 'object'
            ? parsed.clients
            : {},
        progressByClient:
          parsed.progressByClient &&
          typeof parsed.progressByClient === 'object'
            ? parsed.progressByClient
            : {},
      };
    }
  } catch {
    // Fallback to clean empty store
  }
  return {
    adminCred: null,
    whatsappConfig: null,
    whatsappLogs: [],
    visits: [],
    leads: [],
    clients: {},
    progressByClient: {},
  };
}

const store: PracticeServerStore = loadStore();

function saveStore(): void {
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true, mode: 0o700 });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Could not persist practice store:', err);
  }
}

// -----------------------------------------------------------------------------
// Validation & Cryptographic Helpers
// -----------------------------------------------------------------------------
function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampNumber(
  val: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num * 10) / 10));
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const VALID_AREAS = new Set([
  'none',
  'neck-jaw',
  'uneven-shoulders',
  'upper-back',
  'breath-ribcage',
  'lower-back',
  'hips-pelvis',
  'knees-thighs',
  'ankles-gait',
]);

const VALID_CONDITIONS = new Set([
  'none',
  'hyperkyphosis',
  'scoliosis',
  'hyperlordosis',
  'cervical_kyphosis',
]);

const AREA_READABLE_LABELS: Record<string, string> = {
  'neck-jaw': 'Neck & Jaw',
  'uneven-shoulders': 'Shoulders',
  'upper-back': 'Upper Back',
  'breath-ribcage': 'Ribs & Breath',
  'lower-back': 'Lower Back',
  'hips-pelvis': 'Hips & Pelvis',
  'knees-thighs': 'Knees',
  'ankles-gait': 'Ankles & Gait',
};

// -----------------------------------------------------------------------------
// Embedded Self-Hosted WhatsApp Bot (Baileys WebSocket) + Telegram Bot + Gateways
// -----------------------------------------------------------------------------
const WA_BOT_AUTH_DIR = path.join(STORE_DIR, 'wa_bot_auth');

type BaileysLogger = NonNullable<Parameters<typeof makeWASocket>[0]['logger']>;

const silentBaileysLogger: BaileysLogger = {
  level: 'silent',
  child: () => silentBaileysLogger,
  trace: () => {},
  debug: () => {},
  info: () => {},
  warn: () => {},
  error: () => {},
};

let waBotSocket: WASocket | null = null;
let waBotStarting = false;
let waBotShouldReconnect = false;
let waBotReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let waBotState: EmbeddedWhatsAppBotStatus['state'] = 'disconnected';
let waBotConnectedPhone = '';
let waBotQrText = '';
let waBotQrDataUrl = '';
let waBotPairingCode = '';
let waBotLastError = '';

function getEmbeddedWhatsAppBotStatus(): EmbeddedWhatsAppBotStatus {
  return {
    state: waBotState,
    connectedPhone: waBotConnectedPhone,
    qrText: waBotQrText,
    qrDataUrl: waBotQrDataUrl,
    pairingCode: waBotPairingCode,
    lastError: waBotLastError,
  };
}

function clearWaBotAuthFiles(): void {
  try {
    if (fs.existsSync(WA_BOT_AUTH_DIR)) {
      fs.rmSync(WA_BOT_AUTH_DIR, { recursive: true, force: true });
    }
  } catch {
    // Ignore cleanup errors
  }
}

async function stopEmbeddedWhatsAppBot(wipeAuth: boolean): Promise<void> {
  waBotShouldReconnect = false;
  if (waBotReconnectTimer) {
    clearTimeout(waBotReconnectTimer);
    waBotReconnectTimer = null;
  }
  const current = waBotSocket;
  waBotSocket = null;
  if (current) {
    try {
      if (wipeAuth && waBotState === 'connected') {
        await current.logout();
      } else {
        current.end(undefined);
      }
    } catch {
      try {
        current.end(undefined);
      } catch {
        // Ignore socket teardown error
      }
    }
  }
  if (wipeAuth) {
    clearWaBotAuthFiles();
  }
  waBotState = 'disconnected';
  waBotConnectedPhone = '';
  waBotQrText = '';
  waBotQrDataUrl = '';
  waBotPairingCode = '';
}

async function startEmbeddedWhatsAppBot(freshReset = false): Promise<void> {
  if (waBotStarting) return;
  if (!freshReset && waBotSocket && waBotState === 'connected') return;

  waBotStarting = true;
  try {
    if (freshReset) {
      await stopEmbeddedWhatsAppBot(true);
    } else if (waBotSocket) {
      try {
        waBotSocket.end(undefined);
      } catch {
        // Ignore
      }
      waBotSocket = null;
    }

    if (!fs.existsSync(WA_BOT_AUTH_DIR)) {
      fs.mkdirSync(WA_BOT_AUTH_DIR, { recursive: true, mode: 0o700 });
    }

    waBotShouldReconnect = true;
    waBotState = 'connecting';
    waBotLastError = '';

    const { state, saveCreds } = await useMultiFileAuthState(WA_BOT_AUTH_DIR);
    let version: [number, number, number] = [2, 3000, 1019707846];
    try {
      const latest = await fetchLatestBaileysVersion();
      if (latest?.version) {
        version = latest.version;
      }
    } catch {
      // Fallback version works offline
    }

    const sock = makeWASocket({
      version,
      auth: state,
      logger: silentBaileysLogger,
      browser: ['Ubuntu', 'Chrome', '128.0.0'],
      syncFullHistory: false,
      markOnlineOnConnect: false,
      generateHighQualityLinkPreview: false,
    });

    waBotSocket = sock;

    sock.ev.on('creds.update', () => {
      void saveCreds();
    });

    sock.ev.on('connection.update', (update) => {
      if (waBotSocket !== sock) return;

      if (update.qr) {
        waBotQrText = update.qr;
        waBotState = 'qr_ready';
        void QRCode.toDataURL(update.qr, {
          width: 264,
          margin: 2,
          color: { dark: '#180814', light: '#FFFFFF' },
        })
          .then((url) => {
            if (waBotSocket === sock) {
              waBotQrDataUrl = url;
            }
          })
          .catch(() => {
            // Ignore QR render failure
          });
      }

      if (update.connection === 'open') {
        waBotQrText = '';
        waBotQrDataUrl = '';
        waBotPairingCode = '';
        waBotLastError = '';
        const rawJid = sock.user?.id || '';
        const phoneDigits = rawJid.split(':')[0]?.split('@')[0] || '';
        waBotConnectedPhone = phoneDigits;
        waBotState = 'connected';

        // Auto-populate recipient phone with owner's own linked WhatsApp if empty
        const cfg = getEffectiveWhatsAppConfig();
        if (!cfg.recipientPhone && phoneDigits) {
          store.whatsappConfig = {
            ...cfg,
            enabled: true,
            provider: 'self_hosted_bot',
            recipientPhone: `+${phoneDigits}`,
            updatedAtIso: new Date().toISOString(),
          };
          saveStore();
        }
      }

      if (update.connection === 'close') {
        const errObj = update.lastDisconnect?.error as
          | { output?: { statusCode?: number }; message?: string }
          | undefined;
        const code = errObj?.output?.statusCode;

        if (
          code === DisconnectReason.loggedOut ||
          code === DisconnectReason.multideviceMismatch
        ) {
          clearWaBotAuthFiles();
          waBotSocket = null;
          waBotShouldReconnect = false;
          waBotState = 'disconnected';
          waBotConnectedPhone = '';
          waBotQrText = '';
          waBotQrDataUrl = '';
          waBotPairingCode = '';
          waBotLastError =
            'Device was unlinked from WhatsApp. Click Start Bot to pair again.';
          return;
        }

        if (waBotShouldReconnect) {
          const delayMs = code === DisconnectReason.restartRequired ? 700 : 3500;
          if (waBotReconnectTimer) clearTimeout(waBotReconnectTimer);
          waBotReconnectTimer = setTimeout(() => {
            void startEmbeddedWhatsAppBot(false);
          }, delayMs);
        } else {
          waBotState = 'disconnected';
        }
      }
    });
  } catch (err) {
    waBotState = 'disconnected';
    waBotLastError =
      err instanceof Error
        ? clampString(err.message, 160)
        : 'Could not initialize WhatsApp bot socket.';
  } finally {
    waBotStarting = false;
  }
}

// Auto-resume saved WhatsApp bot session on server boot if credentials exist
if (fs.existsSync(path.join(WA_BOT_AUTH_DIR, 'creds.json'))) {
  setTimeout(() => {
    void startEmbeddedWhatsAppBot(false);
  }, 1200);
}

function maskSecretTail(secret: string): string {
  if (!secret) return '';
  if (secret.length <= 4) return '••••';
  return `••••${secret.slice(-4)}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 4) return phone ? '••••' : '—';
  return `+${digits.slice(0, 2)}•••${digits.slice(-4)}`;
}

function sanitizeGreenApiOrigin(rawHost: string): string {
  const trimmed = rawHost.trim();
  if (!trimmed) return 'https://api.green-api.com';
  try {
    const withProto = trimmed.startsWith('http')
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (
      parsed.protocol === 'https:' &&
      !parsed.port &&
      !parsed.username &&
      !parsed.password &&
      /^([a-z0-9-]{1,24}\.)?api\.green-api\.com$/i.test(parsed.hostname)
    ) {
      return `https://${parsed.hostname.toLowerCase()}`;
    }
  } catch {
    // Fallback to default official host
  }
  return 'https://api.green-api.com';
}

const TELEGRAM_TOKEN_RE = /^[0-9]{6,16}:[a-zA-Z0-9_-]{25,64}$/;
const TELEGRAM_CHAT_ID_RE = /^-?[0-9]{4,20}$/;

function getEffectiveWhatsAppConfig(): ServerWhatsAppConfig {
  if (store.whatsappConfig) {
    // Migrate any old 'callmebot' stored value to 'self_hosted_bot'
    const rawProv = store.whatsappConfig.provider as string;
    const migratedProv: WhatsAppProviderType =
      rawProv === 'telegram_bot' ||
      rawProv === 'green_api' ||
      rawProv === 'meta_cloud'
        ? (rawProv as WhatsAppProviderType)
        : 'self_hosted_bot';
    return {
      ...store.whatsappConfig,
      provider: migratedProv,
      telegramBotToken: store.whatsappConfig.telegramBotToken || '',
      telegramChatId: store.whatsappConfig.telegramChatId || '',
    };
  }
  const envProv = (process.env.WHATSAPP_PROVIDER || '').trim();
  const provider: WhatsAppProviderType =
    envProv === 'telegram_bot' ||
    envProv === 'green_api' ||
    envProv === 'meta_cloud'
      ? envProv
      : 'self_hosted_bot';
  const recipientPhone = clampString(process.env.WHATSAPP_RECIPIENT_PHONE, 28);
  const telegramBotToken = clampString(process.env.TELEGRAM_BOT_TOKEN, 128);
  const telegramChatId = clampString(process.env.TELEGRAM_CHAT_ID, 32);
  const greenApiHost = sanitizeGreenApiOrigin(
    clampString(process.env.WHATSAPP_GREEN_API_HOST, 120)
  );
  const greenIdInstance = clampString(
    process.env.WHATSAPP_GREEN_ID_INSTANCE,
    32
  ).replace(/\D/g, '');
  const greenApiToken = clampString(
    process.env.WHATSAPP_GREEN_API_TOKEN,
    128
  );
  const metaPhoneNumberId = clampString(
    process.env.WHATSAPP_META_PHONE_NUMBER_ID,
    32
  ).replace(/\D/g, '');
  const metaAccessToken = clampString(
    process.env.WHATSAPP_META_ACCESS_TOKEN,
    512
  );

  const hasAnyEnvCred = Boolean(
    (telegramBotToken && telegramChatId) ||
      (recipientPhone &&
        ((greenIdInstance && greenApiToken) ||
          (metaPhoneNumberId && metaAccessToken)))
  );

  return {
    enabled: hasAnyEnvCred,
    provider,
    recipientPhone,
    notifyNewLeads: true,
    notifyNewRegistrations: true,
    telegramBotToken,
    telegramChatId,
    greenApiHost,
    greenIdInstance,
    greenApiToken,
    metaPhoneNumberId,
    metaAccessToken,
    updatedAtIso: '',
  };
}

function toPublicWhatsAppConfig(
  cfg: ServerWhatsAppConfig
): PublicWhatsAppConfig {
  return {
    enabled: cfg.enabled,
    provider: cfg.provider,
    recipientPhone: cfg.recipientPhone,
    notifyNewLeads: cfg.notifyNewLeads,
    notifyNewRegistrations: cfg.notifyNewRegistrations,
    hasTelegramBotToken: Boolean(cfg.telegramBotToken),
    telegramBotTokenPreview: maskSecretTail(cfg.telegramBotToken),
    telegramChatId: cfg.telegramChatId,
    greenApiHost: cfg.greenApiHost || 'https://api.green-api.com',
    greenIdInstance: cfg.greenIdInstance,
    hasGreenApiToken: Boolean(cfg.greenApiToken),
    greenApiTokenPreview: maskSecretTail(cfg.greenApiToken),
    metaPhoneNumberId: cfg.metaPhoneNumberId,
    hasMetaAccessToken: Boolean(cfg.metaAccessToken),
    metaAccessTokenPreview: maskSecretTail(cfg.metaAccessToken),
    updatedAtIso: cfg.updatedAtIso,
  };
}

function recordWhatsAppDeliveryLog(
  entry: Omit<WhatsAppDeliveryLogEntry, 'id' | 'createdAtIso'>
): WhatsAppDeliveryLogEntry {
  const full: WhatsAppDeliveryLogEntry = {
    ...entry,
    id: `wa_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    createdAtIso: new Date().toISOString(),
  };
  store.whatsappLogs = [full, ...store.whatsappLogs].slice(0, 40);
  saveStore();
  return full;
}

async function sendWhatsAppMessageDirect(
  cfg: ServerWhatsAppConfig,
  eventType: WhatsAppDeliveryLogEntry['eventType'],
  messageText: string
): Promise<{ ok: boolean; detail: string }> {
  // 1. Embedded Self-Hosted WhatsApp Bot (runs directly on VPS via Baileys)
  if (cfg.provider === 'self_hosted_bot') {
    if (!waBotSocket || waBotState !== 'connected') {
      const res = {
        ok: false,
        detail:
          'WhatsApp Bot is not paired yet. Click "Start Bot & Generate QR" and scan it in WhatsApp -> Linked Devices.',
      };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: maskPhone(cfg.recipientPhone || waBotConnectedPhone),
        ...res,
      });
      return res;
    }

    const digits = (cfg.recipientPhone || waBotConnectedPhone).replace(
      /\D/g,
      ''
    );
    if (digits.length < 7 || digits.length > 18) {
      const res = {
        ok: false,
        detail: 'Enter recipient WhatsApp number with country code (e.g. +7999...).',
      };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: '—',
        ...res,
      });
      return res;
    }

    try {
      let targetJid = `${digits}@s.whatsapp.net`;
      if (digits === waBotConnectedPhone && waBotSocket.user?.id) {
        targetJid = waBotSocket.user.id.replace(/:\d+@/, '@');
      } else {
        const lookup = await waBotSocket.onWhatsApp(digits);
        if (lookup?.[0]?.exists && lookup[0].jid) {
          targetJid = lookup[0].jid;
        }
      }

      await waBotSocket.sendMessage(targetJid, {
        text: messageText.slice(0, 2500),
      });

      const res = {
        ok: true,
        detail: 'Delivered directly via Self-Hosted WhatsApp Bot',
      };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: maskPhone(digits),
        ...res,
      });
      return res;
    } catch (err) {
      const res = {
        ok: false,
        detail:
          err instanceof Error
            ? clampString(err.message, 160)
            : 'Failed to send message via WhatsApp Bot.',
      };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: maskPhone(digits),
        ...res,
      });
      return res;
    }
  }

  // 2. Official Telegram Bot (@BotFather)
  if (cfg.provider === 'telegram_bot') {
    const tok = cfg.telegramBotToken.trim();
    const chatId = cfg.telegramChatId.trim();
    if (!TELEGRAM_TOKEN_RE.test(tok) || !TELEGRAM_CHAT_ID_RE.test(chatId)) {
      const res = {
        ok: false,
        detail:
          'Enter a valid Telegram Bot Token (from @BotFather) and numeric Chat ID.',
      };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: chatId || '—',
        ...res,
      });
      return res;
    }

    try {
      const resp = await fetch(
        `https://api.telegram.org/bot${tok}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: messageText.replace(/\*/g, '').slice(0, 3500),
          }),
          signal: AbortSignal.timeout(12_000),
        }
      );
      if (!resp.ok) {
        const errJson = (await resp.json().catch(() => ({}))) as {
          description?: string;
        };
        const res = {
          ok: false,
          detail: `Telegram API: ${errJson.description || `HTTP ${resp.status}`}`,
        };
        recordWhatsAppDeliveryLog({
          eventType,
          provider: cfg.provider,
          recipientMasked: `tg:${chatId}`,
          ...res,
        });
        return res;
      }
      const res = { ok: true, detail: 'Delivered via Telegram Bot' };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: `tg:${chatId}`,
        ...res,
      });
      return res;
    } catch (err) {
      const res = {
        ok: false,
        detail:
          err instanceof Error
            ? clampString(err.message, 160)
            : 'Network error reaching api.telegram.org.',
      };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: `tg:${chatId}`,
        ...res,
      });
      return res;
    }
  }

  // 3. External WhatsApp Cloud Gateways (Green-API / Meta Cloud API)
  const digits = cfg.recipientPhone.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 18) {
    const res = {
      ok: false,
      detail: 'Enter a valid WhatsApp recipient phone number with country code.',
    };
    recordWhatsAppDeliveryLog({
      eventType,
      provider: cfg.provider,
      recipientMasked: maskPhone(cfg.recipientPhone),
      ...res,
    });
    return res;
  }

  try {
    if (cfg.provider === 'green_api') {
      const idInst = cfg.greenIdInstance.replace(/\D/g, '');
      const tok = cfg.greenApiToken.trim();
      if (
        !/^[0-9]{4,20}$/.test(idInst) ||
        !/^[a-zA-Z0-9_-]{12,128}$/.test(tok)
      ) {
        const res = {
          ok: false,
          detail: 'Valid Green-API idInstance and apiTokenInstance required.',
        };
        recordWhatsAppDeliveryLog({
          eventType,
          provider: cfg.provider,
          recipientMasked: maskPhone(digits),
          ...res,
        });
        return res;
      }
      const safeOrigin = sanitizeGreenApiOrigin(cfg.greenApiHost);
      const endpoint = `${safeOrigin}/waInstance${idInst}/sendMessage/${tok}`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: `${digits}@c.us`,
          message: messageText.slice(0, 2000),
        }),
        signal: AbortSignal.timeout(12_000),
      });
      if (!resp.ok) {
        const errText = clampString(await resp.text(), 180);
        const res = {
          ok: false,
          detail: `Green-API HTTP ${resp.status}: ${errText || 'Check instance status'}`,
        };
        recordWhatsAppDeliveryLog({
          eventType,
          provider: cfg.provider,
          recipientMasked: maskPhone(digits),
          ...res,
        });
        return res;
      }
      const res = { ok: true, detail: 'Delivered via Green-API' };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: maskPhone(digits),
        ...res,
      });
      return res;
    }

    // meta_cloud
    const phoneId = cfg.metaPhoneNumberId.replace(/\D/g, '');
    const metaTok = cfg.metaAccessToken.trim();
    if (!/^[0-9]{5,32}$/.test(phoneId) || metaTok.length < 16) {
      const res = {
        ok: false,
        detail: 'Valid Meta Phone Number ID and Access Token required.',
      };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: maskPhone(digits),
        ...res,
      });
      return res;
    }
    const endpoint = `https://graph.facebook.com/v21.0/${phoneId}/messages`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${metaTok}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: digits,
        type: 'text',
        text: { body: messageText.slice(0, 2000) },
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!resp.ok) {
      const errText = clampString(await resp.text(), 180);
      const res = {
        ok: false,
        detail: `Meta Cloud API HTTP ${resp.status}: ${errText}`,
      };
      recordWhatsAppDeliveryLog({
        eventType,
        provider: cfg.provider,
        recipientMasked: maskPhone(digits),
        ...res,
      });
      return res;
    }
    const res = { ok: true, detail: 'Delivered via Meta WhatsApp Cloud API' };
    recordWhatsAppDeliveryLog({
      eventType,
      provider: cfg.provider,
      recipientMasked: maskPhone(digits),
      ...res,
    });
    return res;
  } catch (err) {
    const res = {
      ok: false,
      detail:
        err instanceof Error
          ? clampString(err.message, 160)
          : 'Network error reaching gateway.',
    };
    recordWhatsAppDeliveryLog({
      eventType,
      provider: cfg.provider,
      recipientMasked: maskPhone(digits),
      ...res,
    });
    return res;
  }
}

function formatLeadWhatsAppAlert(lead: ServerLead): string {
  const readableAreas = lead.areas
    .map((a) => AREA_READABLE_LABELS[a] || a)
    .join(', ');
  const lines = [
    '🔔 *New Posture Inquiry — Eli Z. Goetter*',
    `👤 Name: ${lead.clientName}`,
    `📞 Contact: ${lead.contactValue}`,
    `📍 Areas: ${readableAreas}`,
    `🌐 Format: ${lead.format} (${
      lead.pathType === 'guided' ? 'Guided Pain Check' : 'Direct Request'
    })`,
  ];
  if (lead.pathType === 'guided' && lead.painType !== 'unspecified') {
    lines.push(
      `🩺 Profile: ${lead.painType} · ${lead.painTrigger} · ${lead.painDuration}`
    );
  }
  if (lead.clientNote) {
    lines.push(`📝 Note: ${lead.clientNote.slice(0, 350)}`);
  }
  return lines.join('\n');
}

function formatRegistrationWhatsAppAlert(
  profile: PublicClientProfile,
  authMethod: 'Email & Password' | 'Google Account'
): string {
  return [
    '✅ *New Client Registered — Eli Z. Goetter*',
    `👤 Name: ${profile.displayName}`,
    `✉️ Email: ${profile.email}`,
    `🔐 Sign-In: ${authMethod}`,
  ].join('\n');
}

async function notifyWhatsAppIfEnabled(
  eventType: 'new_lead' | 'new_registration',
  messageText: string
): Promise<void> {
  const cfg = getEffectiveWhatsAppConfig();
  if (!cfg.enabled) return;
  if (eventType === 'new_lead' && !cfg.notifyNewLeads) return;
  if (eventType === 'new_registration' && !cfg.notifyNewRegistrations) return;
  await sendWhatsAppMessageDirect(cfg, eventType, messageText);
}

function safeEqualStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf-8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf-8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function deriveScryptHex(password: string, saltHex: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      Buffer.from(saltHex, 'hex'),
      64,
      (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey.toString('hex'));
      }
    );
  });
}

const DUMMY_SALT_HEX = crypto.randomBytes(16).toString('hex');

// In-memory Session Tokens (never persisted to disk or localStorage)
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const CLIENT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const adminSessions = new Map<
  string,
  { username: string; expiresAt: number }
>();

const clientSessions = new Map<
  string,
  { uid: string; email: string; name: string; expiresAt: number }
>();

// Per-IP brute-force & registration rate limiter
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string, maxPerMinute = 12): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxPerMinute;
}

function issueAdminSession(username: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, {
    username,
    expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
  });
  return token;
}

function issueClientSession(uid: string, email: string, name: string): string {
  const token = `cli_${crypto.randomBytes(32).toString('hex')}`;
  clientSessions.set(token, {
    uid,
    email,
    name,
    expiresAt: Date.now() + CLIENT_SESSION_TTL_MS,
  });
  return token;
}

function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Administrator sign-in required.' });
    return;
  }
  const token = header.slice(7).trim();
  const session = adminSessions.get(token);
  if (!session || Date.now() > session.expiresAt) {
    if (session) adminSessions.delete(token);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  next();
}

// -----------------------------------------------------------------------------
// Client Session & Firebase Google ID Token RS256 Verification
// -----------------------------------------------------------------------------
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedCerts: Record<string, string> | null = null;
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && now < certsExpiresAt) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Unable to fetch public certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = certs;
  certsExpiresAt = now + maxAgeSec * 1000;
  return certs;
}

interface VerifiedClientIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string;
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedClientIdentity | null> {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;

    const header = JSON.parse(
      Buffer.from(headerB64, 'base64url').toString('utf-8')
    ) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf-8')
    ) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp < nowSec - 30 ||
      payload.email_verified !== true
    ) {
      return null;
    }

    const certs = await getGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigValid = verifier.verify(
      certPem,
      Buffer.from(sigB64, 'base64url')
    );
    if (!sigValid) return null;

    return {
      uid: payload.sub,
      email: clampString(payload.email || '', 160),
      emailVerified: true,
      name: clampString(payload.name || 'Client', 100) || 'Client',
      picture: clampString(payload.picture || '', 400),
    };
  } catch {
    return null;
  }
}

async function resolveOptionalClientFromHeader(
  authHeader: string
): Promise<VerifiedClientIdentity | null> {
  if (!authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (!rawToken) return null;

  if (rawToken.startsWith('cli_')) {
    const sess = clientSessions.get(rawToken);
    if (!sess || Date.now() > sess.expiresAt) {
      if (sess) clientSessions.delete(rawToken);
      return null;
    }
    const acc = store.clients[sess.uid];
    return {
      uid: sess.uid,
      email: acc?.email || sess.email,
      emailVerified: false,
      name: acc?.displayName || sess.name,
      picture: acc?.photoUrl || '',
    };
  }

  return verifyFirebaseIdToken(rawToken);
}

async function authenticateClientRequest(
  req: Request,
  res: Response
): Promise<VerifiedClientIdentity | null> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Client authentication required.' });
    return null;
  }
  const verified = await resolveOptionalClientFromHeader(header);
  if (!verified) {
    res.status(401).json({ error: 'Invalid or expired client session.' });
    return null;
  }
  return verified;
}

function seedBaselineProgressIfMissing(uid: string, displayName: string): void {
  if (store.progressByClient[uid]) return;
  store.progressByClient[uid] = [
    {
      id: `prog_init_${crypto.randomBytes(4).toString('hex')}`,
      clientUid: uid,
      authorRole: 'client',
      authorName: displayName,
      alignmentScore: 55,
      headOffsetMm: 24,
      shoulderTiltDeg: 3.5,
      pelvicTiltDeg: 14,
      painLevel: 5,
      phase: 'assessment',
      summary:
        'Account registered. Awaiting initial 4-angle Postural Fingerprint review from Eli.',
      exercises: [
        'Supine 90/90 calm diaphragmatic rib expansion — 5 slow breaths',
        'Natural hip-height standing awareness check (unforced)',
      ],
      completedExercisesCount: 0,
      createdAtIso: new Date().toISOString(),
    },
  ];
}

// -----------------------------------------------------------------------------
// Express Server & API Routes
// -----------------------------------------------------------------------------
async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=()'
    );
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    next();
  });

  app.use(express.json({ limit: '128kb' }));

  // 1. Admin Auth Status (No configuration source leak), First-Run Claim Setup, Login & Logout
  app.get('/api/admin/auth-status', (_req, res) => {
    const envPwd = (process.env.ADMIN_PASSWORD || '').trim();
    const configured = envPwd.length > 0 || Boolean(store.adminCred);
    res.json({ configured });
  });

  app.post('/api/admin/setup', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip, 10)) {
      res.status(429).json({
        error: 'Too many attempts. Please wait a minute and try again.',
      });
      return;
    }

    const envPwd = (process.env.ADMIN_PASSWORD || '').trim();
    if (envPwd.length > 0 || store.adminCred) {
      res.status(403).json({
        error: 'Administrator credentials are already configured.',
      });
      return;
    }
    const username = clampString(req.body?.username, 64);
    const password =
      typeof req.body?.password === 'string'
        ? req.body.password.slice(0, 128)
        : '';
    if (username.length < 3 || password.length < 4) {
      res.status(400).json({
        error:
          'Login must be at least 3 characters and password at least 4 characters.',
      });
      return;
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const scryptHashHex = await deriveScryptHex(password, saltHex);
    store.adminCred = {
      username,
      saltHex,
      scryptHashHex,
      claimedAtIso: new Date().toISOString(),
    };
    saveStore();

    const token = issueAdminSession(username);
    res.json({ token, username });
  });

  app.post('/api/admin/login', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip, 12)) {
      res.status(429).json({
        error: 'Too many sign-in attempts. Please wait a minute and try again.',
      });
      return;
    }

    const username = clampString(req.body?.username, 64);
    const password =
      typeof req.body?.password === 'string'
        ? req.body.password.slice(0, 128)
        : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Enter both login and password.' });
      return;
    }

    const envPwd = (process.env.ADMIN_PASSWORD || '').trim();
    const envUser = (process.env.ADMIN_USERNAME || '').trim() || 'admin';

    if (envPwd.length > 0) {
      const userOk = safeEqualStrings(username, envUser);
      const passOk = safeEqualStrings(password, envPwd);
      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Invalid login or password.' });
        return;
      }
      const token = issueAdminSession(envUser);
      res.json({ token, username: envUser });
      return;
    }

    if (!store.adminCred) {
      res.status(409).json({
        error: 'Administrator credentials are not initialized yet.',
      });
      return;
    }

    const userOk = safeEqualStrings(username, store.adminCred.username);
    const candidateHex = await deriveScryptHex(
      password,
      store.adminCred.saltHex
    );
    const passOk = crypto.timingSafeEqual(
      Buffer.from(candidateHex, 'hex'),
      Buffer.from(store.adminCred.scryptHashHex, 'hex')
    );

    if (!userOk || !passOk) {
      res.status(401).json({ error: 'Invalid login or password.' });
      return;
    }

    const token = issueAdminSession(store.adminCred.username);
    res.json({ token, username: store.adminCred.username });
  });

  app.post('/api/admin/logout', (req, res) => {
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      adminSessions.delete(header.slice(7).trim());
    }
    res.json({ ok: true });
  });

  // 2. Direct Email & Password Client Registration / Sign-In / Sign-Out
  app.post('/api/client/register', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip, 10)) {
      res.status(429).json({
        error: 'Too many attempts. Please wait a minute and try again.',
      });
      return;
    }

    const displayName = clampString(req.body?.displayName, 100);
    const email = clampString(req.body?.email, 160).toLowerCase();
    const password =
      typeof req.body?.password === 'string'
        ? req.body.password.slice(0, 128)
        : '';

    if (displayName.length < 1) {
      res.status(400).json({ error: 'Please enter your name.' });
      return;
    }
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({
        error: 'Password must be at least 6 characters.',
      });
      return;
    }

    const existing = Object.values(store.clients).find(
      (c) => c.email.toLowerCase() === email && c.passwordCredential
    );
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in.',
      });
      return;
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const scryptHashHex = await deriveScryptHex(password, saltHex);
    const nowIso = new Date().toISOString();
    const uid = `cli_${crypto.randomBytes(10).toString('hex')}`;

    const newClient: ServerClientAccount = {
      uid,
      email,
      displayName,
      photoUrl: '',
      primaryConcern: 'lower-back',
      goalNote:
        'Restore effortless spinal alignment and reduce daily muscular tension.',
      joinedAtIso: nowIso,
      lastSeenAtIso: nowIso,
      passwordCredential: {
        saltHex,
        scryptHashHex,
      },
    };

    store.clients[uid] = newClient;
    seedBaselineProgressIfMissing(uid, displayName);
    saveStore();

    const publicProfile = toPublicClientProfile(newClient);
    void notifyWhatsAppIfEnabled(
      'new_registration',
      formatRegistrationWhatsAppAlert(publicProfile, 'Email & Password')
    );

    const token = issueClientSession(uid, email, displayName);
    res.json({
      token,
      profile: publicProfile,
    });
  });

  app.post('/api/client/login', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip, 12)) {
      res.status(429).json({
        error: 'Too many sign-in attempts. Please wait a minute and try again.',
      });
      return;
    }

    const email = clampString(req.body?.email, 160).toLowerCase();
    const password =
      typeof req.body?.password === 'string'
        ? req.body.password.slice(0, 128)
        : '';

    if (!EMAIL_RE.test(email) || !password) {
      res.status(400).json({ error: 'Enter your email and password.' });
      return;
    }

    const account = Object.values(store.clients).find(
      (c) => c.email.toLowerCase() === email && c.passwordCredential
    );

    if (!account || !account.passwordCredential) {
      await deriveScryptHex(password, DUMMY_SALT_HEX);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const candidateHex = await deriveScryptHex(
      password,
      account.passwordCredential.saltHex
    );
    const passOk = crypto.timingSafeEqual(
      Buffer.from(candidateHex, 'hex'),
      Buffer.from(account.passwordCredential.scryptHashHex, 'hex')
    );

    if (!passOk) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    account.lastSeenAtIso = new Date().toISOString();
    saveStore();

    const token = issueClientSession(
      account.uid,
      account.email,
      account.displayName
    );
    res.json({
      token,
      profile: toPublicClientProfile(account),
    });
  });

  app.post('/api/client/logout', (req, res) => {
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      const tok = header.slice(7).trim();
      if (tok.startsWith('cli_')) {
        clientSessions.delete(tok);
      }
    }
    res.json({ ok: true });
  });

  // 3. Public Consent-Aware Visit & Funnel Telemetry
  app.post('/api/telemetry/event', (req, res) => {
    const sessionId =
      clampString(req.body?.sessionId, 64).replace(/[^a-zA-Z0-9_-]/g, '') ||
      'sess_anon';
    const visitorType =
      req.body?.visitorType === 'client' ? 'client' : 'guest';
    const visitorUid =
      visitorType === 'client'
        ? clampString(req.body?.visitorUid, 128).replace(
            /[^a-zA-Z0-9_-]/g,
            ''
          ) || 'guest'
        : 'guest';
    const rawEventType = clampString(req.body?.eventType, 32);
    const eventType: ServerVisitEvent['eventType'] =
      rawEventType === 'recommendations_generated' ||
      rawEventType === 'condition_inspected' ||
      rawEventType === 'client_registered'
        ? rawEventType
        : 'page_visit';

    const rawArea = clampString(req.body?.focusArea, 32) || 'none';
    const focusArea = VALID_AREAS.has(rawArea) ? rawArea : 'none';

    const rawCondition = clampString(req.body?.conditionId, 32) || 'none';
    const conditionId = VALID_CONDITIONS.has(rawCondition)
      ? rawCondition
      : 'none';

    const rawDevice = clampString(req.body?.deviceType, 12);
    const deviceType: ServerVisitEvent['deviceType'] =
      rawDevice === 'mobile' || rawDevice === 'tablet' ? rawDevice : 'desktop';

    const referrerHost = clampString(req.body?.referrerHost, 120) || 'direct';

    const evt: ServerVisitEvent = {
      id: `vis_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      sessionId,
      visitorType,
      visitorUid,
      eventType,
      focusArea,
      conditionId,
      deviceType,
      referrerHost,
      createdAtIso: new Date().toISOString(),
    };

    store.visits.push(evt);
    if (store.visits.length > 1500) {
      store.visits.splice(0, store.visits.length - 1500);
    }
    saveStore();
    res.json({ ok: true });
  });

  // 4. Public / Signed-In Client Lead Submission
  app.post('/api/leads', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const verifiedUser = await resolveOptionalClientFromHeader(authHeader);

    const clientName = clampString(req.body?.clientName, 100);
    const contactValue = clampString(req.body?.contactValue, 160);
    if (!clientName || contactValue.length < 3) {
      res.status(400).json({ error: 'Name and contact details are required.' });
      return;
    }

    const rawAreas: unknown[] = Array.isArray(req.body?.areas)
      ? req.body.areas
      : [];
    const areas: string[] = Array.from(
      new Set<string>(
        rawAreas
          .map((a: unknown) => clampString(a, 32))
          .filter((a: string) => VALID_AREAS.has(a) && a !== 'none')
      )
    ).slice(0, 8);
    const rawPrimary = clampString(req.body?.primaryArea, 32);
    const primaryArea: string =
      VALID_AREAS.has(rawPrimary) && rawPrimary !== 'none'
        ? rawPrimary
        : areas[0] || 'lower-back';
    if (areas.length === 0) areas.push(primaryArea);

    const nowIso = new Date().toISOString();
    const leadId = `lead_${Date.now().toString(36)}_${crypto
      .randomBytes(6)
      .toString('hex')}`;

    const lead: ServerLead = {
      id: leadId,
      clientUid: verifiedUser ? verifiedUser.uid : 'guest',
      clientEmail: verifiedUser ? verifiedUser.email : '',
      visitorSessionId:
        clampString(req.body?.visitorSessionId, 64).replace(
          /[^a-zA-Z0-9_-]/g,
          ''
        ) || 'sess_default',
      pathType: req.body?.pathType === 'guided' ? 'guided' : 'direct',
      primaryArea,
      areas,
      format:
        req.body?.format === 'in-person' ||
        req.body?.format === 'unsure' ||
        req.body?.format === 'partnership'
          ? req.body.format
          : 'online',
      clientName,
      contactValue,
      location: clampString(req.body?.location, 120),
      painType: clampString(req.body?.painType, 24) || 'unspecified',
      painTrigger: clampString(req.body?.painTrigger, 24) || 'unspecified',
      painDuration: clampString(req.body?.painDuration, 20) || 'unspecified',
      clientNote: clampString(req.body?.clientNote, 1500),
      recommendationSummary: clampString(
        req.body?.recommendationSummary,
        1800
      ),
      status: 'new',
      adminNotes: '',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      messages: [],
    };

    store.leads.unshift(lead);
    if (store.leads.length > 500) store.leads.length = 500;
    saveStore();
    void notifyWhatsAppIfEnabled('new_lead', formatLeadWhatsAppAlert(lead));
    res.json({ id: lead.id });
  });

  // 5. Authenticated Client Personal Progress Cabinet Endpoints
  app.post('/api/client/sync', async (req, res) => {
    const client = await authenticateClientRequest(req, res);
    if (!client) return;

    const nowIso = new Date().toISOString();
    const existing = store.clients[client.uid];
    const isNewGoogleRegistration = !existing;
    const primaryConcernRaw = clampString(req.body?.primaryConcern, 64);
    const primaryConcern =
      (VALID_AREAS.has(primaryConcernRaw) && primaryConcernRaw !== 'none'
        ? primaryConcernRaw
        : '') ||
      existing?.primaryConcern ||
      'lower-back';
    const goalNote =
      typeof req.body?.goalNote === 'string'
        ? clampString(req.body.goalNote, 400)
        : existing?.goalNote ||
          'Restore effortless spinal alignment and reduce daily muscular tension.';

    store.clients[client.uid] = {
      uid: client.uid,
      email: client.email,
      displayName:
        clampString(req.body?.displayName, 100) ||
        existing?.displayName ||
        client.name,
      photoUrl: client.picture || existing?.photoUrl || '',
      primaryConcern,
      goalNote,
      joinedAtIso: existing?.joinedAtIso || nowIso,
      lastSeenAtIso: nowIso,
      passwordCredential: existing?.passwordCredential,
    };

    seedBaselineProgressIfMissing(
      client.uid,
      store.clients[client.uid].displayName
    );
    saveStore();

    const syncedPublicProfile = toPublicClientProfile(store.clients[client.uid]);
    if (isNewGoogleRegistration) {
      void notifyWhatsAppIfEnabled(
        'new_registration',
        formatRegistrationWhatsAppAlert(syncedPublicProfile, 'Google Account')
      );
    }

    const ownLeads = store.leads.filter(
      (l) =>
        l.clientUid === client.uid ||
        (client.emailVerified &&
          l.clientUid === 'guest' &&
          client.email &&
          l.contactValue.toLowerCase() === client.email.toLowerCase())
    );

    res.json({
      profile: toPublicClientProfile(store.clients[client.uid]),
      progress: store.progressByClient[client.uid] || [],
      leads: ownLeads,
    });
  });

  app.post('/api/client/check-in', async (req, res) => {
    const client = await authenticateClientRequest(req, res);
    if (!client) return;

    const list = store.progressByClient[client.uid] || [];
    const latest = list[0];
    const painLevel = clampNumber(req.body?.painLevel, 0, 10, 4);
    const completedExercisesCount = clampNumber(
      req.body?.completedExercisesCount,
      0,
      10,
      1
    );
    const summary =
      clampString(req.body?.summary, 800) ||
      'Completed daily posture check-in.';

    const entry: ServerPostureProgressEntry = {
      id: `prog_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      clientUid: client.uid,
      authorRole: 'client',
      authorName: store.clients[client.uid]?.displayName || client.name,
      alignmentScore: latest ? latest.alignmentScore : 58,
      headOffsetMm: latest ? latest.headOffsetMm : 22,
      shoulderTiltDeg: latest ? latest.shoulderTiltDeg : 3,
      pelvicTiltDeg: latest ? latest.pelvicTiltDeg : 13,
      painLevel,
      phase: latest ? latest.phase : 'assessment',
      summary,
      exercises: latest ? latest.exercises : [],
      completedExercisesCount,
      createdAtIso: new Date().toISOString(),
    };

    store.progressByClient[client.uid] = [entry, ...list].slice(0, 80);
    if (store.clients[client.uid]) {
      store.clients[client.uid].lastSeenAtIso = entry.createdAtIso;
    }
    saveStore();
    res.json({ entry, progress: store.progressByClient[client.uid] });
  });

  app.post('/api/client/leads/:leadId/messages', async (req, res) => {
    const client = await authenticateClientRequest(req, res);
    if (!client) return;

    const lead = store.leads.find((l) => l.id === req.params.leadId);
    const ownsLead =
      lead !== undefined &&
      (lead.clientUid === client.uid ||
        (client.emailVerified &&
          lead.clientUid === 'guest' &&
          Boolean(client.email) &&
          lead.contactValue.toLowerCase() === client.email.toLowerCase()));
    if (!lead || !ownsLead) {
      res.status(404).json({ error: 'Inquiry thread not found.' });
      return;
    }
    const body = clampString(req.body?.body, 2000);
    if (!body) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const msg: ServerLeadMessage = {
      id: `msg_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      leadId: lead.id,
      senderUid: client.uid,
      senderRole: 'client',
      senderName: store.clients[client.uid]?.displayName || client.name,
      body,
      deliveryChannel: 'portal',
      createdAtIso: new Date().toISOString(),
    };
    lead.messages.push(msg);
    lead.updatedAtIso = msg.createdAtIso;
    saveStore();
    res.json({ message: msg });
  });

  app.get('/api/client/export', async (req, res) => {
    const client = await authenticateClientRequest(req, res);
    if (!client) return;

    const ownLeads = store.leads.filter(
      (l) =>
        l.clientUid === client.uid ||
        (client.emailVerified &&
          l.clientUid === 'guest' &&
          client.email &&
          l.contactValue.toLowerCase() === client.email.toLowerCase())
    );
    const acc = store.clients[client.uid];
    res.json({
      exportedAtIso: new Date().toISOString(),
      controller: 'Eli Z. Goetter — Personalized Neuromuscular Therapy',
      profile: acc ? toPublicClientProfile(acc) : null,
      progressHistory: store.progressByClient[client.uid] || [],
      inquiries: ownLeads,
    });
  });

  app.delete('/api/client/account', async (req, res) => {
    const client = await authenticateClientRequest(req, res);
    if (!client) return;

    delete store.clients[client.uid];
    delete store.progressByClient[client.uid];
    store.leads = store.leads.filter((l) => l.clientUid !== client.uid);
    for (const [tok, sess] of clientSessions.entries()) {
      if (sess.uid === client.uid) {
        clientSessions.delete(tok);
      }
    }
    saveStore();
    res.json({ ok: true });
  });

  // 6. Protected Admin CRM, Visit Analytics, WhatsApp/Telegram Bot Alerts & Posture Progress Endpoints
  app.get('/api/admin/dashboard', requireAdminAuth, (_req, res) => {
    const clientList = Object.values(store.clients)
      .map(toPublicClientProfile)
      .sort((a, b) => b.lastSeenAtIso.localeCompare(a.lastSeenAtIso));
    res.json({
      visits: store.visits.slice().reverse(),
      leads: store.leads,
      clients: clientList,
      progressByClient: store.progressByClient,
      whatsappConfig: toPublicWhatsAppConfig(getEffectiveWhatsAppConfig()),
      whatsappLogs: store.whatsappLogs.slice(0, 25),
      whatsappBotStatus: getEmbeddedWhatsAppBotStatus(),
    });
  });

  app.get('/api/admin/whatsapp/bot/status', requireAdminAuth, (_req, res) => {
    res.json({
      whatsappBotStatus: getEmbeddedWhatsAppBotStatus(),
      whatsappConfig: toPublicWhatsAppConfig(getEffectiveWhatsAppConfig()),
    });
  });

  app.post(
    '/api/admin/whatsapp/bot/connect',
    requireAdminAuth,
    async (req, res) => {
      const freshReset = Boolean(req.body?.reset);
      await startEmbeddedWhatsAppBot(freshReset);
      // Wait briefly so fast QR generation is often included immediately
      await new Promise((r) => setTimeout(r, 900));
      res.json({
        whatsappBotStatus: getEmbeddedWhatsAppBotStatus(),
      });
    }
  );

  app.post(
    '/api/admin/whatsapp/bot/pair-code',
    requireAdminAuth,
    async (req, res) => {
      const digits = clampString(req.body?.phone, 24).replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 18) {
        res.status(400).json({
          error:
            'Enter the WhatsApp phone number with country code (digits, e.g. 79991234567).',
        });
        return;
      }
      try {
        if (!waBotSocket || waBotState === 'disconnected') {
          await startEmbeddedWhatsAppBot(true);
          await new Promise((r) => setTimeout(r, 1500));
        }
        if (!waBotSocket) {
          res.status(500).json({ error: 'Bot socket is not ready yet.' });
          return;
        }
        const rawCode = await waBotSocket.requestPairingCode(digits);
        waBotPairingCode =
          rawCode.length === 8
            ? `${rawCode.slice(0, 4)}-${rawCode.slice(4)}`
            : rawCode;
        res.json({
          pairingCode: waBotPairingCode,
          whatsappBotStatus: getEmbeddedWhatsAppBotStatus(),
        });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? clampString(err.message, 160)
              : 'Could not request pairing code. Use QR code scan instead.',
        });
      }
    }
  );

  app.post(
    '/api/admin/whatsapp/bot/disconnect',
    requireAdminAuth,
    async (_req, res) => {
      await stopEmbeddedWhatsAppBot(true);
      res.json({
        whatsappBotStatus: getEmbeddedWhatsAppBotStatus(),
      });
    }
  );

  app.post(
    '/api/admin/whatsapp/telegram-detect',
    requireAdminAuth,
    async (req, res) => {
      const current = getEffectiveWhatsAppConfig();
      const candidateTok =
        typeof req.body?.telegramBotToken === 'string' &&
        req.body.telegramBotToken.trim().length > 0
          ? clampString(req.body.telegramBotToken, 128)
          : current.telegramBotToken;

      if (!TELEGRAM_TOKEN_RE.test(candidateTok)) {
        res.status(400).json({
          error:
            'Enter a valid Telegram Bot Token from @BotFather (e.g. 123456789:ABCdef...).',
        });
        return;
      }

      try {
        const resp = await fetch(
          `https://api.telegram.org/bot${candidateTok}/getUpdates?limit=15`,
          { signal: AbortSignal.timeout(10_000) }
        );
        const data = (await resp.json()) as {
          ok?: boolean;
          description?: string;
          result?: Array<{
            message?: {
              chat?: {
                id?: number;
                first_name?: string;
                username?: string;
                title?: string;
              };
            };
            my_chat_member?: {
              chat?: {
                id?: number;
                first_name?: string;
                username?: string;
                title?: string;
              };
            };
          }>;
        };
        if (!resp.ok || !data.ok) {
          res.status(400).json({
            error: data.description || 'Telegram rejected the Bot Token.',
          });
          return;
        }
        const updates = (data.result || []).slice().reverse();
        let detectedChatId = '';
        let detectedLabel = '';
        for (const u of updates) {
          const chat = u.message?.chat || u.my_chat_member?.chat;
          if (chat && typeof chat.id === 'number') {
            detectedChatId = String(chat.id);
            detectedLabel =
              (chat.username ? `@${chat.username}` : '') ||
              chat.first_name ||
              chat.title ||
              detectedChatId;
            break;
          }
        }

        if (!detectedChatId) {
          res.status(404).json({
            error:
              'No messages found yet. Open your bot in Telegram, press /start, and click Auto-Detect again.',
          });
          return;
        }

        store.whatsappConfig = {
          ...current,
          enabled: true,
          provider: 'telegram_bot',
          telegramBotToken: candidateTok,
          telegramChatId: detectedChatId,
          updatedAtIso: new Date().toISOString(),
        };
        saveStore();

        res.json({
          chatId: detectedChatId,
          chatLabel: detectedLabel,
          whatsappConfig: toPublicWhatsAppConfig(store.whatsappConfig),
        });
      } catch {
        res.status(502).json({
          error: 'Could not reach api.telegram.org from server.',
        });
      }
    }
  );

  app.put('/api/admin/whatsapp', requireAdminAuth, (req, res) => {
    const current = getEffectiveWhatsAppConfig();
    const rawProvider = clampString(req.body?.provider, 24);
    const provider: WhatsAppProviderType =
      rawProvider === 'telegram_bot' ||
      rawProvider === 'green_api' ||
      rawProvider === 'meta_cloud'
        ? rawProvider
        : 'self_hosted_bot';

    const recipientPhone = clampString(req.body?.recipientPhone, 28);
    const enabled = Boolean(req.body?.enabled);
    const notifyNewLeads = req.body?.notifyNewLeads !== false;
    const notifyNewRegistrations = req.body?.notifyNewRegistrations !== false;

    const nextTelegramToken =
      typeof req.body?.telegramBotToken === 'string' &&
      req.body.telegramBotToken.trim().length > 0
        ? clampString(req.body.telegramBotToken, 128)
        : current.telegramBotToken;
    const nextTelegramChatId =
      typeof req.body?.telegramChatId === 'string'
        ? clampString(req.body.telegramChatId, 32)
        : current.telegramChatId;

    const nextGreenHost = sanitizeGreenApiOrigin(
      typeof req.body?.greenApiHost === 'string'
        ? req.body.greenApiHost
        : current.greenApiHost
    );
    const nextGreenInstance =
      typeof req.body?.greenIdInstance === 'string'
        ? clampString(req.body.greenIdInstance, 32).replace(/\D/g, '')
        : current.greenIdInstance;
    const nextGreenToken =
      typeof req.body?.greenApiToken === 'string' &&
      req.body.greenApiToken.trim().length > 0
        ? clampString(req.body.greenApiToken, 128)
        : current.greenApiToken;

    const nextMetaPhoneId =
      typeof req.body?.metaPhoneNumberId === 'string'
        ? clampString(req.body.metaPhoneNumberId, 32).replace(/\D/g, '')
        : current.metaPhoneNumberId;
    const nextMetaToken =
      typeof req.body?.metaAccessToken === 'string' &&
      req.body.metaAccessToken.trim().length > 0
        ? clampString(req.body.metaAccessToken, 512)
        : current.metaAccessToken;

    store.whatsappConfig = {
      enabled,
      provider,
      recipientPhone,
      notifyNewLeads,
      notifyNewRegistrations,
      telegramBotToken: nextTelegramToken,
      telegramChatId: nextTelegramChatId,
      greenApiHost: nextGreenHost,
      greenIdInstance: nextGreenInstance,
      greenApiToken: nextGreenToken,
      metaPhoneNumberId: nextMetaPhoneId,
      metaAccessToken: nextMetaToken,
      updatedAtIso: new Date().toISOString(),
    };
    saveStore();

    res.json({
      whatsappConfig: toPublicWhatsAppConfig(store.whatsappConfig),
      whatsappLogs: store.whatsappLogs.slice(0, 25),
      whatsappBotStatus: getEmbeddedWhatsAppBotStatus(),
    });
  });

  app.post('/api/admin/whatsapp/test', requireAdminAuth, async (_req, res) => {
    const cfg = getEffectiveWhatsAppConfig();
    const testText = [
      '✅ *Eli Z. Goetter — Bot Alerts Connected*',
      'New client registrations and posture inquiries will arrive here automatically.',
    ].join('\n');
    const result = await sendWhatsAppMessageDirect(cfg, 'test', testText);
    res.json({
      ok: result.ok,
      detail: result.detail,
      whatsappLogs: store.whatsappLogs.slice(0, 25),
    });
  });

  app.patch('/api/admin/leads/:leadId', requireAdminAuth, (req, res) => {
    const lead = store.leads.find((l) => l.id === req.params.leadId);
    if (!lead) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const rawStatus = clampString(req.body?.status, 16);
    if (
      rawStatus === 'new' ||
      rawStatus === 'in_review' ||
      rawStatus === 'replied' ||
      rawStatus === 'scheduled' ||
      rawStatus === 'archived'
    ) {
      lead.status = rawStatus;
    }
    if (typeof req.body?.adminNotes === 'string') {
      lead.adminNotes = clampString(req.body.adminNotes, 2000);
    }
    lead.updatedAtIso = new Date().toISOString();
    saveStore();
    res.json({ lead });
  });

  app.delete('/api/admin/leads/:leadId', requireAdminAuth, (req, res) => {
    store.leads = store.leads.filter((l) => l.id !== req.params.leadId);
    saveStore();
    res.json({ ok: true });
  });

  app.post('/api/admin/leads/:leadId/messages', requireAdminAuth, (req, res) => {
    const lead = store.leads.find((l) => l.id === req.params.leadId);
    if (!lead) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const body = clampString(req.body?.body, 2000);
    if (!body) {
      res.status(400).json({ error: 'Reply body required.' });
      return;
    }
    const channel =
      req.body?.deliveryChannel === 'email_logged' ? 'email_logged' : 'portal';

    const msg: ServerLeadMessage = {
      id: `msg_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      leadId: lead.id,
      senderUid: 'admin_eli',
      senderRole: 'admin',
      senderName: 'Eli Z. Goetter',
      body,
      deliveryChannel: channel,
      createdAtIso: new Date().toISOString(),
    };
    lead.messages.push(msg);
    if (lead.status === 'new' || lead.status === 'in_review') {
      lead.status = 'replied';
    }
    lead.updatedAtIso = msg.createdAtIso;
    saveStore();
    res.json({ message: msg, lead });
  });

  app.post(
    '/api/admin/clients/:clientUid/progress',
    requireAdminAuth,
    (req, res) => {
      const targetUid = clampString(req.params.clientUid, 128);
      if (!store.clients[targetUid]) {
        res.status(404).json({ error: 'Registered client not found.' });
        return;
      }

      const alignmentScore = clampNumber(req.body?.alignmentScore, 0, 100, 72);
      const headOffsetMm = clampNumber(req.body?.headOffsetMm, 0, 80, 14);
      const shoulderTiltDeg = clampNumber(
        req.body?.shoulderTiltDeg,
        0,
        25,
        1.8
      );
      const pelvicTiltDeg = clampNumber(req.body?.pelvicTiltDeg, 0, 35, 9);
      const painLevel = clampNumber(req.body?.painLevel, 0, 10, 3);

      const rawPhase = clampString(req.body?.phase, 24);
      const phase: ServerPostureProgressEntry['phase'] =
        rawPhase === 'decompression' ||
        rawPhase === 'joint_stacking' ||
        rawPhase === 'maintenance'
          ? rawPhase
          : 'assessment';

      const summary = clampString(req.body?.summary, 1200);
      if (!summary) {
        res.status(400).json({
          error:
            'Please enter a brief clinical progress summary for the client.',
        });
        return;
      }

      const rawExercises = Array.isArray(req.body?.exercises)
        ? req.body.exercises
        : [];
      const exercises = rawExercises
        .map((ex: unknown) => clampString(ex, 220))
        .filter((ex: string) => ex.length > 0)
        .slice(0, 6);

      const entry: ServerPostureProgressEntry = {
        id: `prog_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
        clientUid: targetUid,
        authorRole: 'admin',
        authorName: 'Eli Z. Goetter',
        alignmentScore,
        headOffsetMm,
        shoulderTiltDeg,
        pelvicTiltDeg,
        painLevel,
        phase,
        summary,
        exercises,
        completedExercisesCount: 0,
        createdAtIso: new Date().toISOString(),
      };

      const existing = store.progressByClient[targetUid] || [];
      store.progressByClient[targetUid] = [entry, ...existing].slice(0, 80);
      saveStore();
      res.json({
        entry,
        progress: store.progressByClient[targetUid],
      });
    }
  );

  // Return clean 404 JSON for unknown /api/* endpoints
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  // Vite middleware for development / Static dist serving for production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath, { dotfiles: 'deny' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  const HOST = process.env.HOST || '0.0.0.0';
  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
  });
}

void startServer();
