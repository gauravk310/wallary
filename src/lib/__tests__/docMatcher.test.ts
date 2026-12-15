import { describe, expect, it } from 'vitest';
import type { UserFileDTO } from '../files';
import {
  extractSearchQuery,
  formatDocumentReply,
  matchDocumentQuery,
} from '../whatsapp/docMatcher';

const sampleFiles: UserFileDTO[] = [
  {
    id: '1',
    driveFileId: 'drv-1',
    fileName: 'pancard.pdf',
    docName: 'pancard',
    normalizedName: 'pancard',
    category: 'Personal',
    subCategory: 'ID',
    drivePath: 'Wallary/Personal/ID/pancard.pdf',
    driveUrl: 'https://drive.google.com/file/d/drv-1/view',
    mimeType: 'application/pdf',
    size: 1024,
    owner: 'user@example.com',
    uploadedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '2',
    driveFileId: 'drv-2',
    fileName: 'aadhaarcard.jpg',
    docName: 'aadhaarcard',
    normalizedName: 'aadhaarcard',
    category: 'Personal',
    subCategory: 'ID',
    drivePath: 'Wallary/Personal/ID/aadhaarcard.jpg',
    driveUrl: 'https://drive.google.com/file/d/drv-2/view',
    mimeType: 'image/jpeg',
    size: 2048,
    owner: 'user@example.com',
    uploadedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: '3',
    driveFileId: 'drv-3',
    fileName: 'birthcertificate.pdf',
    docName: 'birthcertificate',
    normalizedName: 'birthcertificate',
    category: 'Family',
    subCategory: 'Kids',
    drivePath: 'Wallary/Family/Kids/birthcertificate.pdf',
    driveUrl: 'https://drive.google.com/file/d/drv-3/view',
    mimeType: 'application/pdf',
    size: 4096,
    owner: 'user@example.com',
    uploadedAt: '2026-01-01T00:00:00.000Z',
  },
];

describe('docMatcher', () => {
  it('strips conversational filler words from queries', () => {
    expect(extractSearchQuery('Please send my pan card link').compactKey).toBe('pancard');
    expect(extractSearchQuery('give me aadhar').compactKey).toBe('aadhar');
  });

  it('matches exact and casual document queries', () => {
    const pan = matchDocumentQuery('pancard', sampleFiles);
    expect(pan.type).toBe('match');
    if (pan.type === 'match') {
      expect(pan.files.map((f) => f.id)).toEqual(['1']);
    }

    const casualPan = matchDocumentQuery('send my pan card', sampleFiles);
    expect(casualPan.type).toBe('match');
    if (casualPan.type === 'match') {
      expect(casualPan.files.map((f) => f.id)).toEqual(['1']);
    }

    const aadharTypo = matchDocumentQuery('adhaar', sampleFiles);
    expect(aadharTypo.type).toBe('match');
    if (aadharTypo.type === 'match') {
      expect(aadharTypo.files.map((f) => f.id)).toEqual(['2']);
    }

    const birth = matchDocumentQuery('birth certificate', sampleFiles);
    expect(birth.type).toBe('match');
    if (birth.type === 'match') {
      expect(birth.files.map((f) => f.id)).toEqual(['3']);
    }
  });

  it('returns all matching files when multiple documents match', () => {
    const duplicatePanFiles: UserFileDTO[] = [
      ...sampleFiles,
      {
        ...sampleFiles[0],
        id: '4',
        driveFileId: 'drv-4',
        category: 'Family',
        subCategory: 'Mom',
        driveUrl: 'https://drive.google.com/file/d/drv-4/view',
      },
    ];

    const res = matchDocumentQuery('pancard', duplicatePanFiles);
    expect(res.type).toBe('match');
    if (res.type === 'match') {
      expect(res.files).toHaveLength(2);
      const reply = formatDocumentReply(res, duplicatePanFiles);
      expect(reply).toContain('https://drive.google.com/file/d/drv-1/view');
      expect(reply).toContain('https://drive.google.com/file/d/drv-4/view');
    }
  });

  it('recognizes greetings and list commands', () => {
    expect(matchDocumentQuery('Hi', sampleFiles).type).toBe('greeting');
    expect(matchDocumentQuery('list', sampleFiles).type).toBe('list');
    expect(matchDocumentQuery('my docs', sampleFiles).type).toBe('list');
  });

  it('returns not_found for unknown document requests', () => {
    const res = matchDocumentQuery('passport', sampleFiles);
    expect(res.type).toBe('not_found');
    expect(formatDocumentReply(res, sampleFiles)).toContain('No document found');
  });
});
