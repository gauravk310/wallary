import { describe, expect, it } from 'vitest';
import { resolveTargetFileName, sanitizeDriveSegment } from '../googleDrive';

describe('googleDrive naming helpers', () => {
  it('sanitizes slashes and whitespace in folder/file segments', () => {
    expect(sanitizeDriveSegment('  Personal / Docs\\ID  ')).toBe('Personal - Docs-ID');
  });

  it('appends original file extension when desired name has none', () => {
    expect(resolveTargetFileName('pancard', 'pan_image.jpg')).toBe('pancard.jpg');
    expect(resolveTargetFileName('aadhaar', 'scan.png')).toBe('aadhaar.png');
  });

  it('keeps extension if desired name already includes one', () => {
    expect(resolveTargetFileName('pancard.pdf', 'scan.pdf')).toBe('pancard.pdf');
  });

  it('falls back to original filename when desired name is empty', () => {
    expect(resolveTargetFileName('   ', 'document.docx')).toBe('document.docx');
  });
});
