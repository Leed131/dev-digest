/** Read-only preview of the attached set: a heading plus one path per line. */
export const serializePaths = (heading: string, paths: string[]): string =>
  [`## ${heading}`, ...paths.map((p) => `- ${p}`)].join("\n");
