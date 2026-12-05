import type { OnboardingGetResponse, OnboardingStatus, OnboardingTour } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { NotFoundError } from '../../platform/errors.js';
import { renderPrompt } from '../../platform/prompts.js';
import { resolveFeatureModel } from '../settings/feature-models.js';
import { OnboardingRepository } from './repository.js';
import { OnboardingLlmOutput } from './llm-schema.js';
import {
  assembleStored,
  buildDeterministicParts,
  buildSkeletonSections,
  capPromptFacts,
  decideMode,
  indexInfoOf,
  mergeLlmOutput,
  parseStored,
  toTourDto,
} from './helpers.js';
import { LLM_TIMEOUT_MS, ONBOARDING_PROMPT, ONBOARDING_SCHEMA_NAME } from './constants.js';

/** Minimal logger port (pino satisfies it); only metadata is ever logged. */
export interface OnboardingLog {
  info(msg: string): void;
}

/** Machine-readable reason for a failed LLM call; never carries provider text. */
function llmFailureReason(err: unknown): string {
  const name = (err as Error)?.name ?? '';
  const msg = (err as Error)?.message ?? '';
  if (/timeout|timed out|abort/i.test(`${name} ${msg}`)) return 'llm_timeout';
  if (/zod|schema|json|parse/i.test(`${name} ${msg}`)) return 'llm_invalid_output';
  return 'llm_error';
}

/** Reject after `ms` so a hung adapter can never hold the request past the bound. */
function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout: LLM call exceeded the deadline')), ms);
  });
  return Promise.race([p, deadline]).finally(() => clearTimeout(timer));
}

/**
 * Onboarding tour use cases. Facts are deterministic (repo-intel facade); at
 * most ONE structured LLM call turns them into prose. Index degraded, missing
 * stack/scripts, or an LLM failure store a deterministic skeleton instead.
 */
export class OnboardingService {
  private repo: OnboardingRepository;
  /** AC-26: concurrent generations for one repo share a single run (single API process). */
  private inflight = new Map<string, Promise<OnboardingTour>>();

  constructor(
    private container: Container,
    private log: OnboardingLog = { info: () => undefined },
  ) {
    this.repo = new OnboardingRepository(container.db);
  }

  /** Stored tour (or null) + index info. Never calls the LLM (AC-5). */
  async get(workspaceId: string, repoId: string): Promise<OnboardingGetResponse> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const index = await this.container.repoIntel.getIndexState(repoId);
    const info = indexInfoOf(index);
    const stored = parseStored(await this.repo.getJson(workspaceId, repoId));
    return {
      tour: stored ? toTourDto(stored, repo.fullName, info.head_sha) : null,
      index: info,
    };
  }

  /** Generate (or regenerate) the tour; coalesced per repo (AC-26). */
  async generate(workspaceId: string, repoId: string): Promise<OnboardingTour> {
    // Register the in-flight promise synchronously (before any await), keyed by
    // workspace + repo, so a second request that arrives while the first is
    // still resolving the repo row joins it instead of starting a second call.
    const key = `${workspaceId}:${repoId}`;
    const running = this.inflight.get(key);
    if (running) return running;
    const run = (async () => {
      const repo = await this.requireRepo(workspaceId, repoId);
      return this.run(workspaceId, repoId, repo.fullName);
    })().finally(() => this.inflight.delete(key));
    this.inflight.set(key, run);
    return run;
  }

  private async run(workspaceId: string, repoId: string, fullName: string): Promise<OnboardingTour> {
    const intel = this.container.repoIntel;
    const facts = await intel.getOnboardingFacts(repoId);
    const chains = await intel.getCriticalPaths(repoId).catch((): string[][] => []);
    const det = buildDeterministicParts(facts, chains);
    const mode = decideMode(facts);

    let status: OnboardingStatus = 'skeleton_index_degraded';
    let reason: string | null = mode.mode === 'skeleton' ? mode.reason : null;
    let sections = buildSkeletonSections(facts, det);
    let filesConsidered = det.reading.length;
    let model: string | null = null;
    let provider: string | null = null;
    let tokensIn = 0;
    let tokensOut = 0;
    let costUsd: number | null = null;
    let llmCalls = 0;
    let attempts: number | null = null;

    if (mode.mode === 'llm') {
      const choice = await resolveFeatureModel(this.container, workspaceId, 'onboarding');
      model = choice.model;
      provider = choice.provider;
      const prompt = capPromptFacts(facts, det, (s) => this.container.tokenizer.count(s));
      filesConsidered = prompt.filesConsidered;
      try {
        const llm = await this.container.llm(choice.provider);
        const system = await renderPrompt(ONBOARDING_PROMPT, {});
        llmCalls = 1;
        const res = await withDeadline(
          llm.completeStructured({
            model: choice.model,
            schema: OnboardingLlmOutput,
            schemaName: ONBOARDING_SCHEMA_NAME,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: prompt.text },
            ],
            temperature: 0.2,
            // AC-6/AC-21: exactly one call, no schema re-prompt, bounded time.
            maxRetries: 0,
            timeoutMs: LLM_TIMEOUT_MS,
          }),
          LLM_TIMEOUT_MS + 1000,
        );
        sections = mergeLlmOutput(res.data, det, prompt);
        status = 'ready';
        reason = null;
        model = res.model || choice.model;
        tokensIn = res.tokensIn;
        tokensOut = res.tokensOut;
        costUsd = res.costUsd;
        attempts = res.attempts;
      } catch (err) {
        status = 'skeleton_llm_failed';
        reason = llmFailureReason(err);
      }
    }

    const stored = assembleStored({
      status, reason, facts, det, sections, filesConsidered,
      model, provider, tokensIn, tokensOut, costUsd, now: new Date(),
    });
    await this.repo.upsert(workspaceId, repoId, stored);

    // AC-25: metadata only, never document text.
    const cost = llmCalls === 0 ? '0' : stored.cost_usd == null ? 'unknown' : String(stored.cost_usd);
    this.log.info(
      `onboarding.generate repo=${fullName} status=${status} llm_calls=${llmCalls} ` +
        `attempts=${attempts ?? 'n/a'} tokens_in=${tokensIn} tokens_out=${tokensOut} cost_usd=${cost}`,
    );
    return toTourDto(stored, fullName, facts.index.lastIndexedSha || null);
  }

  private async requireRepo(workspaceId: string, repoId: string) {
    const repo = await this.repo.getRepo(workspaceId, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    return repo;
  }
}
