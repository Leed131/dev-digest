# Plan — Conventions extractor

1. **Contracts** (both vendored copies): `ConventionStatus`; extend
   `ConventionCandidate` (`category`, `status`, `evidence_line`,
   `created_at`); `ConventionsState { conventions, last_scan_at }`.
2. **Schema + migration**: new columns on `conventions` → `pnpm db:generate`.
3. **Server module `src/modules/conventions/`**
   - `constants.ts` — config files, sample size, limits, prompt.
   - `helpers.ts` — pure: build the user prompt, find a snippet in a file,
     ground candidates, normalise a rule for dedupe, row → DTO.
   - `repository.ts` — workspace-scoped list, replace candidates (tx),
     update, first enabled agent's model.
   - `service.ts` — `getState`, `extract`, `update`.
   - `routes.ts` — GET/POST under `/repos/:id/conventions`, `PATCH /conventions/:id`.
4. **Skills**: `POST /skills` accepts `source: "extracted"` + `evidence_files`;
   only imported sources are forced disabled.
5. **Client**: nav item, route page, hooks, `ConventionsView`,
   `ConventionCard`, `CreateSkillFromConventionsModal`, `SkillForm` hoisted to
   `src/components/skill-form`, `buildConventionsSkill` helper, texts in
   `conventions.json`.
6. **API Contract Reviewer**: good/bad examples in the seed skills,
   `deprecation-policy` as an import example.
7. **Tests**: helpers unit tests; `conventions.it.test.ts` with
   `structuredBySchema.ConventionExtraction`; client tests for the card, the
   merge helper and the modal. Typecheck + unit tests; browser smoke run.
