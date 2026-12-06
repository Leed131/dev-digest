/* Test fixtures for the onboarding tour components. */
import type { OnboardingTour } from "@devdigest/shared";

export function makeTour(over: Partial<OnboardingTour> = {}): OnboardingTour {
  return {
    version: 1,
    status: "ready",
    reason: null,
    head_sha: "abc123",
    files_considered: 50,
    files_total: 12450,
    files_indexed: 12450,
    hotness_available: true,
    sections: {
      architecture: {
        prose: "payments-api enters through `src/server.ts` and routes to `src/api/*`.",
        diagram: {
          nodes: [
            { id: "client", label: "client" },
            { id: "server", label: "server.ts" },
            { id: "db", label: "postgres" },
          ],
          edges: [
            { from: "client", to: "server", weight: 3 },
            { from: "server", to: "db", weight: 2 },
          ],
        },
        grounded_count: 2,
      },
      critical_paths: {
        items: [
          { path: "src/server.ts", reason: "App bootstrap" },
          { path: "src/lib/redis.ts", reason: "Shared Redis singleton" },
        ],
        grounded_count: 2,
      },
      run_locally: {
        items: [
          { command: "pnpm install", note: "" },
          { command: "pnpm dev", note: "http://localhost:3000" },
        ],
        grounded_count: 1,
      },
      reading_path: {
        items: [
          { path: "src/server.ts", score: 0.5, why: "Whole request lifecycle" },
          { path: "src/api/index.ts", score: 0.4, why: "Public contract" },
        ],
        grounded_count: 2,
      },
      first_tasks: {
        items: [{ title: "Add a health check", detail: "Expose /healthz", paths: ["src/server.ts"] }],
        grounded_count: 1,
      },
    },
    model: "gpt-test",
    provider: "openai",
    tokens_in: 1000,
    tokens_out: 500,
    cost_usd: 0.0123,
    generated_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
    is_stale: false,
    repo_full_name: "acme/payments-api",
    ...over,
  };
}

export function makeSkeleton(over: Partial<OnboardingTour> = {}): OnboardingTour {
  const base = makeTour();
  return makeTour({
    status: "skeleton_index_degraded",
    reason: "index_degraded",
    model: null,
    provider: null,
    tokens_in: 0,
    tokens_out: 0,
    cost_usd: null,
    sections: { ...base.sections, first_tasks: { items: null, grounded_count: 0 } },
    ...over,
  });
}
