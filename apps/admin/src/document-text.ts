/**
 * Text of a document file, read in the browser. The result only fills the form: a person checks it, saves a draft and
 * somebody approves it, exactly like a typed text. Reading it here means that the server never has to open foreign files.
 */

export const DOCUMENT_TYPES = '.txt,.md,.docx';
const MAX_FILE_BYTES = 5_000_000;
/** A small file can unpack to gigabytes. */
const MAX_XML_BYTES = 20_000_000;

export class DocumentError extends Error {}

export async function readDocument(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new DocumentError('Fayl 5 MB dan katta.');
  const text = /\.docx$/i.test(file.name)
    ? docxText(await unzip(await file.arrayBuffer(), 'word/document.xml'))
    : /\.(?:txt|md)$/i.test(file.name)
      ? await file.text()
      : null;
  if (text === null) throw new DocumentError("Faqat .txt, .md va .docx fayllarni o'qiy olaman.");
  // U+FFFD: the file is not UTF-8, so its letters are already lost.
  if (text.includes('\uFFFD')) throw new DocumentError('Fayl UTF-8 kodirovkasida saqlanmagan.');
  const clean = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!clean) throw new DocumentError('Faylda matn topilmadi.');
  return clean;
}

/** One entry of a ZIP archive, found through its central directory. */
async function unzip(buffer: ArrayBuffer, name: string): Promise<string> {
  const broken = () => new DocumentError("Word faylini ochib bo'lmadi.");
  const view = new DataView(buffer);
  try {
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
    if (end < 0) throw broken();
    let at = view.getUint32(end + 16, true);
    for (let i = view.getUint16(end + 10, true); i > 0; i -= 1) {
      const nameLength = view.getUint16(at + 28, true);
      if (new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength)) === name) {
        const local = view.getUint32(at + 42, true);
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const data = new Uint8Array(buffer, start, view.getUint32(at + 20, true));
        return await inflate(data, view.getUint16(at + 10, true) === 8);
      }
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
  } catch (error) {
    throw error instanceof DocumentError ? error : broken();
  }
  throw broken();
}

async function inflate(data: Uint8Array<ArrayBuffer>, compressed: boolean): Promise<string> {
  if (!compressed) return new TextDecoder().decode(data);
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_XML_BYTES) {
      await reader.cancel();
      throw new DocumentError('Fayl juda katta.');
    }
    text += decoder.decode(value, { stream: true });
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Paragraphs of a Word document; its headings become markdown headings, which the index uses to cut the text. */
function docxText(xml: string): string {
  const paragraphs = xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [];
  return paragraphs
    .map((paragraph) => {
      const text = [...paragraph.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)[ /]/g)]
        .map(([, words, space]) => words ?? (space === 'tab' ? ' ' : '\n'))
        .join('')
        .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, decimal, hex, named) =>
          decimal || hex
            ? String.fromCodePoint(decimal ? Number(decimal) : parseInt(hex as string, 16))
            : (ENTITIES[named as string] ?? all),
        )
        .trim();
      if (!text) return '';
      if (/<w:pStyle w:val="(?:Heading|Title|\d)/i.test(paragraph)) return `# ${text}`;
      return paragraph.includes('<w:numPr>') ? `- ${text}` : text;
    })
    .join('\n\n')
    .replace(/(^- .*)\n\n(?=- )/gm, '$1\n');
}
