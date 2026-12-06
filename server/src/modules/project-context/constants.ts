/** Max documents attached to one agent or skill. */
export const MAX_ATTACHED_DOCS = 50;
/** Max documents returned by the listing route. */
export const MAX_LISTED_DOCS = 500;

/** Token cap per document and for all documents of one run. */
export const MAX_DOC_TOKENS = 4000;
export const MAX_TOTAL_TOKENS = 12000;
/** A crossing document is truncated only when at least this many tokens remain. */
export const MIN_TRUNCATED_TOKENS = 50;

export const TRUNCATION_MARKER = '\n[... document truncated: token cap reached ...]';

export const DOC_TYPES = ['specs', 'docs', 'insights'] as const;
