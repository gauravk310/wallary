export interface MinimalMessageKey {
  remoteJid?: string | null;
  fromMe?: boolean | null;
  id?: string | null;
}

export interface MinimalMessageContent {
  conversation?: string | null;
  extendedTextMessage?: {
    text?: string | null;
  } | null;
}

/**
 * Strips multi-device suffix (e.g. "1234567890:12@s.whatsapp.net" -> "1234567890@s.whatsapp.net").
 */
export function normalizeJid(jid?: string | null): string {
  if (!jid) return '';
  const [userPart, domain] = jid.split('@');
  if (!userPart || !domain) return jid;
  const bareUser = userPart.split(':')[0];
  return `${bareUser}@${domain}`;
}

/**
 * Extracts plain text from standard WhatsApp text message payloads.
 */
export function extractText(message?: MinimalMessageContent | null): string {
  if (!message) return '';
  if (typeof message.conversation === 'string') {
    return message.conversation;
  }
  if (typeof message.extendedTextMessage?.text === 'string') {
    return message.extendedTextMessage.text;
  }
  return '';
}

/**
 * Returns true only when the message was sent by the connected account itself
 * to its own self-chat ("Message Yourself"), never from or to anyone else.
 */
export function isSelfChatMessage(
  msgKey: MinimalMessageKey | undefined | null,
  selfJids: Iterable<string>
): boolean {
  if (!msgKey || msgKey.fromMe !== true) {
    return false;
  }
  const normalizedRemote = normalizeJid(msgKey.remoteJid);
  if (!normalizedRemote) return false;

  for (const jid of selfJids) {
    if (normalizeJid(jid) === normalizedRemote) {
      return true;
    }
  }
  return false;
}

const BOT_REPLY_PREFIXES = [
  'hi! your wallary vault is empty',
  'hi! send a document name',
  'you have no documents saved in wallary',
  'no document found',
  '📂 *your wallary documents',
  '📄 *',
  'found *',
];

/**
 * Returns true if the text matches a Wallary bot-generated reply format,
 * preventing infinite self-reply loops even across multiple sessions or restarts.
 */
export function isLikelyBotReply(text: string): boolean {
  const normalized = text.trim().toLowerCase();
  if (!normalized) return false;
  return BOT_REPLY_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

/**
 * Determines whether the bot should process a self-chat message.
 * Guards against non-self chats, other senders, empty text, bot replies, and bot-sent loop IDs.
 */
export function shouldHandleSelfChatMessage(
  text: string,
  msgKey: MinimalMessageKey | undefined | null,
  selfJids: Iterable<string>,
  botSentIds: ReadonlySet<string>
): boolean {
  if (!isSelfChatMessage(msgKey, selfJids)) {
    return false;
  }
  if (msgKey?.id && botSentIds.has(msgKey.id)) {
    return false;
  }
  if (isLikelyBotReply(text)) {
    return false;
  }
  return text.trim().length > 0;
}

/**
 * Determines whether the bot should reply with "Hi".
 * Guards against non-self chats, other senders, non-"Hi" text, and bot-sent loop IDs.
 */
export function shouldReplyHi(
  text: string,
  msgKey: MinimalMessageKey | undefined | null,
  selfJids: Iterable<string>,
  botSentIds: ReadonlySet<string>
): boolean {
  if (!shouldHandleSelfChatMessage(text, msgKey, selfJids, botSentIds)) {
    return false;
  }
  return text.trim().toLowerCase() === 'hi';
}
