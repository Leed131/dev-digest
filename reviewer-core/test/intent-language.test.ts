import { describe, it, expect } from 'vitest';
import type { IntentClassification, LLMProvider, StructuredResult } from '@devdigest/shared';
import {
  classifyIntent,
  isMostlyLatin,
  ENGLISH_RETRY_MESSAGE,
  NON_ENGLISH_CONFIDENCE_CAP,
  NON_ENGLISH_NOTE,
} from '../src/intent/classify.js';

/**
 * Language guard of the intent classifier: cheap flash models sometimes answer
 * in another language (seen: Chinese on "Re-detect"). The classifier asks for
 * English, retries once, and otherwise caps confidence with a note.
 */

const english: IntentClassification = {
  summary: 'Make LLM timeouts configurable via env.',
  in_scope: ['Add parseDurationMs'],
  out_of_scope: [],
  confidence: 0.9,
  missing_context: [],
};
const chinese: IntentClassification = {
  summary: '使 LLM 超时可通过环境变量配置。',
  in_scope: ['添加 parseDurationMs 函数'],
  out_of_scope: [],
  confidence: 0.9,
  missing_context: [],
};

function scripted(answers: IntentClassification[]) {
  const calls: { role: string; content: string }[][] = [];
  const llm: LLMProvider = {
    id: 'openrouter',
    async completeStructured<T>(req: { model: string; messages: { role: string; content: string }[] }) {
      calls.push(req.messages);
      const data = answers[Math.min(calls.length - 1, answers.length - 1)]!;
      return { data: data as unknown as T, model: req.model, tokensIn: 10, tokensOut: 5, costUsd: 0.001, raw: '', attempts: 1 } as StructuredResult<T>;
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

const input = (llm: LLMProvider) => ({
  title: 'Configurable timeouts',
  body: 'Adds env-driven timeouts.',
  sources: [],
  diff: { files: [], raw: '' } as never,
  llm,
  model: 'deepseek/deepseek-v4-flash',
});

describe('isMostlyLatin', () => {
  it('accepts English (with paths and code) and rejects Chinese or Cyrillic', () => {
    expect(isMostlyLatin('Add server/src/platform/durations.ts (e.g. 45s).')).toBe(true);
    expect(isMostlyLatin('')).toBe(true);
    expect(isMostlyLatin(chinese.summary)).toBe(false);
    expect(isMostlyLatin('Добавить таймауты')).toBe(false);
  });
});

describe('classifyIntent language guard', () => {
  it('asks for English in the system prompt and makes one call when the answer is English', async () => {
    const { llm, calls } = scripted([english]);
    const res = await classifyIntent(input(llm));
    expect(calls).toHaveLength(1);
    expect(calls[0]![0]!.content).toContain('Write every field in English');
    expect(res.intent.summary).toBe(english.summary);
    expect(res.intent.confidence).toBe(0.9);
  });

  it('retries once with an English reminder and sums tokens and cost', async () => {
    const { llm, calls } = scripted([chinese, english]);
    const res = await classifyIntent(input(llm));
    expect(calls).toHaveLength(2);
    expect(calls[1]!.at(-1)!.content).toBe(ENGLISH_RETRY_MESSAGE);
    expect(res.intent.summary).toBe(english.summary);
    expect(res.tokensIn).toBe(20);
    expect(res.tokensOut).toBe(10);
    expect(res.costUsd).toBeCloseTo(0.002);
  });

  it('caps confidence and adds a note when the retry is still not English', async () => {
    const { llm, calls } = scripted([chinese, chinese]);
    const res = await classifyIntent(input(llm));
    expect(calls).toHaveLength(2);
    expect(res.intent.confidence).toBe(NON_ENGLISH_CONFIDENCE_CAP);
    expect(res.intent.missing_context).toContain(NON_ENGLISH_NOTE);
  });
});

describe('intentFailureReason', () => {
  const err = (message: string, status?: number) => Object.assign(new Error(message), status ? { status } : {});
  it('maps HTTP status and well-known phrases to a safe category', async () => {
    const { intentFailureReason } = await import('../src/intent/classify.js');
    expect(intentFailureReason(err('Too Many Requests', 429))).toBe('rate_limited');
    expect(intentFailureReason(err('nope', 401))).toBe('auth');
    expect(intentFailureReason(err('nope', 402))).toBe('credits');
    expect(intentFailureReason(err('No endpoints found for google/x:free', 404))).toBe('model_unavailable');
    expect(intentFailureReason(err('json_schema is not supported', 400))).toBe('structured_output');
    expect(intentFailureReason(err('OpenRouter returned no choices for IntentClassification'))).toBe('structured_output');
    expect(intentFailureReason(err('Request timed out'))).toBe('timeout');
    expect(intentFailureReason(err('boom'))).toBe('unknown');
  });

  it('a failed call returns the reason, never the raw message', async () => {
    const llm = {
      id: 'openrouter',
      async completeStructured() {
        throw Object.assign(new Error('Provider returned error: secret-ish detail'), { status: 400 });
      },
    } as unknown as LLMProvider;
    const res = await classifyIntent(input(llm));
    expect(res.failed).toBe(true);
    expect(res.errorReason).toBe('structured_output');
    expect(JSON.stringify(res)).not.toContain('secret-ish');
  });
});
