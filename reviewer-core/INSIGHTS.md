# reviewer-core — engineering insights

Append-only log of non-obvious findings, written by agents via the
`engineering-insights` skill. Newest entries at the bottom of each section.
Review and prune periodically; stale entries are harmful.

## Non-obvious dependencies

- **2026-11-28** · The review verdict (`verdictFromFindings`) reuses `gateTriggered(findings, 'critical')` from `output/to-review.ts`, so the stored verdict and the GitHub review event share one rule; changing the gate semantics there changes both — evidence: `reviewer-core/src/review/reduce.ts:43`
- **2026-11-29** · The intent classifier outline keeps only `@@ -a,b +c,d @@` (the function-context text after the header is a code line and is dropped) and reads headers from `diff.raw`, because `DiffHunk` has no line text; the scope filter runs between grounding and `scoreFromFindings`/`verdictFromFindings` so score and verdict reflect what the user sees — evidence: `reviewer-core/src/intent/classify.ts:92`, `reviewer-core/src/review/run.ts:223`
- **2026-11-29** · Prompt section metadata lives in `prompt-sections.ts` with its own chars/4 estimate because `classify.ts` (which owns `estimateTokens`) imports `prompt.ts`; importing it back would create a cycle. Previews are produced only for system/skill sources, so PR text, specs and the diff can never leak via `onPrompt` — evidence: `reviewer-core/src/prompt-sections.ts:49`, `reviewer-core/src/prompt.ts:179`
- **2026-12-05** · `specs` is `{path, content}[]` plus `specsOmitted?: string[]`; each doc is its own `wrapUntrusted("project-context:<path>")` block with the instruction line in the block header (not in `INJECTION_GUARD`, which would change every prompt); an empty list must emit nothing so prompts stay byte-identical — evidence: `reviewer-core/src/prompt.ts:103`

## Fixes & gotchas

- **2026-11-28** · `DiffHunk` carries only line numbers, never line text, so a diff slice cannot be rebuilt from `diff.files[].hunks`; `sliceDiff`'s last-resort fallback can only synthesize file headers + `@@` ranges. Always slice from `diff.raw` first — evidence: `server/src/vendor/shared/adapters.ts:182`, `reviewer-core/src/review/reduce.ts:129`

## Measured facts

## Surprises
- **2026-11-29** · deepseek-v4-flash sometimes answers the intent classifier in Chinese (seen on "Re-detect" even with English inputs); `classifyIntent` now asks for English in the system prompt, retries once with an English reminder when under 80% of letters are Latin (`isMostlyLatin`), and otherwise caps confidence at 0.3 with a note — evidence: `reviewer-core/src/intent/classify.ts`, `reviewer-core/test/intent-language.test.ts`
- **2026-11-29** · The same language drift hits review findings (a whole finding in Chinese on the demo PR). The guard now lives in `src/language.ts` (`OUTPUT_LANGUAGE_RULE` appended to every system prompt, `isMostlyLatin`, one retry per chunk with `ENGLISH_RETRY_MESSAGE`, tokens/cost summed); a re-run replaces the bad finding in Smart Diff because only the latest review per agent is shown — evidence: `reviewer-core/src/review/run.ts`, `reviewer-core/test/review-language.test.ts`
