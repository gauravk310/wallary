import { describe, expect, it } from 'vitest';
import {
  extractText,
  isSelfChatMessage,
  normalizeJid,
  shouldHandleSelfChatMessage,
  shouldReplyHi,
} from '../whatsapp/botFilter';

describe('botFilter', () => {
  const selfJids = ['15551234567:4@s.whatsapp.net', '987654321:2@lid'];

  it('normalizes JIDs by removing multi-device suffix', () => {
    expect(normalizeJid('15551234567:4@s.whatsapp.net')).toBe('15551234567@s.whatsapp.net');
    expect(normalizeJid('15551234567@s.whatsapp.net')).toBe('15551234567@s.whatsapp.net');
    expect(normalizeJid(undefined)).toBe('');
  });

  it('extracts text from conversation and extendedTextMessage', () => {
    expect(extractText({ conversation: 'Hi' })).toBe('Hi');
    expect(extractText({ extendedTextMessage: { text: 'Hi' } })).toBe('Hi');
    expect(extractText(null)).toBe('');
  });

  it('replies when self sends "Hi" in self-chat (phone JID or LID)', () => {
    const botSentIds = new Set<string>();
    expect(
      shouldReplyHi(
        'Hi',
        { fromMe: true, remoteJid: '15551234567@s.whatsapp.net', id: 'msg-1' },
        selfJids,
        botSentIds
      )
    ).toBe(true);

    expect(
      shouldReplyHi(
        '  hi ',
        { fromMe: true, remoteJid: '987654321@lid', id: 'msg-2' },
        selfJids,
        botSentIds
      )
    ).toBe(true);
  });

  it('ignores "Hi" from other people (fromMe: false)', () => {
    const botSentIds = new Set<string>();
    expect(
      shouldReplyHi(
        'Hi',
        { fromMe: false, remoteJid: '15559998888@s.whatsapp.net', id: 'msg-3' },
        selfJids,
        botSentIds
      )
    ).toBe(false);

    // Even if remoteJid somehow matched, fromMe: false must be rejected
    expect(
      isSelfChatMessage(
        { fromMe: false, remoteJid: '15551234567@s.whatsapp.net', id: 'msg-4' },
        selfJids
      )
    ).toBe(false);
  });

  it('ignores "Hi" sent by self to another contact or group', () => {
    const botSentIds = new Set<string>();
    expect(
      shouldReplyHi(
        'Hi',
        { fromMe: true, remoteJid: '15559998888@s.whatsapp.net', id: 'msg-5' },
        selfJids,
        botSentIds
      )
    ).toBe(false);

    expect(
      shouldReplyHi(
        'Hi',
        { fromMe: true, remoteJid: '120363000000000@g.us', id: 'msg-6' },
        selfJids,
        botSentIds
      )
    ).toBe(false);
  });

  it('ignores bot-sent message IDs to prevent infinite reply loops', () => {
    const botSentIds = new Set<string>(['bot-reply-1']);
    expect(
      shouldReplyHi(
        'Hi',
        { fromMe: true, remoteJid: '15551234567@s.whatsapp.net', id: 'bot-reply-1' },
        selfJids,
        botSentIds
      )
    ).toBe(false);
  });

  it('ignores non-Hi messages on self-chat', () => {
    const botSentIds = new Set<string>();
    expect(
      shouldReplyHi(
        'hello',
        { fromMe: true, remoteJid: '15551234567@s.whatsapp.net', id: 'msg-7' },
        selfJids,
        botSentIds
      )
    ).toBe(false);
  });

  it('allows document query messages in self-chat and blocks others', () => {
    const botSentIds = new Set<string>(['bot-reply-2']);
    expect(
      shouldHandleSelfChatMessage(
        'pancard',
        { fromMe: true, remoteJid: '15551234567@s.whatsapp.net', id: 'msg-8' },
        selfJids,
        botSentIds
      )
    ).toBe(true);

    expect(
      shouldHandleSelfChatMessage(
        'pancard',
        { fromMe: false, remoteJid: '15559998888@s.whatsapp.net', id: 'msg-9' },
        selfJids,
        botSentIds
      )
    ).toBe(false);

    expect(
      shouldHandleSelfChatMessage(
        'pancard',
        { fromMe: true, remoteJid: '15551234567@s.whatsapp.net', id: 'bot-reply-2' },
        selfJids,
        botSentIds
      )
    ).toBe(false);

    expect(
      shouldHandleSelfChatMessage(
        'Hi! Send a document name (for example: *collegeId*) or type *list* to see your 1 saved document.',
        { fromMe: true, remoteJid: '15551234567@s.whatsapp.net', id: 'msg-10' },
        selfJids,
        botSentIds
      )
    ).toBe(false);

    expect(
      shouldHandleSelfChatMessage(
        'No document found matching "test".',
        { fromMe: true, remoteJid: '15551234567@s.whatsapp.net', id: 'msg-11' },
        selfJids,
        botSentIds
      )
    ).toBe(false);
  });
});
