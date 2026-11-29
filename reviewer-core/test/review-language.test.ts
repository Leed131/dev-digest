import { describe, it, expect } from 'vitest';
import type { LLMProvider, StructuredResult } from '@devdigest/shared';
import { MockGitClient } from '../../server/src/adapters/mocks.js';
import { reviewPullRequest } from '../src/index.js';
import { ENGLISH_RETRY_MESSAGE, OUTPUT_LANGUAGE_RULE } from '../src/language.js';

/**
 * Review language guard: a flash model returned a finding entirely in Chinese
 * on the demo PR. The system prompt asks for English and a non-English answer
 * is retried once per chunk with an English reminder.
 */

const finding = (title: string, rationale: string) => ({
  id: 'f1',
  severity: 'WARNING',
  category: 'bug',
  title,
  file: 'src/config.ts',
  start_line: 11,
  end_line: 11,
  rationale,
  confidence: 0.8,
  kind: 'finding',
});
const chinese = {
  verdict: 'comment',
  summary: '缓存无界增长',
  score: 60,
  findings: [finding('缓存Map无界增长，可能造成内存泄漏', 'cache是模块级别的Map，没有清理机制。')],
};
const english = {
  verdict: 'comment',
  summary: 'Unbounded cache',
  score: 60,
  findings: [finding('Unbounded in-memory cache', 'The module-level Map is never evicted.')],
};

function scripted(answers: unknown[]) {
  const calls: { role: string; content: string }[][] = [];
  const llm = {
    id: 'openrouter',
    async completeStructured<T>(req: { model: string; messages: { role: string; content: string }[] }) {
      calls.push(req.messages);
      const data = answers[Math.min(calls.length - 1, answers.length - 1)];
      return { data: data as T, model: req.model, tokensIn: 10, tokensOut: 5, costUsd: 0.001, raw: JSON.stringify(data), attempts: 1 } as StructuredResult<T>;
    },
    async listModels() {
      return [];
    },
    async complete() {
      throw new Error('not used');
    },
    async embed() {
      return [];
    },
  } as unknown as LLMProvider;
  return { llm, calls };
}

describe('reviewPullRequest language guard', () => {
  it('puts the English rule into the system prompt; one call for an English answer', async () => {
    const { llm, calls } = scripted([english]);
    const diff = await new MockGitClient().diff();
    const out = await reviewPullRequest({ systemPrompt: 's', model: 'm', diff, llm });
    expect(calls).toHaveLength(1);
    expect(calls[0]![0]!.content).toContain(OUTPUT_LANGUAGE_RULE);
    expect(out.review.findings[0]!.title).toBe('Unbounded in-memory cache');
  });

  it('retries once with an English reminder and keeps the English findings', async () => {
    const { llm, calls } = scripted([chinese, english]);
    const diff = await new MockGitClient().diff();
    const out = await reviewPullRequest({ systemPrompt: 's', model: 'm', diff, llm });
    expect(calls).toHaveLength(2);
    expect(calls[1]!.at(-1)!.content).toBe(ENGLISH_RETRY_MESSAGE);
    expect(out.review.findings.map((f) => f.title)).toEqual(['Unbounded in-memory cache']);
    expect(out.tokensIn).toBe(20);
  });
});
