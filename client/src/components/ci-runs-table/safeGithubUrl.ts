/** Only absolute https://github.com/ URLs are rendered as links (AC-48). */
export function safeGithubUrl(url: string | null | undefined): string | null {
  return typeof url === "string" && url.startsWith("https://github.com/") ? url : null;
}
