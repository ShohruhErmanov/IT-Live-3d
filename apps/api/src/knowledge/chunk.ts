export interface Chunk {
  heading: string | null;
  content: string;
}

/** About 300 tokens: big enough for a complete answer, small enough to cite precisely. */
const MAX_CHARS = 1100;

/** Splits a text at markdown headings, then packs whole paragraphs. Only a longer paragraph is cut, at sentence ends. */
export function chunkText(text: string): Chunk[] {
  const chunks: Chunk[] = [];
  let heading: string | null = null;
  let content = '';
  const flush = () => {
    if (content.trim()) chunks.push({ heading, content: content.trim() });
    content = '';
  };

  for (const block of text.replace(/\r\n/g, '\n').split(/\n{2,}|\n(?=#{1,6} )/)) {
    let body = block.trim();
    const title = /^#{1,6} +(.+?)(?:\n|$)/.exec(body);
    if (title) {
      flush();
      heading = title[1]!.trim();
      body = body.slice(title[0].length).trim();
    }
    for (const piece of splitLong(body)) {
      if (content && content.length + piece.length + 2 > MAX_CHARS) flush();
      content += (content ? '\n\n' : '') + piece;
    }
  }
  flush();
  return chunks;
}

function splitLong(paragraph: string): string[] {
  if (!paragraph) return [];
  if (paragraph.length <= MAX_CHARS) return [paragraph];
  const pieces: string[] = [];
  let current = '';
  for (const sentence of paragraph.split(/(?<=[.!?…])\s+|\n/)) {
    if (current && current.length + sentence.length + 1 > MAX_CHARS) {
      pieces.push(current);
      current = '';
    }
    current += (current ? ' ' : '') + sentence;
    // A "sentence" without any end, for example a pasted table.
    while (current.length > MAX_CHARS) {
      pieces.push(current.slice(0, MAX_CHARS));
      current = current.slice(MAX_CHARS);
    }
  }
  if (current) pieces.push(current);
  return pieces;
}
