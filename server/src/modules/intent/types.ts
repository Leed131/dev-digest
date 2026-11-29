import type { ReviewIntent, TraceIntent } from '@devdigest/shared';

/** Intent handed to a review run: the prompt block plus its trace entry. */
export interface IntentForReview {
  intent: ReviewIntent;
  trace: TraceIntent;
}
