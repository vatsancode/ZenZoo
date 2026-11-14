/** The lowest trigram similarity (0 to 1) at which a typed word still counts as a typo of a name. */
export const FUZZY_CUTOFF = 0.3;

/** The 3-letter chunks of a word, padded the way Postgres pg_trgm does ("cat" -> "  c", " ca", "cat", "at "). */
function trigrams(word: string): Set<string> {
  const padded = `  ${word} `;
  const chunks = new Set<string>();
  for (let i = 0; i <= padded.length - 3; i += 1) chunks.add(padded.slice(i, i + 3));
  return chunks;
}

/** How alike two words are, 0 (nothing shared) to 1 (same): shared chunks over all chunks. */
export function similarity(a: string, b: string): number {
  if (a === "" || b === "") return 0;
  const left = trigrams(a);
  const right = trigrams(b);
  let shared = 0;
  for (const chunk of left) if (right.has(chunk)) shared += 1;
  return shared / (left.size + right.size - shared);
}

/** Splits text into lowercase words, dropping punctuation. */
export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * How well one typed word matches some text, 0 for no match. Spelling counts: a word that
 * starts a name word scores highest, one inside the text next, and a typo of a name word
 * (similarity at or above the cutoff) scores its similarity.
 */
export function wordScore(typed: string, text: string): number {
  const lower = text.toLowerCase();
  const tokens = wordsOf(lower);
  if (tokens.some((token) => token.startsWith(typed))) return 0.95;
  if (lower.includes(typed)) return 0.85;
  let best = 0;
  for (const token of tokens) best = Math.max(best, similarity(typed, token));
  return best >= FUZZY_CUTOFF ? best : 0;
}
