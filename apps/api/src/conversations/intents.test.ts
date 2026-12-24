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
    ['Narxi qancha?', 'price'],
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
    ['Ertaga ob-havo qanday?', null],
  ])('understands "%s" as %s', (text, intent) => {
    expect(detectIntent(text)).toBe(intent);
  });

  it('finds only rooms that exist', () => {
    expect(findRoom("Koworkingni ko'rsating")).toBe('study-room');
    expect(findRoom("Kiberxavfsizlik laboratoriyasini ko'rsating")).toBeNull();
    expect(detectIntent('Take me to the server room')).toBeNull();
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
  });
});
