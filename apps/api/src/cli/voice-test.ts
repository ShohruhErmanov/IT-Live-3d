import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { GUIDED_TOUR } from '@itla/scene-config';
import type { Locale } from '@itla/shared-types';
import { ProviderError, type VoiceStyle } from '../ai/ai.types';
import { createAdapters, providerChoice } from '../ai/create-adapters';
import { loadEnv } from '../config/env';
import { loadEnvFile } from '../config/load-env-file';
import { PHRASES } from '../conversations/phrases';
import { speakable } from '../voice/speakable';

/** What an Uzbek voice usually gets wrong. A person has to listen: no program here judges the pronunciation. */
/** What a new installation begins with (prisma/schema.prisma). */
const PRONUNCIATIONS = 'IT LIVE = Ay Ti Layv\niTlive = Ay Ti Layv\nIT = Ay Ti\n3D = uch de';
const SENTENCES: { id: string; listenFor: string; locale: Locale; text: string }[] = [
  { id: 'greeting', listenFor: 'Salomlashish: iliq va tabiiymi', locale: 'uz', text: PHRASES.uz.greeting },
  {
    id: 'o-g',
    listenFor: "O' va G' harflari",
    locale: 'uz',
    text: "O'g'lingiz o'qishga qiziqsa, bog'lanishingiz mumkin.",
  },
  { id: 'sh-ch', listenFor: 'Sh va Ch', locale: 'uz', text: 'Shisha eshikdan chapga, zinaga qarang.' },
  {
    id: 'ng',
    listenFor: 'Ng',
    locale: 'uz',
    text: "Keling, sizga yangi xonaning eng keng joyini ko'rsataman.",
  },
  {
    id: 'q-x-h',
    listenFor: 'Q, X va H farqi',
    locale: 'uz',
    text: 'Hall haqida qisqa va xolis aytib beraman.',
  },
  {
    id: 'names',
    listenFor: 'Xona nomlari',
    locale: 'uz',
    text: 'Claude, Apple, Scratch, Microsoft, Meta, Google va OpenAI xonalari.',
  },
  {
    id: 'terms',
    listenFor: 'Kurs va texnik atamalar',
    locale: 'uz',
    text: "Frontend, backend, Python, JavaScript va kiberxavfsizlik so'zlari.",
  },
  {
    id: 'numbers',
    listenFor: 'Sonlar',
    locale: 'uz',
    text: "Birinchi, 7-xona, 12 ta stol, 2026-yil va o'n beshta bekat.",
  },
  { id: 'question', listenFor: 'Savol ohangi', locale: 'uz', text: "Sizga qaysi xonani ko'rsatay?" },
  {
    id: 'long',
    listenFor: "Uzun tushuntirish: nafas va urg'u",
    locale: 'uz',
    text: GUIDED_TOUR.find((stop) => stop.roomId === 'study-room')!
      .parts.map((part) => part.text.uz)
      .join(' '),
  },
  {
    id: 'price',
    listenFor: 'Narx, vaqt va sana',
    locale: 'uz',
    text: "Masalan, 1 200 000 so'm, soat 14:30, 25.12.2026 va 50% degan yozuvlar.",
  },
  { id: 'ru', listenFor: 'Ruscha', locale: 'ru', text: PHRASES.ru.greeting },
  { id: 'en', listenFor: 'Inglizcha', locale: 'en', text: PHRASES.en.greeting },
];

/** Six characters are in use for o‘ and g‘. Which of them a voice reads best can only be heard. */
const SPELLINGS: [name: string, o: string, pause: string][] = [
  ['tik', "'", "'"],
  ['harf', 'ʻ', 'ʼ'],
];

const NAMES = /[^\w.-]+/g;
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

interface Voice {
  name: string;
  style: VoiceStyle;
}
interface Row {
  id: string;
  listenFor: string;
  text: string;
  /** What was sent to the voice. */
  spoken: string;
  sounds: ({ file: string; ms: number; timing: boolean } | null)[];
}

function scoreSheet(title: string, voices: Voice[], rows: Row[]) {
  const head = voices.map((voice) => `<th>${escape(voice.name)}</th>`).join('');
  const body = rows
    .map((row) => {
      const cells = row.sounds.map((sound, i) =>
        sound
          ? `<td><audio controls preload="none" src="${sound.file}"></audio><br>
<select data-text="${row.id}" data-voice="${escape(voices[i]!.name)}"><option value="">Baho</option>${[5, 4, 3, 2, 1].map((n) => `<option>${n}</option>`).join('')}</select>
<input placeholder="Izoh"> <small>${sound.ms} ms${sound.timing ? '' : ', harf vaqtlarisiz'}</small></td>`
          : '<td>Xato</td>',
      );
      return `<tr><td>${escape(row.listenFor)}</td><td>${escape(row.text)}${row.spoken === row.text ? '' : `<br><small>Ovozga: ${escape(row.spoken)}</small>`}</td>${cells.join('')}</tr>`;
    })
    .join('\n');
  return `<!doctype html><html lang="uz"><meta charset="utf-8"><title>Ovoz sinovi</title>
<style>body{font:16px system-ui;margin:2rem}td,th{border:1px solid #bbb;padding:.5rem;text-align:left;vertical-align:top}table{border-collapse:collapse}small{color:#555}</style>
<h1>Ovoz sinovi: ${escape(title)}</h1>
<p>Har bir gapni tinglab, 5 (a'lo) dan 1 (yaroqsiz) gacha baholang, keyin natijani saqlang.</p>
<table><tr><th>Nimaga e'tibor</th><th>Matn</th>${head}</tr>
${body}</table>
<p><button type="button">Natijani faylga saqlash</button></p>
<script>
document.querySelector('button').onclick = () => {
  const scores = [...document.querySelectorAll('select')].filter((s) => s.value).map((s) => ({ ...s.dataset, score: +s.value, note: s.nextElementSibling.value }));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify({ at: new Date().toISOString(), scores }, null, 2)]));
  link.download = 'ovoz-sinovi-natija.json';
  link.click();
};
</script></html>`;
}

