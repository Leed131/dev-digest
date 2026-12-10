import { describe, it, expect, vi } from 'vitest';
import type { EvalCaseSnapshot, Finding, LLMProvider } from '@devdigest/shared';
import type { ReviewInput, ReviewOutcome } from '@devdigest/reviewer-core';
import { parseUnifiedDiff } from '../../../adapters/git/diff-parser.js';
import { buildSnapshot, datasetVersion } from '../dataset.js';
import { EvalRunner, type EvalRunStore } from '../runner.js';
import type { EvalRunRow, NewEvalRun, NewEvalRunResult } from '../repository.js';

const diff = (path: string) =>
  [`diff --git a/${path} b/${path}`, '--- /dev/null', `+++ b/${path}`, '@@ -0,0 +1,3 @@', '+a', '+b', '+c'].join('\n');

const makeLive = (): EvalCaseSnapshot[] => [
  { id: '1', name: 'one', input_diff: diff('a.ts'), expectations: [{ kind: 'must_find', file: 'a.ts', start_line: 2, end_line: 2 }] },
  { id: '2', name: 'two', input_diff: diff('b.ts'), expectations: [{ kind: 'must_find', file: 'b.ts', start_line: 3, end_line: 3 }] },
];

/** A stub "model": always reports line 2 of the case's file (no LLM involved). */
const review = vi.fn(async (input: ReviewInput): Promise<ReviewOutcome> => {
  const file = input.diff.files[0]!.path;
  const finding: Finding = {
    id: 'f', severity: 'CRITICAL', category: 'security', title: 'x', file,
    start_line: 2, end_line: 2, rationale: 'r', confidence: 0.9,
  };
  return {
    review: { verdict: 'request_changes', summary: 's', score: 50, findings: [finding] },
    grounding: '1/1 passed', dropped: [], mode: 'single-pass',
    assembly: {} as ReviewOutcome['assembly'], chunks: [], tokensIn: 10, tokensOut: 5, costUsd: 0.001, raw: '',
  };
});

function fakeStore(snapshot: EvalCaseSnapshot[]) {
  const results: NewEvalRunResult[] = [];
  let completed: Partial<NewEvalRun> = {};
  const run = {
    id: 'run-1',
    configSnapshot: { provider: 'openai', model: 'm', system_prompt: 'p', strategy: 'single-pass', prompt_version: 3, skills: [] },
    casesSnapshot: snapshot,
  } as unknown as EvalRunRow;
  const store: EvalRunStore = {
    getRunById: async () => run,
    insertResult: async (v) => void results.push(v),
    completeRun: async (_id, patch) => void (completed = patch),
  };
  return { store, results, completed: () => completed };
}

describe('eval run works on a frozen snapshot of cases', () => {
  // The runner reads only the run's stored snapshot; the end-to-end check
  // (service + Postgres) is in test/evals.it.test.ts.
  it('editing / deleting / adding a case after the run started does not change the run', async () => {
    const live = makeLive();
    const snapshot = buildSnapshot(live);
    const versionAtStart = datasetVersion(snapshot);
    const { store, results, completed } = fakeStore(snapshot);

    // The user edits the live set while the run is in flight.
    live[0]!.expectations[0]!.start_line = 99; // would make case "one" fail
    live.splice(1, 1); // delete case "two"
    live.push({ id: '3', name: 'three', input_diff: diff('c.ts'), expectations: [] });

    await new EvalRunner({
      store,
      llm: async () => ({}) as LLMProvider,
      review,
      parseDiff: parseUnifiedDiff,
    }).execute('run-1', []);

    expect(results.map((r) => r.caseName)).toEqual(['one', 'two']);
    expect(results.map((r) => r.status)).toEqual(['passed', 'failed']);
    expect(completed()).toMatchObject({ status: 'succeeded', recall: 0.5, casesPassed: 1, casesTotal: 2 });
    // The snapshot itself was deep-copied: the live edit did not leak into it.
    expect(snapshot[0]!.expectations[0]!.start_line).toBe(2);
    expect(datasetVersion(snapshot)).toBe(versionAtStart);
    expect(datasetVersion(buildSnapshot(live))).not.toBe(versionAtStart);
  });

  it('dataset version is order-independent and ignores case names', () => {
    const a = buildSnapshot([
      { id: 'x', name: 'n1', input_diff: 'd', expectations: [] },
      { id: 'y', name: 'n2', input_diff: 'e', expectations: [] },
    ]);
    const b = [a[1]!, { ...a[0]!, name: 'renamed' }];
    expect(datasetVersion(a)).toBe(datasetVersion(b));
    expect(datasetVersion(a)).toMatch(/^[0-9a-f]{8}$/);
  });

  it('a case that throws is recorded as error and the run continues', async () => {
    const { store, results, completed } = fakeStore(buildSnapshot([
      { id: '1', name: 'bad', input_diff: diff('a.ts'), expectations: [] },
      { id: '2', name: 'good', input_diff: diff('b.ts'), expectations: [{ kind: 'must_find', file: 'b.ts', start_line: 2, end_line: 2 }] },
    ]));
    const flaky = vi.fn(async (input: ReviewInput) => {
      if (input.diff.files[0]!.path === 'a.ts') throw new Error('provider 500');
      return review(input);
    });
    await new EvalRunner({ store, llm: async () => ({}) as LLMProvider, review: flaky, parseDiff: parseUnifiedDiff }).execute('run-1', []);
    expect(results.map((r) => [r.caseName, r.status])).toEqual([['bad', 'error'], ['good', 'passed']]);
    expect(completed()).toMatchObject({ status: 'succeeded', casesPassed: 1, casesTotal: 2, recall: 1 });
  });

  it('a missing provider key fails the whole run without metrics', async () => {
    const { store, results, completed } = fakeStore(
      buildSnapshot([{ id: '9', name: 'nine', input_diff: diff('a.ts'), expectations: [] }]),
    );
    await new EvalRunner({
      store,
      llm: async () => { throw new Error('OPENAI_API_KEY is not configured'); },
      review,
      parseDiff: parseUnifiedDiff,
    }).execute('run-1', []);
    expect(results).toHaveLength(0);
    expect(completed()).toMatchObject({ status: 'failed', error: 'OPENAI_API_KEY is not configured' });
  });
});
