/**
 * Output-language guard. Cheap flash models (seen: deepseek-v4-flash) sometimes
 * answer in another language, e.g. Chinese, even with English inputs. Every
 * system prompt asks for English; callers check the answer with
 * `isMostlyLatin` and retry once with `ENGLISH_RETRY_MESSAGE`.
 */

/** Appended to every system prompt (review and intent). */
export const OUTPUT_LANGUAGE_RULE =
  'LANGUAGE — write every human-readable field of your answer (summary, titles, rationale, suggestions, lists) in English, whatever the language of the inputs. Code identifiers, file paths and quoted code stay as they are.';

/** Extra user turn sent once when an answer was not in English. */
export const ENGLISH_RETRY_MESSAGE =
  'Your previous answer was not in English. Return the same JSON again, with every human-readable field written in English.';

/**
 * True when most letters in the text are Latin (ASCII or Latin-1/Extended).
 * Digits, punctuation and spaces do not count; empty text counts as Latin.
 */
export function isMostlyLatin(text: string, minShare = 0.8): boolean {
  let letters = 0;
  let latin = 0;
  for (const ch of text) {
    if (!/\p{L}/u.test(ch)) continue;
    letters++;
    if (/\p{Script=Latin}/u.test(ch)) latin++;
  }
  return letters === 0 || latin / letters >= minShare;
}
