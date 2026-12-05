#!/usr/bin/env node
/**
 * workflow-retro — collect per-agent cost metrics of one Claude Code session.
 *
 *   node retro.mjs [--session <id|path.jsonl>] [--project <dir>] [--deep] [--json]
 *
 * Quick mode reads only the parent transcript: parent usage plus what each
 * Task/Agent tool result reports for its subagent (totalTokens, totalDurationMs,
 * totalToolUseCount). Deep mode also reads every subagent transcript from disk
 * (`<session>/subagents/*.jsonl`, and `isSidechain` entries inside the parent
 * file for older versions), because the parent's usage does not include its
 * children, and children can spawn their own children.
 *
 * Read-only. Plain Node, no dependencies (runs on Windows and macOS).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

/** Claude Code stores transcripts in ~/.claude/projects/<cwd with / \ : . replaced by ->/ */
function projectDir() {
  const explicit = opt('--project');
  if (explicit) return resolve(explicit);
  const base = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects');
  const slug = resolve(process.cwd()).replace(/[\\/:._]/g, '-');
  const exact = join(base, slug);
  if (existsSync(exact)) return exact;
  // Fallback: case-insensitive match (Windows drive letters).
  if (existsSync(base)) {
    const hit = readdirSync(base).find((d) => d.toLowerCase() === slug.toLowerCase());
    if (hit) return join(base, hit);
  }
  fail(`no transcript folder for this project (looked for ${exact}); pass --project <dir>`);
}

function fail(msg) {
  console.error(`workflow-retro: ${msg}`);
  process.exit(1);
}

function sessionFile(dir) {
  const s = opt('--session');
  if (s && s.endsWith('.jsonl')) return resolve(s);
  if (s) return join(dir, `${s}.jsonl`);
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.jsonl'))
    .map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  if (!files.length) fail(`no *.jsonl transcripts in ${dir}`);
  return join(dir, files[0].f);
}

function readLines(file) {
  const out = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* a torn last line while the session is still writing — skip */
    }
  }
  return out;
}

const empty = () => ({
  input: 0, output: 0, cacheRead: 0, cacheWrite: 0, toolCalls: 0, turns: 0,
  tools: {}, models: new Set(), start: Infinity, end: -Infinity,
});

/** Sum usage of assistant messages; streamed chunks share message.id → keep the last one. */
function summarize(entries) {
  const s = empty();
  const byMsg = new Map();
  for (const e of entries) {
    const ts = Date.parse(e.timestamp ?? '');
    if (Number.isFinite(ts)) {
      s.start = Math.min(s.start, ts);
      s.end = Math.max(s.end, ts);
    }
    if (e.type !== 'assistant' || !e.message) continue;
    byMsg.set(e.message.id ?? e.uuid, e.message);
  }
  for (const m of byMsg.values()) {
    const u = m.usage ?? {};
    s.input += u.input_tokens ?? 0;
    s.output += u.output_tokens ?? 0;
    s.cacheRead += u.cache_read_input_tokens ?? 0;
    s.cacheWrite += u.cache_creation_input_tokens ?? 0;
    s.turns += 1;
    if (m.model) s.models.add(m.model);
    for (const c of Array.isArray(m.content) ? m.content : []) {
      if (c.type !== 'tool_use') continue;
      s.toolCalls += 1;
      s.tools[c.name] = (s.tools[c.name] ?? 0) + 1;
    }
  }
  return s;
}

/** Task/Agent tool calls of the parent: subagent type, description, reported totals. */
function spawns(entries) {
  const calls = new Map();
  for (const e of entries) {
    if (e.type !== 'assistant' || e.isSidechain) continue;
    for (const c of e.message?.content ?? []) {
      if (c.type === 'tool_use' && (c.name === 'Task' || c.name === 'Agent')) {
        calls.set(c.id, {
          id: c.id,
          agent: c.input?.subagent_type ?? 'general-purpose',
          description: c.input?.description ?? '',
          startedAt: Date.parse(e.timestamp ?? ''),
        });
      }
    }
  }
  for (const e of entries) {
    if (e.type !== 'user') continue;
    for (const c of Array.isArray(e.message?.content) ? e.message.content : []) {
      const call = c.type === 'tool_result' ? calls.get(c.tool_use_id) : undefined;
      if (!call) continue;
      const r = e.toolUseResult ?? {};
      call.endedAt = Date.parse(e.timestamp ?? '');
      call.reportedTokens = r.totalTokens;
      call.reportedDurationMs = r.totalDurationMs;
      call.reportedToolUses = r.totalToolUseCount;
    }
  }
  return [...calls.values()];
}

/** Max number of overlapping [start,end] intervals. */
function peakConcurrency(intervals) {
  const ev = [];
  for (const { start, end } of intervals) {
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    ev.push([start, 1], [end, -1]);
  }
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0;
  let peak = 0;
  for (const [, d] of ev) peak = Math.max(peak, (cur += d));
  return peak;
}

