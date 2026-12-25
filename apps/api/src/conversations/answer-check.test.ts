import { describe, expect, it } from 'vitest';
import { findUnsupportedClaim } from './answer-check';

const source = 'Course: Frontend\nYosh: 12–16\nNarxi: UZS 1 200 000\nDavomiyligi (hafta): 24';
const check = (answer: string, sources = [source], mentioned: string[] = []) =>
  findUnsupportedClaim({ answer, sources, mentioned }, 'uz');

describe('check of model answers', () => {
  it('lets supported facts pass, however the number is written', () => {
    expect(check("Frontend kursi 12 yoshdan 16 yoshgacha, narxi 1,200,000 so'm.")).toBeNull();
    expect(check('Farzandingiz 11 yoshda ekan.', [], ['11 yosh'])).toBeNull();
  });

  it.each([
    ["Narxi 900 000 so'm.", 'price'],
    ['Kurs 6 oy davom etadi.', 'duration'],
    ['Kurs olti oy davom etadi.', 'duration in words'],
    ['Hozir 20% chegirma bor.', 'percentage'],
    ['Kurs oxirida sertifikat beramiz.', 'certificate'],
    ['Ishga joylashishni kafolatlaymiz.', 'guarantee'],
    ['Sinov darsi bepul.', 'free lesson'],
    ['Kursdan keyin yaxshi daromad qilasiz.', 'income'],
    ['Bitirgach osongina ish topasiz.', 'finding a job'],
  ])('stops "%s" (%s)', (answer) => {
    expect(check(answer)).not.toBeNull();
  });

  it('allows to say that something is not confirmed, and to ask', () => {
    expect(check("Sertifikat haqida menda ma'lumot yo'q.")).toBeNull();
    expect(check('Chegirmalarni administrator tasdiqlaydi.')).toBeNull();
    expect(check('Sertifikat siz uchun muhimmi?')).toBeNull();
  });

  it('accepts a certificate that the cited source names', () => {
    expect(
      check('Kurs oxirida sertifikat beriladi.', [`${source}\nSertifikat: Akademiya sertifikati`]),
    ).toBeNull();
  });
});
