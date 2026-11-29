# Spec — Intent layer

Status: implemented (code); tests come in a later iteration. Plan:
`06-plan-intent-layer.md` (Development Plan, approved with the default answers Q1–Q5).

## Problem

A reviewer that only sees the diff flags unrelated or pre-existing code and has
no idea what the PR is for. Before a review runs, a separate cheap model call
works out the PR's intent so the review can be focused and the user can see
what the tool assumed.

## Behaviour

- **Classifier call** (`reviewer-core/src/intent/classify.ts`, one
  `completeStructured`, temperature 0). Output: `summary`, `in_scope[]`,
  `out_of_scope[]`, `confidence 0..1`, `missing_context[]`; `sources` are set by
  code, not by the model.
- **Inputs:** PR title and body, linked sources, and a file outline (path, ± counts,
  `@@ -a,b +c,d @@` hunk ranges from `diff.raw`, ≤ 20 per file, ≤ 300 total).
  Diff body lines and the function-context text after a hunk header are never sent.
  Every author- or repo-derived part is wrapped with `wrapUntrusted`.
- **Sources** (≤ 5 links, ≤ 4,000 chars each; status `ok | unavailable | not_allowed | truncated`):
  `#N` / `closes|fixes|resolves #N` / same-repo issue URLs → `GitHubClient.getIssue`;
  repo paths `*.md|*.mdx|*.txt` (no `..`) and same-repo `blob/<ref>/<path>` links →
  `GitClient.readFileAt(headSha, path)` (`git show <sha>:<path>`, 256 KB cap);
  other `https` URLs → `container.urlFetcher` with `maxRedirects: 0` and the host
  allowlist `github.com`, `raw.githubusercontent.com`, `gist.githubusercontent.com`
  (anything else is `not_allowed`). URL query strings and fragments are stripped
  before fetching, storing or logging.
- **Failed links** become `missing_context` entries; their content is never invented.
- **Confidence:** capped at 0.4 in code when the body is empty and no source was read;
  a failed classifier call is NOT stored (the review runs without intent, the route
  answers 502).
- **Storage:** one `pr_intent` row per PR (latest head): `head_sha`, `confidence`,
  `sources`, `missing_context`, `provider`, `model`, tokens, `cost_usd`, timestamps.
  The API reports `is_stale` when the PR head moved since the row was derived.
- **Review:** `ReviewRunExecutor` calls `container.intent.ensureForReview` once per
  batch: reuse when `head_sha` matches, otherwise re-detect automatically. Failure
  is logged and the review proceeds without intent. The intent cost is not added to
  the run or PR cost totals; it is shown on the card and in the trace.
- **Scope filter:** see `docs/agent-prompts/README.md` (`applyIntentScope`).
- **Model:** registry key `review_intent`, default `openrouter` /
  `deepseek/deepseek-v4-flash`, changeable in Settings → Models.

## API

- `GET  /pulls/:id/intent` → `PrIntentRecord | null` (workspace-scoped via the PR).
- `POST /pulls/:id/intent` → re-detect for the current head; 10 requests / minute.

## Observability

Run log lines (also in the trace): `Intent classifier: <provider>/<model>, ~N tokens
(title, body, sources, files)`, `Intent sources: <kind> <ref> <status>, …`,
`Intent done: X in scope / Y out of scope, cost $…, confidence 0.62`, or
`Intent: reused (head abc1234)`. Logs carry only section names, lengths, token
estimates, model, source refs/statuses and the run id — never PR text, source text,
diff, URL queries or keys. `trace.tool_calls` lists `intent_classifier` before the
`review_file` calls; `trace.intent` holds model, sources, confidence, tokens, cost,
duration and prompt tokens per section; `prompt_assembly.intent` the injected block.

## Schema

Migration `0013`: add-only columns on `pr_intent` and `findings.scope`.

## Decisions / research notes

- `OpenRouterProvider` sends `response_format: json_schema` with `strict: true` and
  no `provider.require_parameters`; the classifier schema uses only required fields
  and `Finding.scope` is `nullish` like the existing `kind`, which the OpenAI Zod
  helper already turns into a required nullable enum.
- Nothing in the server calls `GitClient.fetchPullHead`, so the PR head commit is
  usually NOT in the clone (shallow, default branch + resyncs). `readFileAt` then
  fails (`git cat-file` on a missing object) and the spec source is `unavailable`
  and listed in `missing_context`. Specs that exist on the fetched default branch
  at the same sha are still readable. Fetching the PR head before intent detection
  is a possible follow-up.

## Deviations

- **Intent card placement:** the card is rendered from `PrDetailView` above `FindingsTab`, not inside it (the `FindingsTab` test has no QueryClient).
- **Intent repository lookups:** `intent/repository.ts` keeps its own workspace-scoped pull/repo lookups to avoid another cross-module dependency.
- **Failed classification is not persisted:** `POST` returns 502 and no row is stored.
- **Hunk headers:** the file outline trims hunk headers to line ranges only.
