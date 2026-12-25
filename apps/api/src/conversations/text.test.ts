import { describe, expect, it } from 'vitest';
import { detectLocale, normalize, normalizeQuery, redactContacts, searchTerms } from './text';

describe('text helpers', () => {
  it('unifies apostrophes and spaces', () => {
    expect(normalize('O‘quv  Markazi')).toBe("o'quv markazi");
  });

  it('reads Uzbek in Cyrillic as Latin', () => {
    expect(normalizeQuery('Нархи қанча', 'uz')).toBe('narxi qancha');
    expect(normalizeQuery('Нархи қанча', 'ru')).toBe('нархи қанча');
  });

  it('keeps only words that carry the question', () => {
    expect(searchTerms(normalize('Frontend kursi haqida ayting.'))).toEqual(['frontend', 'kursi']);
  });

  it.each([
    ['Frontend kursi haqida ayting.', 'uz'],
    ['Farzandim uchun qaysi kurs mos?', 'uz'],
    ['Ўғлим учун курс керак', 'uz'],
    ['Какие курсы у вас есть?', 'ru'],
    ['What courses do you have?', 'en'],
    ['Is there a swimming pool?', 'en'],
    ['Take me to the kitchen', 'en'],
    ['Menga oshxonani ko‘rsating', 'uz'],
    ['Frontend', null],
    ['Python 11', null],
    ['ok', null],
  ])('detects the language of "%s"', (text, locale) => {
    expect(detectLocale(text)).toBe(locale);
  });

  it('removes phone numbers and e-mail addresses but keeps amounts, ages and dates', () => {
    expect(redactContacts('Raqamim +998 90 123-45-67, yozing: a.b@example.com')).toBe(
      'Raqamim [telefon], yozing: [email]',
    );
    expect(redactContacts('901234567 ga telefon qiling')).toBe('[telefon] ga telefon qiling');
    for (const text of ['1 200 000 so‘m', '11 yosh, 2 yil', '24.12.2026 kuni']) {
      expect(redactContacts(text)).toBe(text);
    }
  });
});
