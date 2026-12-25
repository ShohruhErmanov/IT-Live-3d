import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readDocument } from './document-text';

/** The smallest archive Word would recognise: one compressed file and the central directory. */
function docx(body: string, name = 'word/document.xml'): File {
  const data = deflateRawSync(Buffer.from(`<w:document><w:body>${body}</w:body></w:document>`));
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + name.length + data.length, 16);
  const parts = [local, Buffer.from(name), data, central, Buffer.from(name), end];
  return new File([new Uint8Array(Buffer.concat(parts))], 'hujjat.docx');
}
const p = (text: string, style = '') =>
  `<w:p>${style}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

describe('text of a document file', () => {
  it('reads plain text and markdown', async () => {
    await expect(readDocument(new File(['\uFEFFSalom\r\n\r\n\r\n\r\nDunyo '], 'a.txt'))).resolves.toBe(
      'Salom\n\nDunyo',
    );
  });

  it('reads headings, lists and special characters of a Word file', async () => {
    const list = '<w:pPr><w:numPr></w:numPr></w:pPr>';
    const file = docx(
      p('Qoidalar', '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>') +
        p('O&apos;quv &amp; amaliyot') +
        p('bir', list) +
        p('ikki', list),
    );
    await expect(readDocument(file)).resolves.toBe("# Qoidalar\n\nO'quv & amaliyot\n\n- bir\n- ikki");
  });

  it.each([
    ['a format it does not know', new File(['%PDF-1.7'], 'a.pdf')],
    ['an empty file', new File(['  '], 'a.txt')],
    ['letters it cannot read', new File([new Uint8Array([0xff, 0xfe, 0x41])], 'a.txt')],
    ['a broken archive', new File(['no archive at all, only text'], 'a.docx')],
    ['another archive', docx('', 'xl/workbook.xml')],
  ])('refuses %s', async (_name, file) => {
    await expect(readDocument(file)).rejects.toThrow();
  });
});
