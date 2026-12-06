import { describe, it, expect } from 'vitest';
import {
  aggregateDirEdges,
  extractReadmeCommands,
  parseManifests,
  pickManifestPaths,
} from '../src/modules/repo-intel/onboarding-facts.js';

describe('onboarding facts (pure, no LLM)', () => {
  it('AC-7: stack and scripts come from manifests, deterministically', () => {
    const tree = ['package.json', 'pnpm-lock.yaml', 'src/a.ts', 'src/b.tsx', 'Makefile'];
    const manifests = [
      {
        path: 'package.json',
        text: JSON.stringify({
          scripts: { build: 'tsc', dev: 'tsx watch', zeta: 'x' },
          dependencies: { fastify: '^5' },
          devDependencies: { typescript: '^5', vitest: '^2' },
        }),
      },
      { path: 'Makefile', text: 'test:\n\tpnpm test\n.PHONY: test\n' },
    ];
    const a = parseManifests(manifests, tree);
    expect(a.stack).toEqual(expect.arrayContaining(['TypeScript', 'Fastify', 'Vitest', 'Make']));
    expect(a.scripts.map((s) => s.command)).toEqual([
      'pnpm install',
      'pnpm run dev',
      'pnpm run build',
      'pnpm run zeta',
      'make test',
    ]);
    expect(parseManifests(manifests, tree)).toEqual(a);
  });

  it('AC-7: invalid package.json yields no scripts (no throw)', () => {
    expect(parseManifests([{ path: 'package.json', text: '{nope' }], ['package.json']).scripts).toEqual([]);
  });

  it('AC-7: README commands only from shell fences', () => {
    const md = '```sh\n$ pnpm install\nnot a command\n```\n```json\nnpm run x\n```\n';
    expect(extractReadmeCommands(md).map((c) => c.command)).toEqual(['pnpm install']);
  });

  it('picks manifests at depth <= 1 only', () => {
    expect(pickManifestPaths(['go.mod', 'a/package.json', 'a/b/package.json'])).toEqual([
      'go.mod',
      'a/package.json',
    ]);
  });

  it('collapses file edges into directory edges, no self edges', () => {
    const edges = aggregateDirEdges([
      { fromFile: 'server/a.ts', toFile: 'shared/x.ts' },
      { fromFile: 'server/b.ts', toFile: 'shared/x.ts' },
      { fromFile: 'server/a.ts', toFile: 'server/b.ts' },
    ]);
    expect(edges).toEqual([{ from: 'server', to: 'shared', weight: 2 }]);
  });
});
