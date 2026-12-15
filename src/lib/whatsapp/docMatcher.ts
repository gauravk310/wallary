import { normalizeDocKey, type UserFileDTO } from '../files';

export type DocMatchResult =
  | { type: 'greeting' }
  | { type: 'list' }
  | { type: 'match'; files: UserFileDTO[]; query: string }
  | { type: 'not_found'; query: string };

const GREETING_WORDS = new Set(['hi', 'hello', 'hey', 'hii', 'helo', 'namaste']);
const LIST_COMMANDS = new Set(['list', 'docs', 'files', 'all', 'help', 'menu', 'myfiles', 'mydocs']);

const FILLER_WORDS = new Set([
  'send',
  'give',
  'me',
  'my',
  'get',
  'show',
  'need',
  'want',
  'please',
  'pls',
  'plz',
  'can',
  'you',
  'share',
  'find',
  'fetch',
  'the',
  'a',
  'an',
  'for',
  'of',
  'doc',
  'docs',
  'document',
  'documents',
  'file',
  'files',
  'link',
  'links',
  'drive',
  'url',
  'bhejo',
  'chahiye',
  'do',
]);

// Maps common casual queries / typos to canonical normalized document keys.
const ALIAS_GROUPS: string[][] = [
  ['pancard', 'pan', 'panid', 'permanentaccountnumber'],
  ['aadhaarcard', 'aadharcard', 'aadhaar', 'aadhar', 'adhaar', 'adhaardoc', 'uidai'],
  ['birthcertificate', 'birthcert', 'birth', 'dobcertificate', 'dob'],
  ['drivinglicense', 'drivinglicence', 'dl', 'license', 'licence', 'driverlicense'],
  ['voterid', 'votercard', 'voter', 'epic', 'electioncard'],
  ['passport', 'indianpassport'],
  ['rationcard', 'ration'],
  ['marksheet', 'marks', 'result', 'degree'],
  ['resume', 'cv'],
];

const ALIAS_LOOKUP = new Map<string, string[]>();
for (const group of ALIAS_GROUPS) {
  for (const key of group) {
    ALIAS_LOOKUP.set(key, group);
  }
}

/**
 * Strips conversational filler words from a WhatsApp message and returns
 * the remaining meaningful tokens plus a normalized compact key.
 */
export function extractSearchQuery(rawText: string): {
  rawTrimmed: string;
  tokens: string[];
  compactKey: string;
} {
  const rawTrimmed = rawText.trim();
  const cleanedTokens = rawTrimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0 && !FILLER_WORDS.has(token));

  return {
    rawTrimmed,
    tokens: cleanedTokens,
    compactKey: cleanedTokens.join(''),
  };
}

function getCandidateKeys(compactKey: string): string[] {
  const group = ALIAS_LOOKUP.get(compactKey);
  if (!group) return [compactKey];
  return Array.from(new Set([compactKey, ...group]));
}

/**
 * Matches a natural-language WhatsApp query against a user's saved Wallary files.
 */
export function matchDocumentQuery(rawText: string, files: UserFileDTO[]): DocMatchResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { type: 'not_found', query: '' };
  }

  const singleWord = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (GREETING_WORDS.has(singleWord)) {
    return { type: 'greeting' };
  }
  if (LIST_COMMANDS.has(singleWord)) {
    return { type: 'list' };
  }

  const { tokens, compactKey } = extractSearchQuery(trimmed);
  if (!compactKey) {
    return { type: 'list' };
  }

  const candidateKeys = getCandidateKeys(compactKey);

  // 1. Exact normalized document name match (or exact alias match)
  const exactMatches = files.filter((file) => {
    const fileKey = file.normalizedName || normalizeDocKey(file.docName || file.fileName);
    return candidateKeys.includes(fileKey);
  });
  if (exactMatches.length > 0) {
    return { type: 'match', files: exactMatches, query: compactKey };
  }

  // 2. Substring match against normalizedName (e.g. "pan" matching "pancard_front")
  const partialNameMatches = files.filter((file) => {
    const fileKey = file.normalizedName || normalizeDocKey(file.docName || file.fileName);
    return candidateKeys.some(
      (key) => key.length >= 2 && (fileKey.includes(key) || key.includes(fileKey))
    );
  });
  if (partialNameMatches.length > 0) {
    return { type: 'match', files: partialNameMatches, query: compactKey };
  }

  // 3. Category / Sub-Category / multi-token match
  const categoryMatches = files.filter((file) => {
    const haystack = [
      file.normalizedName || normalizeDocKey(file.fileName),
      normalizeDocKey(file.category),
      normalizeDocKey(file.subCategory),
    ].join(' ');

    return tokens.every((token) => haystack.includes(token));
  });
  if (categoryMatches.length > 0) {
    return { type: 'match', files: categoryMatches, query: compactKey };
  }

  return { type: 'not_found', query: tokens.join(' ') || trimmed };
}

/**
 * Formats a WhatsApp-friendly message for the match result.
 */
export function formatDocumentReply(result: DocMatchResult, allFiles: UserFileDTO[]): string {
  if (result.type === 'greeting') {
    if (allFiles.length === 0) {
      return 'Hi! Your Wallary vault is empty right now. Upload documents from the Wallary dashboard first, then ask for them here anytime.';
    }
    return `Hi! Send a document name (for example: *${allFiles[0].docName}*) or type *list* to see your ${allFiles.length} saved document${allFiles.length === 1 ? '' : 's'}.`;
  }

  if (result.type === 'list') {
    if (allFiles.length === 0) {
      return 'You have no documents saved in Wallary yet. Upload a document on the Wallary dashboard to access it here.';
    }
    const lines = allFiles.slice(0, 20).map(
      (f, idx) => `${idx + 1}. *${f.docName}* (${f.category} / ${f.subCategory})\n   ${f.driveUrl}`
    );
    const extra = allFiles.length > 20 ? `\n\n_...and ${allFiles.length - 20} more._` : '';
    return `📂 *Your Wallary Documents (${allFiles.length}):*\n\n${lines.join('\n\n')}${extra}`;
  }

  if (result.type === 'match') {
    if (result.files.length === 1) {
      const f = result.files[0];
      return `📄 *${f.fileName}*\n📁 ${f.category} / ${f.subCategory}\n🔗 ${f.driveUrl}`;
    }

    const lines = result.files.map(
      (f, idx) =>
        `${idx + 1}. *${f.fileName}* (${f.category} / ${f.subCategory})\n   🔗 ${f.driveUrl}`
    );
    return `Found *${result.files.length}* matching documents:\n\n${lines.join('\n\n')}`;
  }

  if (allFiles.length === 0) {
    return `No document found for "${result.query}". Your Wallary vault is currently empty—upload documents from the dashboard first.`;
  }

  const examples = allFiles
    .slice(0, 3)
    .map((f) => `*${f.docName}*`)
    .join(', ');
  return `No document found matching "${result.query}".\n\nTry ${examples}, or type *list* to see all saved documents.`;
}
