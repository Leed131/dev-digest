import { describe, it, expect } from 'vitest';
import { HttpsUrlFetcher, isBlockedAddress, normalizeImportUrl } from '../src/adapters/http/url-fetcher.js';
import { fileNameFromUrl } from '../src/modules/skills/helpers.js';

describe('isBlockedAddress', () => {
  it('blocks loopback, private, link-local (cloud metadata), CGNAT and v4-mapped v6', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.10', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', 'not-an-ip']) {
      expect(isBlockedAddress(ip), ip).toBe(true);
    }
  });

  it('allows public addresses', () => {
    for (const ip of ['185.199.108.133', '140.82.112.3', '2606:50c0:8000::154']) {
      expect(isBlockedAddress(ip), ip).toBe(false);
    }
  });
});

describe('normalizeImportUrl', () => {
  it('accepts https and rewrites a GitHub blob page to the raw file', () => {
    expect(normalizeImportUrl('https://github.com/acme/skills/blob/main/api/SKILL.md').toString()).toBe(
      'https://raw.githubusercontent.com/acme/skills/main/api/SKILL.md',
    );
    expect(normalizeImportUrl(' https://gist.githubusercontent.com/u/1/raw/x.md ').hostname).toBe('gist.githubusercontent.com');
  });

  it('rejects http, credentials, custom ports, internal IP literals and garbage', () => {
    expect(() => normalizeImportUrl('http://example.com/a.md')).toThrow(/https/);
    expect(() => normalizeImportUrl('file:///etc/passwd')).toThrow(/https/);
    expect(() => normalizeImportUrl('https://user:pw@example.com/a.md')).toThrow(/credentials/);
    expect(() => normalizeImportUrl('https://example.com:8443/a.md')).toThrow(/port/);
    expect(() => normalizeImportUrl('https://169.254.169.254/latest/meta-data')).toThrow(/not allowed/);
    expect(() => normalizeImportUrl('https://[::1]/a.md')).toThrow(/not allowed/);
    expect(() => normalizeImportUrl('not a url')).toThrow(/valid URL/);
  });
});

describe('HttpsUrlFetcher', () => {
  it('refuses a host name that resolves to loopback (checked at connect time)', async () => {
    await expect(new HttpsUrlFetcher().fetch('https://localhost/skill.md', { maxBytes: 1024 })).rejects.toThrow(
      /not allowed/,
    );
  });
});

describe('fileNameFromUrl', () => {
  it('keeps a .md/.zip name and treats a bare path as markdown', () => {
    expect(fileNameFromUrl('https://raw.githubusercontent.com/a/b/main/SKILL.md')).toBe('SKILL.md');
    expect(fileNameFromUrl('https://example.com/pack.zip')).toBe('pack.zip');
    expect(fileNameFromUrl('https://gist.githubusercontent.com/u/1/raw')).toBe('raw.md');
    expect(fileNameFromUrl('https://example.com/')).toBe('skill.md');
  });
});