/** One voice for every combination of the given ids, models and settings. */
function voicesOf(values: { voice?: string[]; model?: string[] }, style: VoiceStyle): Voice[] {
  return (values.voice ?? ['']).flatMap((voiceId) =>
    (values.model ?? ['']).map((model) => ({
      name: [voiceId || '.env ovozi', model].filter(Boolean).join(' / '),
      style: { ...style, ...(voiceId && { voiceId }), ...(model && { model }) },
    })),
  );
}

/**
 * Speaks difficult sentences with the configured voice, so that people can judge it before visitors hear it:
 *   pnpm voice:test                                        the voice from .env
 *   pnpm voice:test --voice <id> --voice <id>              compares voices
 *   pnpm voice:test --model eleven_v4 --model eleven_v3    compares models
 *   pnpm voice:test --speed 0.95 --stability 0.5 --similarity 0.8 --style 0.2
 *   pnpm voice:test --only greeting,o-g                    only some sentences
 * All of them once cost about 2500 characters for each voice.
 */
async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      voice: { type: 'string', multiple: true },
      model: { type: 'string', multiple: true },
      speed: { type: 'string' },
      stability: { type: 'string' },
      similarity: { type: 'string' },
      style: { type: 'string' },
      only: { type: 'string' },
      out: { type: 'string' },
    },
  });
  loadEnvFile();
  // Trying voices comes before choosing one.
  if (values.voice?.[0]) process.env.ELEVENLABS_VOICE_ID ||= values.voice[0];
  const env = loadEnv();
  const { textToSpeech } = createAdapters(env);
  if (!textToSpeech) {
    const { selected, missing } = providerChoice(env, 'text-to-speech');
    throw new Error(
      selected
        ? `The voice provider ${selected} still needs in .env: ${missing.join(', ')}`
        : 'No voice provider: set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID (or AI_TTS_PROVIDER) in .env',
    );
  }
  const style: VoiceStyle = {};
  for (const name of ['speed', 'stability', 'similarity', 'style'] as const) {
    if (values[name] === undefined) continue;
    const value = Number(values[name]);
    if (Number.isNaN(value)) throw new Error(`--${name} needs a number`);
    style[name] = value;
  }
  const voices = voicesOf(values, style);
  const only = values.only?.split(',');
  const sentences = [
    ...SENTENCES.map((s) => ({ ...s, spoken: speakable(s.text, s.locale, PRONUNCIATIONS) })),
    ...SPELLINGS.map(([name, o, pause]) => {
      const { text, locale } = SENTENCES.find((s) => s.id === 'o-g')!;
      const spoken = speakable(text, locale).replaceAll('‘', o).replaceAll('’', pause);
      return { id: `o-g-${name}`, listenFor: `Xuddi shu gap, apostrof ${o}`, locale, text, spoken };
    }),
  ].filter(({ id }) => !only || only.includes(id));

  const title = `${textToSpeech.id} ${new Date().toISOString().slice(0, 16)}`;
  const folder = resolve(values.out ?? join('.cache', 'voice-test', title.replace(NAMES, '_')));
  mkdirSync(folder, { recursive: true });
  let failed = 0;
  const rows: Row[] = [];
  for (const { id, listenFor, locale, text, spoken } of sentences) {
    const sounds: Row['sounds'] = [];
    for (const [i, voice] of voices.entries()) {
      const start = Date.now();
      try {
        const { audio, contentType, timing } = await textToSpeech.synthesize(spoken, locale, voice.style);
        const file = `${id}-${i + 1}.${contentType.includes('wav') ? 'wav' : 'mp3'}`;
        writeFileSync(join(folder, file), audio);
        const ms = Date.now() - start;
        sounds.push({ file, ms, timing: timing !== null });
        process.stdout.write(
          `ok    ${id.padEnd(10)} ${voice.name}: ${ms} ms, ${Math.round(audio.length / 1024)} KB, ${timing ? 'with' : 'without'} letter times\n`,
        );
      } catch (error) {
        failed += 1;
        sounds.push(null);
        // The reason only: a provider's own message could repeat parts of the request.
        console.error(
          `ERROR ${id.padEnd(10)} ${voice.name}: ${error instanceof ProviderError ? error.message : (error as Error).name}`,
        );
      }
    }
    rows.push({ id, listenFor, text, spoken, sounds });
  }
  writeFileSync(join(folder, 'index.html'), scoreSheet(title, voices, rows));
  process.stdout.write(`\nListen and judge: ${join(folder, 'index.html')}\n`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
