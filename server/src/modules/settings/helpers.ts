import type { Settings } from '@devdigest/shared';

/** A persisted settings key/value row (non-secret prefs). */
export interface SettingsRow {
  key: string;
  value: unknown;
}

/** Collapse key/value setting rows into a flat `Settings` object. */
export function rowsToSettings(rows: SettingsRow[]): Settings {
  const out: Record<string, unknown> = {};
  for (const r of rows) out[r.key] = r.value;
  return out as Settings;
}

/**
 * Message for a failed connection test. Provider SDK errors can echo the key
 * back, so every occurrence of a candidate `key` is replaced by `[redacted]`
 * and the user is told the key was not saved.
 */
export function failedCheckMessage(raw: string, key: string | undefined): string {
  if (!key) return raw;
  return `${raw.split(key).join('[redacted]')} — key not saved`;
}
