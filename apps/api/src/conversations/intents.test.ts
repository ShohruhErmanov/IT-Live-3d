import { describe, expect, it } from 'vitest';
import { detectIntent, findRoom, readNeeds } from './intents';

describe('intents', () => {
  it.each([
    ["Akademiya haqida ma'lumot bering.", 'about'],
    ['Farzandim uchun qaysi kurs mos?', 'recommend'],
    ['Frontend kursi haqida ayting.', 'courses'],
    ['Cybersecurity kursi bormi?', 'courses'],
    ['Sinov darsiga yozilmoqchiman.', 'booking'],
    ["Akademiyani virtual ko'rsating.", 'tour'],
    ["Administrator bilan bog'laning.", 'human'],
    ['Siz robotmisiz?', 'identity'],
    ["Oshxonani ko'rsating", 'room'],
    ["Receptionni ko'rsating.", 'room'],
    ['Scratch xonasiga olib boring.', 'room'],
    ["Frontend xonasini ko'rsat.", 'unknown-room'],
    ['Покажите комнату фронтенда', 'unknown-room'],
    ['Show me the frontend room', 'unknown-room'],
    ["O'quv xonalarini aylantirib ko'rsating.", 'tour'],
    ['Narxi qancha?', 'price'],
    ['Kurs tugagach ish topib berasizlarmi?', 'outcome'],
    ['Kurs tugagach sertifikat beriladimi?', 'certificate'],
    ['Гарантируете трудоустройство?', 'outcome'],
    ['Will I get a job after the course?', 'outcome'],
    ['Assalomu alaykum', 'greeting'],
    ['Расскажите об академии.', 'about'],
    ['Какой курс подойдёт моему ребёнку?', 'recommend'],
    ['Хочу записаться на пробный урок.', 'booking'],
    ['Покажите академию виртуально.', 'tour'],
    ['Сколько стоит курс?', 'price'],
    ['Пока', 'goodbye'],
    ['Where is the kitchen?', 'room'],
    ['Are you a real person?', 'identity'],
    ['What courses do you have?', 'courses'],
    ['Which courses do you have?', 'courses'],
    ['Qaysi kurslar bor?', 'courses'],
    ['Ertaga ob-havo qanday?', null],
  ])('understands "%s" as %s', (text, intent) => {
    expect(detectIntent(text)).toBe(intent);
  });

  it('finds only rooms that exist', () => {
    expect(findRoom("Koworkingni ko'rsating")).toBe('study-room');
    expect(findRoom("Kiberxavfsizlik laboratoriyasini ko'rsating")).toBeNull();
    expect(findRoom('Take me to the server room')).toBeNull();
    expect(detectIntent('Take me to the server room')).toBe('unknown-room');
  });

  it('reads needs, and bare answers only for the question asked', () => {
    expect(readNeeds("O'g'lim 11 yoshda, o'yinlarni yaxshi ko'radi, tajribasi yo'q")).toEqual({
      visitorType: 'parent',
      ageBand: '10-12',
      interests: ['games'],
      experience: 'none',
    });
    expect(readNeeds('11')).toEqual({});
    expect(readNeeds('11', 'ageBand')).toEqual({ ageBand: '10-12' });
    expect(readNeeds('нет', 'experience')).toEqual({ experience: 'none' });
    expect(readNeeds('150 yosh')).toEqual({});
    expect(readNeeds('Hech qachon dasturlamagan', 'experience')).toMatchObject({ experience: 'none' });
  });
});
