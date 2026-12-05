import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import type OpenAI from 'openai';
import type Anthropic from '@anthropic-ai/sdk';
import { OpenAIProvider } from '../src/adapters/llm/openai.js';
import { AnthropicProvider } from '../src/adapters/llm/anthropic.js';

const Out = z.object({ ok: z.boolean() });
const err429 = Object.assign(new Error('rate limited'), { status: 429 });

const base = {
  model: 'gpt-4o',
  schema: Out,
  schemaName: 'Out',
  messages: [{ role: 'user' as const, content: 'hi' }],
  maxRetries: 0,
};

describe('single-call guarantee (transportRetries: 0)', () => {
  it('openai: one create call, SDK maxRetries 0 and an abort signal', async () => {
    const create = vi.fn().mockRejectedValue(err429);
    const p = new OpenAIProvider('k', { chat: { completions: { create } } } as unknown as OpenAI);
    await expect(p.completeStructured({ ...base, transportRetries: 0, timeoutMs: 5000 })).rejects.toThrow();
    expect(create).toHaveBeenCalledTimes(1);
    const opts = create.mock.calls[0]![1];
    expect(opts.maxRetries).toBe(0);
    expect(opts.signal).toBeInstanceOf(AbortSignal);
  });

  it('openai: default path leaves SDK maxRetries unset', async () => {
    const create = vi.fn().mockResolvedValue({
      choices: [{ message: { content: '{"ok":true}' } }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    });
    const p = new OpenAIProvider('k', { chat: { completions: { create } } } as unknown as OpenAI);
    const res = await p.completeStructured(base);
    expect(res.data).toEqual({ ok: true });
    expect('maxRetries' in create.mock.calls[0]![1]).toBe(false);
  });

  it('anthropic: one create call, SDK maxRetries 0 and an abort signal', async () => {
    const create = vi.fn().mockRejectedValue(err429);
    const p = new AnthropicProvider('k', { messages: { create } } as unknown as Anthropic);
    await expect(
      p.completeStructured({ ...base, model: 'claude-x', transportRetries: 0, timeoutMs: 5000 }),
    ).rejects.toThrow();
    expect(create).toHaveBeenCalledTimes(1);
    const opts = create.mock.calls[0]![1];
    expect(opts.maxRetries).toBe(0);
    expect(opts.signal).toBeInstanceOf(AbortSignal);
  });

  it('anthropic: default path leaves SDK maxRetries unset', async () => {
    const create = vi.fn().mockResolvedValue({
      content: [{ type: 'tool_use', input: { ok: true } }],
      usage: { input_tokens: 1, output_tokens: 1 },
    });
    const p = new AnthropicProvider('k', { messages: { create } } as unknown as Anthropic);
    const res = await p.completeStructured({ ...base, model: 'claude-x' });
    expect(res.data).toEqual({ ok: true });
    expect('maxRetries' in create.mock.calls[0]![1]).toBe(false);
  });
});
