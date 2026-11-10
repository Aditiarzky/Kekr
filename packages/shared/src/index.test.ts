import { describe, expect, it } from 'vitest';
import { classifyWebsite, normalizeName } from './index.js';

describe('normalizeName', () => {
  it('normalizes Indonesian administrative prefixes and punctuation', () => {
    expect(normalizeName('Kecamatan Mayong')).toBe('mayong');
    expect(normalizeName('Kec. Mayong')).toBe('mayong');
    expect(normalizeName('Kabupaten Administrasi Kepulauan Seribu')).toBe('kepulauan seribu');
  });
});

describe('classifyWebsite', () => {
  it.each([
    ['https://wa.me/628123', 'whatsapp'],
    ['https://www.instagram.com/toko/', 'instagram'],
    ['tokocontoh.com', 'website'],
    ['', 'none'],
    ['not a url', 'other']
  ] as const)('classifies %s', (url, expected) => {
    expect(classifyWebsite(url)).toBe(expected);
  });
});
