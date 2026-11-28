/** Rough token estimate for UI hints (~4 characters per token). The server
    counts real tokens (tiktoken) for the run trace. */
export function approxTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