function subagentTranscripts(file, parentEntries) {
  const out = [];
  const dir = join(dirname(file), basename(file, '.jsonl'), 'subagents');
  if (existsSync(dir)) {
    // recursive: nested subagents (a subagent that spawned its own) may sit in subfolders
    for (const f of readdirSync(dir, { recursive: true }).map(String).filter((x) => x.endsWith('.jsonl'))) {
      const entries = readLines(join(dir, f));
      out.push({ id: basename(f, '.jsonl'), entries });
    }
  }
  // Older layout: subagent turns live in the parent file with isSidechain=true.
  const side = parentEntries.filter((e) => e.isSidechain);
  if (side.length && !out.length) {
    const byAgent = new Map();
    for (const e of side) {
      const k = e.agentId ?? 'sidechain';
      if (!byAgent.has(k)) byAgent.set(k, []);
      byAgent.get(k).push(e);
    }
    for (const [id, entries] of byAgent) out.push({ id, entries });
  }
  return out;
}

/** Guess the agent name of a subagent transcript from its first user prompt. */
function labelFor(sub, calls) {
  const first = sub.entries.find((e) => e.type === 'user');
  const text = JSON.stringify(first?.message?.content ?? '').slice(0, 4000);
  const hit = calls.find((c) => c.description && text.includes(c.description.slice(0, 40)));
  return hit ? hit.agent : (sub.entries.find((e) => e.agentType)?.agentType ?? sub.id);
}

const total = (s) => s.input + s.output + s.cacheRead + s.cacheWrite;
const fmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));
const secs = (ms) => (Number.isFinite(ms) ? `${Math.round(ms / 1000)}s` : '?');

function main() {
  const dir = projectDir();
  const file = sessionFile(dir);
  const entries = readLines(file);
  const parent = summarize(entries.filter((e) => !e.isSidechain));
  const calls = spawns(entries);
  const deep = flag('--deep');

  const rows = [{ agent: 'main (parent)', ...parent }];
  let concurrency = peakConcurrency(calls.map((c) => ({ start: c.startedAt, end: c.endedAt })));
  if (deep) {
    const subs = subagentTranscripts(file, entries).map((sub) => ({ agent: labelFor(sub, calls), id: sub.id, ...summarize(sub.entries) }));
    rows.push(...subs);
    concurrency = Math.max(concurrency, peakConcurrency(subs.map((s) => ({ start: s.start, end: s.end }))));
  } else {
    for (const c of calls) {
      rows.push({
        agent: c.agent, ...empty(), reported: c.reportedTokens ?? 0,
        toolCalls: c.reportedToolUses ?? 0, start: c.startedAt,
        end: Number.isFinite(c.endedAt) ? c.endedAt : c.startedAt + (c.reportedDurationMs ?? 0),
      });
    }
  }

  const sum = rows.reduce((a, r) => ({
    tokens: a.tokens + (r.reported ?? total(r)),
    cacheRead: a.cacheRead + r.cacheRead,
    toolCalls: a.toolCalls + r.toolCalls,
  }), { tokens: 0, cacheRead: 0, toolCalls: 0 });

  const result = {
    session: basename(file, '.jsonl'),
    mode: deep ? 'deep' : 'quick',
    wall_clock_s: Math.round((parent.end - parent.start) / 1000),
    subagent_calls: calls.length,
    peak_concurrency: concurrency,
    totals: { tokens: sum.tokens, cache_read: sum.cacheRead, tool_calls: sum.toolCalls,
      cache_read_share: sum.tokens ? +(sum.cacheRead / sum.tokens).toFixed(3) : 0 },
    agents: rows.map((r) => ({
      agent: r.agent, id: r.id, models: [...(r.models ?? [])],
      tokens: r.reported ?? total(r), input: r.input, output: r.output,
      cache_read: r.cacheRead, cache_write: r.cacheWrite, turns: r.turns,
      tool_calls: r.toolCalls, top_tools: Object.entries(r.tools ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5),
      duration_s: Math.round(((r.end ?? 0) - (r.start ?? 0)) / 1000),
    })),
  };

  if (flag('--json')) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  console.log(`Session ${result.session} · mode ${result.mode} · wall ${result.wall_clock_s}s · ` +
    `${result.subagent_calls} subagent calls · peak concurrency ${result.peak_concurrency}`);
  console.log(`Total ${fmt(sum.tokens)} tokens · cache read ${fmt(sum.cacheRead)} ` +
    `(${Math.round(result.totals.cache_read_share * 100)}%) · ${sum.toolCalls} tool calls\n`);
  console.log('| Agent | Model | Tokens | Cache read | Output | Turns | Tool calls | Duration | Top tools |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  for (const a of result.agents) {
    console.log(`| ${a.agent} | ${a.models.join(', ') || '-'} | ${fmt(a.tokens)} | ${fmt(a.cache_read)} | ${fmt(a.output)} | ` +
      `${a.turns || '-'} | ${a.tool_calls} | ${secs(a.duration_s * 1000)} | ${a.top_tools.map(([n, c]) => `${n}×${c}`).join(' ') || '-'} |`);
  }
  if (!deep) console.log('\nQuick mode: subagent rows show what the parent was told. Run with --deep for real per-agent usage, cache and nested agents.');
}

main();
