import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import type { LookupFunction } from 'node:net';
import { ValidationError } from '../../platform/errors.js';

/**
 * Outbound fetch of a user-supplied URL (skill import from URL).
 *
 * The URL comes from the user, so this is an SSRF surface. Guards:
 *  - https only, default port, no credentials in the URL;
 *  - every DNS answer is checked and the socket connects to the CHECKED
 *    address (custom `lookup`), so a rebinding DNS cannot swap in 127.0.0.1;
 *  - loopback / private / link-local / CGNAT / multicast / metadata ranges are
 *    refused (v4, v6 and v4-mapped v6);
 *  - at most MAX_REDIRECTS redirects, each re-validated from scratch;
 *  - a hard byte limit (stream aborted past it) and a timeout.
 * The body is returned as bytes; parsing stays in the skills module.
 */
export interface UrlFetcher {
  /**
   * `maxRedirects` defaults to 3; pass 0 to refuse any redirect (a redirect then
   * rejects with a ValidationError instead of being followed).
   */
  fetch(url: string, opts: { maxBytes: number; maxRedirects?: number }): Promise<{ url: string; bytes: Buffer }>;
}

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;

const BLOCKED = new net.BlockList();
for (const [net4, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  BLOCKED.addSubnet(net4, prefix, 'ipv4');
}
for (const [net6, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
  ['64:ff9b::', 96],
] as const) {
  BLOCKED.addSubnet(net6, prefix, 'ipv6');
}

/** True when an address must never be fetched (internal, local or special). */
export function isBlockedAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return isBlockedAddress(mapped[1]!);
  const family = net.isIP(address);
  if (family === 4) return BLOCKED.check(address, 'ipv4');
  if (family === 6) return BLOCKED.check(address, 'ipv6');
  return true;
}

/**
 * Validate a user URL and rewrite a GitHub "blob" page to its raw file
 * (github.com/o/r/blob/ref/path → raw.githubusercontent.com/o/r/ref/path).
 */
export function normalizeImportUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ValidationError('Enter a valid URL');
  }
  if (url.protocol !== 'https:') throw new ValidationError('Only https:// URLs can be imported');
  if (url.username || url.password) throw new ValidationError('URLs with credentials are not allowed');
  if (url.port && url.port !== '443') throw new ValidationError('Only the default https port is allowed');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && isBlockedAddress(host)) throw new ValidationError('This address is not allowed');
  if (url.hostname === 'github.com') {
    const m = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(url.pathname);
    if (m) return new URL(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`);
  }
  return url;
}

/** DNS lookup that refuses internal answers; the socket uses what it returns. */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 0);
    const list = addresses as dns.LookupAddress[];
    const bad = list.find((a) => isBlockedAddress(a.address));
    if (list.length === 0 || bad) {
      return callback(new ValidationError('This address is not allowed') as NodeJS.ErrnoException, '', 0);
    }
    if ((options as dns.LookupOptions).all) return callback(null, list as unknown as string, 0);
    return callback(null, list[0]!.address, list[0]!.family);
  });
};

function getOnce(url: URL, maxBytes: number): Promise<{ redirect?: string; bytes?: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { lookup: safeLookup, timeout: TIMEOUT_MS, headers: { accept: 'text/markdown, text/plain, application/zip, */*' } },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: new URL(res.headers.location, url).toString() });
        }
        if (status !== 200) {
          res.resume();
          return reject(new ValidationError(`The URL answered HTTP ${status}`));
        }
        const declared = Number(res.headers['content-length'] ?? 0);
        if (declared > maxBytes) {
          res.destroy();
          return reject(new ValidationError('The file is too large (max 2 MB)'));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (c: Buffer) => {
          size += c.length;
          if (size > maxBytes) {
            res.destroy();
            reject(new ValidationError('The file is too large (max 2 MB)'));
            return;
          }
          chunks.push(c);
        });
        res.on('end', () => resolve({ bytes: Buffer.concat(chunks) }));
        res.on('error', reject);
      },
    );
    req.on('timeout', () => req.destroy(new ValidationError('The URL did not answer in time')));
    req.on('error', (err) =>
      reject(err instanceof ValidationError ? err : new ValidationError(`Could not fetch the URL: ${err.message}`)),
    );
  });
}

export class HttpsUrlFetcher implements UrlFetcher {
  async fetch(
    raw: string,
    opts: { maxBytes: number; maxRedirects?: number },
  ): Promise<{ url: string; bytes: Buffer }> {
    let url = normalizeImportUrl(raw);
    const maxRedirects = Math.min(opts.maxRedirects ?? MAX_REDIRECTS, MAX_REDIRECTS);
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const r = await getOnce(url, opts.maxBytes);
      if (r.bytes) return { url: url.toString(), bytes: r.bytes };
      url = normalizeImportUrl(r.redirect!);
    }
    throw new ValidationError('Too many redirects');
  }
}
