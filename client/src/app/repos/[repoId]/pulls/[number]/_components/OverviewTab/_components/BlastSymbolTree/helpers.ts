/** "rateLimit()" for function-like symbols, the bare name otherwise. */
export function symbolLabel(name: string, kind?: string): string {
  return kind === "function" || kind === "method" ? `${name}()` : name;
}
