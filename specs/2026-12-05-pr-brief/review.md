# Review report — 2026-12-05-pr-brief

## 1. Cross-model plan review (before code)

- **Plan author:** implementation-planner on Claude Opus 5.5.
- **Reviewer:** Claude Sonnet 5.5 (a different model; same vendor family — no non-Anthropic API key is available in the cloud session, see note).
- **Verdict:** APPROVE WITH CHANGES — 0 BLOCKER, 3 MAJOR, 8 MINOR. All applied in `plan.md` → "Cross-model review changes".
- **What it found:**
  - `attempts` from `completeStructured` does not count transport retries (`withRetry`, 3 retries on 429/5xx), so `llm_calls=1` could be false → new `transportRetries` option, brief passes 0.
  - Diff focus would be lost on the flat → Smart Diff remount in `DiffTab`, and could not reach files inside collapsed role groups (Boilerplate) or collapsed files.
  - Token budget must count the system prompt and fences, not only the user message; grounding must use the full blast set and rewrite to canonical paths; skill-doc lookup must not copy the executor's private method; extra tests (previous brief survives a failed regenerate, head SHA read at start is stored, 0 LLM calls on GET).
- **Verified true by the reviewer:** Smart Diff, Blast and Intent `get` make no LLM call; `pr_brief` exists; onboarding precedent for coalescing/deadline/`maxRetries: 0`.
- **Note:** a true other-vendor review (e.g. GPT or DeepSeek through OpenRouter) can be run locally with the user's key; the prompt is the one above (spec + plan + "verify claims against the code, return BLOCKER/MAJOR/MINOR with path:line").
