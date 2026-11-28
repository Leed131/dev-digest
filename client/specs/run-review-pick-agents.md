# Spec: pick agents to run (Run Review menu)

## Initiation

The **Run Review** menu on the PR page could run all enabled agents or one
agent per click. Add a **Pick agents to run** block: a checkbox per agent,
**Select all**, an estimated cost per agent and for the selection, and a
**Run N agents** button that starts only the checked agents.

### Acceptance criteria
- Every agent has a checkbox; toggling keeps the menu open and starts nothing.
- **Select all** checks every agent; clicking it again clears the selection.
- Hint per agent: average `cost_usd` of that agent's past runs on this PR
  (`~$0.0003`), else its model; disabled agents are marked `disabled`.
- **Run N agents** shows the summed estimate; disabled while nothing is checked.
- Running sends one `POST /pulls/:id/review {agentId}` per checked agent, in
  parallel; all resulting run ids go to `onRunsStarted` (live SSE status).
  A failed agent does not hide the others' runs.
- **Run all enabled agents** is unchanged (one `{all:true}` request).

## Plan
1. `@devdigest/ui` `DropdownItemDef`: optional `checked`, `keepOpen`, `heading`, `disabled`
   (additive; existing menus unchanged).
2. `RunReviewDropdown/helpers.ts`: `avgCostByAgent`, `estimateSelectionCost`, `toggleId`.
3. `RunReviewDropdown`: selection state, the new block, parallel run.
4. Labels in `messages/en/prReview.json`; tests.

Left out: a server endpoint for multi-agent runs, duration estimates
(`ReviewRecord` has no duration), a separate multi-agent page.

## Screenshots (mocked API, dark theme)

| Menu | Two agents selected |
|---|---|
| ![](run-review-pick-agents/1-menu.png) | ![](run-review-pick-agents/2-two-selected.png) |
