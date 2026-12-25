import { describe, expect, it } from 'vitest';
import { chunkText } from './chunk';
import { findGaps } from './readiness';
import { fuse, rankByText } from './ranking';

describe('chunks', () => {
  it('starts a new chunk at every heading and keeps the heading', () => {
    expect(chunkText('Kirish.\n\n# Manzil\nKo‘cha.\n\n## Vaqt\nHar kuni.')).toEqual([
      { heading: null, content: 'Kirish.' },
      { heading: 'Manzil', content: 'Ko‘cha.' },
      { heading: 'Vaqt', content: 'Har kuni.' },
    ]);
  });

  it('cuts long texts without losing anything', () => {
    const sentence = 'Bu gap taxminan ellik belgidan iborat bo‘lgan gapdir. ';
    const text = sentence.repeat(100).trim();
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every((c) => c.content.length <= 1100)).toBe(true);
    expect(chunks.map((c) => c.content).join(' ')).toBe(text);
    expect(
      chunkText('x'.repeat(3000))
        .map((c) => c.content)
        .join(''),
    ).toHaveLength(3000);
  });
});

describe('missing information', () => {
  const document = (status: 'DRAFT' | 'APPROVED' | 'RETIRED', validUntil: string | null = null) => ({
    topic: 'academy.about',
    locale: 'uz' as const,
    status,
    validUntil,
  });
  const about = (documents: ReturnType<typeof document>[]) =>
    findGaps(documents, [], ['uz', 'ru'], new Date('2026-12-25')).topics[0]!.locales.map((l) => l.state);

  it('counts only approved texts that are still valid', () => {
    expect(about([])).toEqual(['missing', 'missing']);
    expect(about([document('DRAFT')])).toEqual(['waiting', 'missing']);
    expect(about([document('RETIRED')])).toEqual(['missing', 'missing']);
    expect(about([document('APPROVED', '2026-01-01T00:00:00Z')])).toEqual(['expired', 'missing']);
    expect(about([document('RETIRED'), document('APPROVED')])).toEqual(['approved', 'missing']);
  });
});

describe('ranking', () => {
  it('scores a chunk low that only has the common word', () => {
    // terms: "akademiya" (in every chunk) and "direktori" (nowhere)
    const candidates = ['a', 'b', 'c'].map((id) => ({ id, similarities: [1, 0.1] }));
    expect(rankByText(candidates, 3).get('a')).toBeLessThan(0.4);
  });

  it('scores a chunk high that covers the question', () => {
    const scores = rankByText(
      [
        { id: 'a', similarities: [1, 0.9] },
        { id: 'b', similarities: [1, 0] },
      ],
      10,
    );
    expect(scores.get('a')).toBeGreaterThan(0.9);
    expect(scores.get('b')).toBeLessThan(scores.get('a')!);
  });

  it('prefers what both searches find', () => {
    expect(
      fuse([
        ['a', 'b'],
        ['b', 'c'],
      ])[0],
    ).toBe('b');
  });
});
