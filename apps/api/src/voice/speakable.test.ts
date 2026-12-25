import { describe, expect, it } from 'vitest';
import { parsePronunciations, speakable, uzbekApostrophes, uzbekNumber } from './speakable';

const uz = (text: string, pronunciations?: string) => speakable(text, 'uz', pronunciations);

describe('text for the voice', () => {
  it('leaves out what is only for the eye', () => {
    expect(uz('Kurslar:\n• **Scratch**\n• Frontend\nQaysi biri?')).toBe(
      'Kurslar:\nScratch.\nFrontend.\nQaysi biri?',
    );
    expect(speakable('See https://www.example.com/a?b=c 🙂', 'en')).toBe('See example.com');
    expect(uz('Yangi matn')).toBe('Yangi matn');
    expect(uz('Birinchi gap.')).toBe('Birinchi gap.');
  });

  it('never lets a text direct the voice', () => {
    expect(speakable('[whispers] Hello <break time="3s"/>', 'en')).toBe('whispers Hello break time="3s"/');
  });

  it('writes the Uzbek letters in one way', () => {
    for (const mark of ["'", '‘', '’', 'ʻ', 'ʼ', '`', '´']) {
      expect(uzbekApostrophes(`O${mark}g${mark}il bog${mark} ma${mark}lumot`)).toBe('O‘g‘il bog‘ ma’lumot');
    }
  });

  it.each([
    [0, 'nol'],
    [12, 'o‘n ikki'],
    [100, 'yuz'],
    [999, 'to‘qqiz yuz to‘qson to‘qqiz'],
    [1000, 'ming'],
    [2026, 'ikki ming yigirma olti'],
    [21_000, 'yigirma bir ming'],
    [1_200_000, 'bir million ikki yuz ming'],
  ])('says %i in Uzbek', (value, words) => expect(uzbekNumber(value)).toBe(words));

  it.each([
    ['7-xona', 'yettinchi xona'],
    ['2026-yil', 'ikki ming yigirma oltinchi yil'],
    ['20-bekat', 'yigirmanchi bekat'],
    ['4-qavat', 'to‘rtinchi qavat'],
    ["12 ta stol, 3 ta o'rindiq", 'o‘n ikki ta stol, uch ta o‘rindiq'],
    ["Narxi 1 200 000 so'm.", 'Narxi bir million ikki yuz ming so‘m.'],
    ['10-12 yosh', 'o‘n, o‘n ikki yosh'],
    ['50% chegirma', 'ellik foiz chegirma'],
    ['Dars 14:30 da', 'Dars o‘n to‘rt o‘ttiz da'],
    ['Dars 9:00 da', 'Dars to‘qqiz da'],
    ['25.12.2026', 'ikki ming yigirma oltinchi yil yigirma beshinchi dekabr'],
    ['+998 90 123 45 07', 'to‘qqiz yuz to‘qson sakkiz, to‘qson, yuz yigirma uch, qirq besh, nol yetti'],
    ['HTML5 va 3D, 1.5 soat', 'HTML5 va 3D, 1.5 soat'],
    ['Jami 5.', 'Jami besh.'],
  ])('reads "%s" aloud', (text, spoken) => expect(uz(text)).toBe(spoken));

  it('leaves Russian and English figures to the voice service', () => {
    expect(speakable('12 столов', 'ru')).toBe('12 столов');
    expect(speakable('Room 7', 'en')).toBe('Room 7');
  });

  it('uses the pronunciation of the staff for whole words, the longest first', () => {
    const list = 'IT = Ay Ti\nIT LIVE = Ay Ti Layv\nnot a rule\n = x\nC++ = Si plyus plyus';
    expect(parsePronunciations(list)).toHaveLength(3);
    expect(uz('IT LIVE markazi: IT kurslari, SWIFT, it va C++.', list)).toBe(
      'Ay Ti Layv markazi: Ay Ti kurslari, SWIFT, it va Si plyus plyus.',
    );
    expect(speakable('IT LIVE', 'en', list)).toBe('IT LIVE');
  });
});
