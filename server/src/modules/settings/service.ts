import type {
  ConnTestRequest,
  ConnTestResult,
  SecretsStatus,
  Settings,
} from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { SettingsRepository } from './repository.js';
import { GITHUB_PROVIDER, SECRET_KEY_BY_PROVIDER } from './constants.js';
import { failedCheckMessage, rowsToSettings } from './helpers.js';

/**
 * F1 — settings use cases: non-secret prefs (key/value rows), which provider
 * keys are configured (booleans only), and the provider connection test that
 * persists a candidate key ONLY after it passes a live check.
 *
 * Secret values never leave this service: the status is booleans, and failed
 * checks are redacted before they reach the response.
 */
export class SettingsService {
  private repo: SettingsRepository;

  constructor(private container: Container) {
    this.repo = new SettingsRepository(container.db);
  }

  async get(workspaceId: string): Promise<Settings> {
    return rowsToSettings(await this.repo.list(workspaceId));
  }

  async update(workspaceId: string, userId: string, patch: Record<string, unknown>): Promise<Settings> {
    await this.repo.upsertMany(workspaceId, userId, Object.entries(patch));
    return this.get(workspaceId);
  }

  /** Which provider keys are configured — never the values. */
  async secretsStatus(): Promise<SecretsStatus> {
    const entries = await Promise.all(
      (Object.entries(SECRET_KEY_BY_PROVIDER) as [keyof SecretsStatus, string][]).map(
        async ([provider, key]) => [provider, Boolean(await this.container.secrets.get(key))] as const,
      ),
    );
    return Object.fromEntries(entries) as SecretsStatus;
  }

  /**
   * Test a provider connection. S11 (security hardening): a candidate key is
   * verified with a throwaway client FIRST and persisted only if the check
   * passes — a typo must never overwrite the working key.
   */
  async testConnection({ provider, key }: ConnTestRequest): Promise<ConnTestResult> {
    const { container } = this;
    if (key && !container.secrets.set) {
      return { provider, ok: false, message: 'Secrets backend is read-only' };
    }
    let message: string;
    try {
      if (provider === GITHUB_PROVIDER) {
        const gh = key ? container.githubWithToken(key) : await container.github();
        const login = await gh.currentLogin();
        message = `Connected as @${login}`;
      } else {
        const llm = key ? await container.llmWithKey(provider, key) : await container.llm(provider);
        const models = await llm.listModels();
        message = `OK — ${models.length} models available`;
      }
    } catch (err) {
      return { provider, ok: false, message: failedCheckMessage((err as Error).message, key) };
    }
    if (key) {
      try {
        await container.secrets.set!(SECRET_KEY_BY_PROVIDER[provider], key);
        container.invalidateSecretCaches();
      } catch (err) {
        return { provider, ok: false, message: `Key verified but could not be saved: ${(err as Error).message}` };
      }
    }
    return { provider, ok: true, message };
  }
}
