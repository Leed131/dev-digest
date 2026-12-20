import { createHash } from 'node:crypto';
import { stringify } from 'yaml';
import { AgentManifest, type CiFailOn, type ReviewStrategy } from '@devdigest/shared';

/** The saved agent fields the manifest is built from (AC-7). */
export interface ManifestSource {
  name: string;
  model: string;
  systemPrompt: string;
  strategy: ReviewStrategy;
  ciFailOn: CiFailOn;
}

/**
 * Build `.devdigest/agents/<slug>.yaml` from the SAVED agent. Validated with the
 * same `AgentManifest` schema the runner loads before it is returned. CI always
 * runs through OpenRouter (AC-13), so provider is fixed.
 */
export function buildManifestYaml(agent: ManifestSource, skillSlugs: string[]): string {
  const manifest = AgentManifest.parse({
    name: agent.name,
    provider: 'openrouter',
    model: agent.model,
    system_prompt: agent.systemPrompt,
    skills: skillSlugs,
    strategy: agent.strategy,
    ci_fail_on: agent.ciFailOn,
  });
  return stringify(manifest, { lineWidth: 0 });
}

export function manifestHash(yaml: string): string {
  return createHash('sha256').update(yaml).digest('hex');
}
