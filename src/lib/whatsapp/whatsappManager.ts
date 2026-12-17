import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import { extractText, normalizeJid, shouldHandleSelfChatMessage } from './botFilter';
import { listUserFiles } from '../files';
import { formatDocumentReply, matchDocumentQuery } from './docMatcher';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'qr' | 'connected';

export interface BotLogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'incoming' | 'reply' | 'ignored' | 'error';
  message: string;
}

export interface WhatsAppPublicState {
  status: ConnectionStatus;
  qrDataUrl: string | null;
  phoneNumber: string | null;
  displayName: string | null;
  profilePicUrl: string | null;
  logs: BotLogEntry[];
}

type StateListener = (state: WhatsAppPublicState) => void;

interface UserSession {
  socket: WASocket | null;
  status: ConnectionStatus;
  qrDataUrl: string | null;
  phoneNumber: string | null;
  displayName: string | null;
  profilePicUrl: string | null;
  logs: BotLogEntry[];
  botSentIds: Set<string>;
  listeners: Set<StateListener>;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  manualDisconnect: boolean;
}

const SESSIONS_ROOT = path.join(process.cwd(), 'data', 'wa-sessions');
const MAX_LOGS = 50;
const MAX_BOT_SENT_IDS = 500;
const RECENT_REPLY_TTL_MS = 60_000;

const globalForWaGuards = globalThis as typeof globalThis & {
  __wallaryGlobalBotSentIds?: Set<string>;
  __wallaryRecentBotReplies?: Map<string, number>;
};

const globalBotSentIds =
  globalForWaGuards.__wallaryGlobalBotSentIds ??
  (globalForWaGuards.__wallaryGlobalBotSentIds = new Set<string>());

const recentBotReplies =
  globalForWaGuards.__wallaryRecentBotReplies ??
  (globalForWaGuards.__wallaryRecentBotReplies = new Map<string, number>());

class WhatsAppManager {
  private sessions = new Map<string, UserSession>();

  constructor() {
    this.restoreSavedSessions();
  }

