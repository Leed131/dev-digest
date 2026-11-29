import type { IntentSourceInput } from '@devdigest/reviewer-core';
import type { RepoRef } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { MAX_FETCH_BYTES, MAX_SOURCE_CHARS } from './constants.js';
import { capText, type Link } from './helpers.js';

/**
 * Read the links found in a PR body. Best-effort per link: a failure becomes
 * `unavailable` (never an exception, never invented text), and error messages
 * are dropped so neither URLs nor content reach logs.
 */
export async function readSources(
  container: Container,
  repo: RepoRef,
  headSha: string,
  links: Link[],
): Promise<IntentSourceInput[]> {
  return Promise.all(links.map((link) => readOne(container, repo, headSha, link)));
}

function fromText(link: Link, raw: string): IntentSourceInput {
  const clean = raw.replace(/\r\n/g, '\n').trim();
  if (!clean || clean.includes('\0')) return { kind: link.kind, ref: link.ref, status: 'unavailable' };
  const { text, truncated } = capText(clean, MAX_SOURCE_CHARS);
  return { kind: link.kind, ref: link.ref, status: truncated ? 'truncated' : 'ok', text };
}

async function readOne(
  container: Container,
  repo: RepoRef,
  headSha: string,
  link: Link,
): Promise<IntentSourceInput> {
  const unavailable: IntentSourceInput = { kind: link.kind, ref: link.ref, status: 'unavailable' };
  try {
    if (link.kind === 'issue') {
      const gh = await container.github();
      const issue = await gh.getIssue(repo, link.number);
      return fromText(link, `Issue ${link.ref} (${issue.state}): ${issue.title}\n\n${issue.body ?? ''}`);
    }
    if (link.kind === 'spec') {
      // `git show <sha>:<path>`; an absent commit or file rejects, and the mock
      // client answers '' — both end up as `unavailable`.
      return fromText(link, await container.git.readFileAt(repo, headSha, link.path));
    }
    if (!link.allowed) return { kind: link.kind, ref: link.ref, status: 'not_allowed' };
    const res = await container.urlFetcher.fetch(link.url, {
      maxBytes: MAX_FETCH_BYTES,
      maxRedirects: 0,
    });
    return fromText(link, res.bytes.toString('utf8'));
  } catch {
    return unavailable;
  }
}
