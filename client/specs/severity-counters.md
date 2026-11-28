# Spec: severity counters in a review run (L01 homework)

## Initiation

On the PR page, tab **Agent runs**, findings are grouped by run; to know how many
are critical you scroll and count. Add a row of counters
(`1 CRITICAL · 3 WARNING · 1 SUGGESTION`) above each expanded run's card list;
clicking a level filters that run's list to it, clicking it again clears the
filter. Pure client feature: counts come from the findings `FindingsPanel`
already received from `GET /pulls/:id/reviews` — no new route, table or model call.

### Acceptance criteria

P1
- Expanded run shows counters for the three `Severity` levels in the
  `N CRITICAL · N WARNING · N SUGGESTION` format.
- Each number equals the number of cards of that level in the run's list.
- Clicking a level leaves only that level's findings; clicking it again shows the full list.

P2
- No request and no model run on counter clicks (local state only).
- Combines with **Hide low confidence**: both conditions apply.
- Colors from `SEV` (`@devdigest/ui`); labels in `messages/en/prReview.json`.
- Covered by tests next to `FindingsPanel.test.tsx`; `pnpm test` + `pnpm typecheck` green.

P3
- Active level is filled with its `SEV` color, the other two are dimmed; state
  does not depend on hover; only one active level; second click clears it.
- Levels with zero findings are hidden (design screenshot "General Reviewer"),
  except the active level, which stays visible (shows `0`) so the filter can be cleared.
- Empty result shows the existing `FindingsPanel` empty state.
- After accept/dismiss the reviews query refetches and the counters recount from new props.

## Plan

1. `FindingsPanel/constants.ts` — `SEVERITY_LEVELS` (display order).
2. `FindingsPanel/helpers.ts` — `confidentFindings`, `countBySeverity`;
   `visibleFindings(findings, hideLow, severity)` gets an optional severity filter.
3. New `SeverityCounters` component (pills, `aria-pressed`, `SEV` colors, i18n labels).
4. `FindingsPanel` — `severity` state, counters on the left of the toolbar, toggle stays right.
5. Tests: `helpers.test.ts` + new cases in `FindingsPanel.test.tsx`.

Deliberately left out of the plan: a server-side counts endpoint, a
`findings_by_severity` column, a URL query param for the filter, a shared
filter across all runs, and changes to `ReviewRunAccordion`'s blocker count or
`FindingCard` — none are needed for a per-run client filter.

Decision: counters are counted **after** Hide low confidence, so a number always
equals what clicking it would list.

## Screenshots (mocked API, dark theme)

| | |
|---|---|
| No filter | ![](severity-counters/1-run-no-filter.png) |
| CRITICAL | ![](severity-counters/2-filter-critical.png) |
| WARNING | ![](severity-counters/3-filter-warning.png) |
| WARNING + Hide low confidence | ![](severity-counters/4-warning-plus-hide-low.png) |
| Run without CRITICAL | ![](severity-counters/6-general-no-critical.png) |
