/** Below this trigram similarity two words are taken for different ones. */
export const MATCH = 0.6;

export interface TextCandidate {
  id: string;
  /** Similarity (0–1) of every search term with the best matching part of the chunk. */
  similarities: readonly number[];
}

/**
 * Share of the question (0–1) that a chunk covers. Rare words weigh more: in "who is the director of the academy" a
 * chunk that only contains "academy" stays far below one half.
 */
export function rankByText(candidates: readonly TextCandidate[], total: number): Map<string, number> {
  const terms = candidates[0]?.similarities.length ?? 0;
  const weights = Array.from({ length: terms }, (_, t) => {
    const found = candidates.filter((c) => c.similarities[t]! >= MATCH).length;
    return Math.log(1 + total / Math.max(found, 0.5));
  });
  const sum = weights.reduce((a, b) => a + b, 0);
  return new Map(
    candidates.map((c) => [
      c.id,
      sum === 0
        ? 0
        : weights.reduce((s, w, t) => s + (c.similarities[t]! >= MATCH ? w * c.similarities[t]! : 0), 0) /
          sum,
    ]),
  );
}

/** Reciprocal rank fusion: combines orders whose scores cannot be compared (text and vector search). */
export function fuse(orders: readonly (readonly string[])[]): string[] {
  const scores = new Map<string, number>();
  for (const order of orders) {
    order.forEach((id, rank) => scores.set(id, (scores.get(id) ?? 0) + 1 / (60 + rank)));
  }
  return [...scores].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
