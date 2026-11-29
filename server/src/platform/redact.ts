/**
 * Best-effort secret redaction for text that is about to be logged.
 * Defence in depth only: previews are already limited to trusted prompt
 * sources, and this strips common credential shapes from them.
 */
const PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{8,}/g, // OpenAI / OpenRouter / Anthropic style keys
  /\bgh[pousr]_[A-Za-z0-9]{8,}/g, // GitHub tokens
  /\bgithub_pat_[A-Za-z0-9_]{8,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\bAKIA[0-9A-Z]{8,}/g, // AWS access key id
];
const KEY_VALUE = /\b([A-Za-z0-9_.-]*(?:key|token|secret|password)[A-Za-z0-9_.-]*)\s*[=:]\s*["']?[^\s"',;]+/gi;

export const REDACTED = '[REDACTED]';

export function redactSecrets(text: string): string {
  let out = text;
  for (const re of PATTERNS) out = out.replace(re, REDACTED);
  return out.replace(KEY_VALUE, (_m, name: string) => `${name}=${REDACTED}`);
}