  private restoreSavedSessions(): void {
    try {
      if (!fs.existsSync(SESSIONS_ROOT)) return;
      const entries = fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const credsPath = path.join(SESSIONS_ROOT, entry.name, 'creds.json');
        if (fs.existsSync(credsPath)) {
          void this.connect(entry.name);
        }
      }
    } catch {
      // Ignore startup session restore errors
    }
  }

  private getOrCreateSession(userId: string): UserSession {
    let session = this.sessions.get(userId);
    if (!session) {
      session = {
        socket: null,
        status: 'disconnected',
        qrDataUrl: null,
        phoneNumber: null,
        displayName: null,
        profilePicUrl: null,
        logs: [],
        botSentIds: new Set<string>(),
        listeners: new Set<StateListener>(),
        reconnectTimer: null,
        manualDisconnect: false,
      };
      this.sessions.set(userId, session);
    }
    return session;
  }

  public getPublicState(userId: string): WhatsAppPublicState {
    const s = this.getOrCreateSession(userId);
    return {
      status: s.status,
      qrDataUrl: s.qrDataUrl,
      phoneNumber: s.phoneNumber,
      displayName: s.displayName,
      profilePicUrl: s.profilePicUrl,
      logs: [...s.logs],
    };
  }

  public subscribe(userId: string, listener: StateListener): () => void {
    const session = this.getOrCreateSession(userId);
    session.listeners.add(listener);
    listener(this.getPublicState(userId));
    return () => {
      session.listeners.delete(listener);
    };
  }

  private emit(userId: string): void {
    const session = this.getOrCreateSession(userId);
    const snapshot = this.getPublicState(userId);
    for (const listener of session.listeners) {
      try {
        listener(snapshot);
      } catch {
        session.listeners.delete(listener);
      }
    }
  }

  private addLog(userId: string, type: BotLogEntry['type'], message: string): void {
    const session = this.getOrCreateSession(userId);
    const entry: BotLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      type,
      message,
    };
    session.logs.unshift(entry);
    if (session.logs.length > MAX_LOGS) {
      session.logs.length = MAX_LOGS;
    }
    this.emit(userId);
  }

  private trackBotSentId(session: UserSession, id?: string | null): void {
    if (!id) return;
    session.botSentIds.add(id);
    globalBotSentIds.add(id);
    if (session.botSentIds.size > MAX_BOT_SENT_IDS) {
      const oldest = session.botSentIds.values().next().value;
      if (oldest) session.botSentIds.delete(oldest);
    }
    if (globalBotSentIds.size > MAX_BOT_SENT_IDS * 2) {
      const oldest = globalBotSentIds.values().next().value;
      if (oldest) globalBotSentIds.delete(oldest);
    }
  }

  private trackBotReplyText(replyText: string): void {
    const key = replyText.trim();
    const now = Date.now();
    for (const [k, exp] of recentBotReplies.entries()) {
      if (exp <= now) recentBotReplies.delete(k);
    }
    recentBotReplies.set(key, now + RECENT_REPLY_TTL_MS);
  }

  private isRecentBotReply(text: string): boolean {
    const exp = recentBotReplies.get(text.trim());
    if (!exp) return false;
    if (exp <= Date.now()) {
      recentBotReplies.delete(text.trim());
      return false;
    }
    return true;
  }

  public async connect(userId: string): Promise<void> {
    const session = this.getOrCreateSession(userId);
    if (session.status === 'connecting' || session.status === 'qr' || session.status === 'connected') {
      return;
    }

    if (session.reconnectTimer) {
      clearTimeout(session.reconnectTimer);
      session.reconnectTimer = null;
    }

    session.manualDisconnect = false;
    session.status = 'connecting';
    session.qrDataUrl = null;
    this.addLog(userId, 'info', 'Starting WhatsApp connection...');

    const authDir = path.join(SESSIONS_ROOT, userId);
    if (!fs.existsSync(authDir)) {
      fs.mkdirSync(authDir, { recursive: true });
    }

    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: Browsers.appropriate('Desktop'),
      syncFullHistory: false,
      printQRInTerminal: false,
      markOnlineOnConnect: false,
    });

    session.socket = sock;

    sock.ev.on('creds.update', (creds) => {
      void saveCreds();
      if (creds.me?.name && session.status === 'connected' && creds.me.name !== session.displayName) {
        session.displayName = creds.me.name;
        this.emit(userId);
      }
    });

    sock.ev.on('contacts.upsert', (contacts) => {
      if (session.status !== 'connected') return;
      const normalized = normalizeJid(sock.user?.id);
      const selfContact = contacts.find((c) => normalizeJid(c.id) === normalized);
      const resolved = selfContact?.name || selfContact?.notify || selfContact?.verifiedName;
      if (resolved && resolved !== session.displayName) {
        session.displayName = resolved;
        this.emit(userId);
      }
    });

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
          session.status = 'qr';
          session.qrDataUrl = qrDataUrl;
          this.addLog(userId, 'info', 'QR code generated. Scan with WhatsApp Linked Devices.');
        } catch (err) {
          this.addLog(userId, 'error', `Failed to render QR code: ${String(err)}`);
        }
      }

      if (connection === 'open') {
        session.status = 'connected';
        session.qrDataUrl = null;
        const normalized = normalizeJid(sock.user?.id);
        session.phoneNumber = normalized.split('@')[0] || null;
        session.displayName = sock.user?.name || state.creds.me?.name || null;
        session.profilePicUrl = null;
        this.addLog(
          userId,
          'info',
          `WhatsApp connected (${session.displayName ?? session.phoneNumber ?? 'Self Account'}).`
        );
        try {
          const pfp =
            (await sock.profilePictureUrl(normalized, 'image').catch(() => null)) ||
            (sock.user?.id ? await sock.profilePictureUrl(sock.user.id, 'image').catch(() => null) : null);
          if (pfp && session.status === 'connected') {
            session.profilePicUrl = pfp;
            this.emit(userId);
          }
        } catch {
          // User may not have a profile picture or privacy restricts access
        }
      }

      if (connection === 'close') {
        session.socket = null;
        session.qrDataUrl = null;

        const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)
          ?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;

        if (loggedOut || session.manualDisconnect) {
          session.status = 'disconnected';
          session.phoneNumber = null;
          session.displayName = null;
          session.profilePicUrl = null;
          if (loggedOut && fs.existsSync(authDir)) {
            fs.rmSync(authDir, { recursive: true, force: true });
          }
          this.addLog(userId, 'info', 'WhatsApp disconnected.');
        } else {
          session.status = 'disconnected';
          this.addLog(userId, 'info', 'Connection closed unexpectedly. Reconnecting in 3s...');
          session.reconnectTimer = setTimeout(() => {
            void this.connect(userId);
          }, 3000);
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;

      const selfJids: string[] = [];
      if (sock.user?.id) selfJids.push(sock.user.id);
      if ((sock.user as { lid?: string } | undefined)?.lid) {
        selfJids.push((sock.user as { lid?: string }).lid!);
      }

      for (const msg of messages) {
        const text = extractText(msg.message);
        if (!text) continue;

        if (
          (msg.key.id && (session.botSentIds.has(msg.key.id) || globalBotSentIds.has(msg.key.id))) ||
          this.isRecentBotReply(text)
        ) {
          continue;
        }

        if (shouldHandleSelfChatMessage(text, msg.key, selfJids, session.botSentIds)) {
          const trimmedText = text.trim();
          this.addLog(userId, 'incoming', `Self-chat received: "${trimmedText}"`);
          const targetJid = msg.key.remoteJid;
          if (targetJid) {
            try {
              const userFiles = await listUserFiles(userId);
              const matchResult = matchDocumentQuery(trimmedText, userFiles);
              const replyText = formatDocumentReply(matchResult, userFiles);

              const preGeneratedId = `3EB0${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
              this.trackBotSentId(session, preGeneratedId);
              this.trackBotReplyText(replyText);

              const sent = await sock.sendMessage(
                targetJid,
                { text: replyText },
                { messageId: preGeneratedId }
              );
              this.trackBotSentId(session, sent?.key?.id);
              const logSummary =
                matchResult.type === 'match'
                  ? `Sent ${matchResult.files.length} Drive link(s) for "${trimmedText}".`
                  : `Replied (${matchResult.type}) for "${trimmedText}".`;
              this.addLog(userId, 'reply', logSummary);
            } catch (err) {
              this.addLog(userId, 'error', `Failed to process/reply: ${String(err)}`);
            }
          }
        }
      }
    });
  }

  public async disconnect(userId: string): Promise<void> {
    const session = this.getOrCreateSession(userId);
    session.manualDisconnect = true;

    if (session.reconnectTimer) {
      clearTimeout(session.reconnectTimer);
      session.reconnectTimer = null;
    }

    if (session.socket) {
      try {
        await session.socket.logout();
      } catch {
        try {
          session.socket.end(undefined);
        } catch {
          // ignore cleanup errors
        }
      }
      session.socket = null;
    }

    const authDir = path.join(SESSIONS_ROOT, userId);
    if (fs.existsSync(authDir)) {
      fs.rmSync(authDir, { recursive: true, force: true });
    }

    session.status = 'disconnected';
    session.qrDataUrl = null;
    session.phoneNumber = null;
    session.displayName = null;
    session.profilePicUrl = null;
    this.addLog(userId, 'info', 'WhatsApp session disconnected and cleared.');
  }
}

const globalForWa = globalThis as typeof globalThis & {
  __wallaryWaManager?: WhatsAppManager;
};

export const whatsappManager =
  globalForWa.__wallaryWaManager ?? (globalForWa.__wallaryWaManager = new WhatsAppManager());
