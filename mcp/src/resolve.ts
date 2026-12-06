import { ApiError, type ApiAgent, type ApiPull, type ApiRepo, type DevDigestApi } from './api-client.js';

/**
 * A failure the model can act on: `message` says what went wrong, `hint` names
 * the next step (another tool, a CLI command, or a UI action). Tools turn it
 * into an `isError` result instead of a bare "404".
 */
export class ToolFailure extends Error {
  constructor(
    message: string,
    public readonly hint: string,
  ) {
    super(message);
    this.name = 'ToolFailure';
  }
}

const MAX_LISTED = 10;

function listSome(items: string[]): string {
  if (items.length === 0) return 'none';
  const head = items.slice(0, MAX_LISTED).join(', ');
  return items.length > MAX_LISTED ? `${head}, … (+${items.length - MAX_LISTED} more)` : head;
}

/** Lower-case and collapse separators: "Security Reviewer" ≈ "security-reviewer". */
export function slug(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Map an API error to a ToolFailure with a next step. */
export function fromApiError(err: unknown, apiBase: string): ToolFailure | undefined {
  if (!(err instanceof ApiError)) return undefined;
  if (err.status === 0) {
    return new ToolFailure(
      `DevDigest API is not reachable at ${apiBase}.`,
      'Start DevDigest (`./scripts/dev.sh`, or `cd server && pnpm dev`) and retry. ' +
        'If the API runs on another port, set DEVDIGEST_API_URL for devdigest-mcp.',
    );
  }
  if (err.status === 404) {
    return new ToolFailure(
      `DevDigest could not find it: ${err.message}`,
      'Re-check repo/pr; the PR must be listed by `gh pr list`.',
    );
  }
  if (err.status === 429) {
    return new ToolFailure(
      `DevDigest rate-limited the request: ${err.message}`,
      'Wait a minute before starting another review.',
    );
  }
  return new ToolFailure(
    `DevDigest API error ${err.status}${err.code ? ` (${err.code})` : ''}: ${err.message}`,
    'Check the DevDigest API log; if a key or model is missing, fix it in DevDigest → Settings.',
  );
}

/** Find an imported repo by "owner/name" (or a bare name when it is unambiguous). */
export async function resolveRepo(api: DevDigestApi, repo: string): Promise<ApiRepo> {
  const repos = await api.listRepos();
  const wanted = repo.trim().toLowerCase().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
  const exact = repos.find((r) => r.full_name.toLowerCase() === wanted);
  if (exact) return exact;
  const byName = repos.filter((r) => r.name.toLowerCase() === wanted);
  if (byName.length === 1) return byName[0]!;
  const names = repos.map((r) => r.full_name);
  if (byName.length > 1) {
    throw new ToolFailure(
      `Repo name "${repo}" is ambiguous: ${listSome(byName.map((r) => r.full_name))}.`,
      'Pass the full "owner/name".',
    );
  }
  throw new ToolFailure(
    `Repo "${repo}" is not imported in DevDigest. Imported repos: ${listSome(names)}.`,
    'Use one of the imported "owner/name" values, or import the repo in the DevDigest UI (Add repository) first.',
  );
}

/** Find a PR of the repo by its GitHub number; returns the DevDigest PR id too. */
export async function resolvePull(
  api: DevDigestApi,
  repo: ApiRepo,
  number: number,
): Promise<ApiPull & { id: string }> {
  const pulls = await api.listPulls(repo.id);
  const pr = pulls.find((p) => p.number === number);
  if (pr?.id) return pr as ApiPull & { id: string };
  const known = pulls
    .map((p) => p.number)
    .sort((a, b) => b - a)
    .map((n) => `#${n}`);
  throw new ToolFailure(
    `PR #${number} is not known to DevDigest for ${repo.full_name}. Known PRs: ${listSome(known)}.`,
    `Check the number with \`gh pr list -R ${repo.full_name} --state all\`. DevDigest syncs open PRs from GitHub; a closed PR must have been imported earlier.`,
  );
}

/** Find an agent by id, exact name, or slug ("security-reviewer" ≈ "Security Reviewer"). */
export async function resolveAgent(api: DevDigestApi, agent: string): Promise<ApiAgent> {
  const agents = await api.listAgents();
  const wanted = agent.trim();
  const found =
    agents.find((a) => a.id === wanted) ??
    agents.find((a) => a.name.toLowerCase() === wanted.toLowerCase()) ??
    agents.find((a) => slug(a.name) === slug(wanted));
  if (found) return found;
  throw new ToolFailure(
    `Agent "${agent}" not found. Available agents: ${listSome(agents.map((a) => a.name))}.`,
    'Call list_agents and pass one of the returned names or ids.',
  );
}
