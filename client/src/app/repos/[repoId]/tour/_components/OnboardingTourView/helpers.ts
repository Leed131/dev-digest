/* Pure helpers for OnboardingTourView (no React). */
import { ApiError } from "@/lib/api";

/** "owner/repo" → "repo" (the design shows the short name in the title). */
export function repoShortName(fullName: string): string {
  const i = fullName.lastIndexOf("/");
  return i >= 0 ? fullName.slice(i + 1) : fullName;
}

/** True when the API answered 404 (unknown repo or another workspace's repo). */
export function isNotFoundError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
}
