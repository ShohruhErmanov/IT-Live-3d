import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { GUIDED_TOUR } from '@itla/scene-config';
import type { Locale } from '@itla/shared-types';
import { ProviderError } from '../ai/ai.types';
import { createAdapters, providerChoice } from '../ai/create-adapters';
import { loadEnv } from '../config/env';
import { loadEnvFile } from '../config/load-env-file';

/** What an Uzbek voice usually gets wrong. A person has to listen: no program here judges the pronunciation. */
const SENTENCES: { id: string; listenFor: string; locale: Locale; text: string }[] = [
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
  { id: 'ru', listenFor: 'Ruscha', locale: 'ru', text: GUIDED_TOUR[0]!.parts[0]!.text.ru },
  { id: 'en', listenFor: 'Inglizcha', locale: 'en', text: GUIDED_TOUR[0]!.parts[0]!.text.en },
];

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function scoreSheet(title: string, rows: { file: string; listenFor: string; text: string; ms: number }[]) {
  const body = rows
    .map(
      (row) => `<tr><td>${escape(row.listenFor)}</td><td>${escape(row.text)}</td>
<td><audio controls preload="none" src="${row.file}"></audio></td><td>${row.ms}</td><td contenteditable></td></tr>`,
    )
    .join('\n');
  return `<!doctype html><html lang="uz"><meta charset="utf-8"><title>Ovoz sinovi</title>
<style>body{font:16px system-ui;margin:2rem;max-width:80rem}td,th{border:1px solid #bbb;padding:.5rem;text-align:left}table{border-collapse:collapse}td:last-child{min-width:10rem}</style>
<h1>Ovoz sinovi: ${escape(title)}</h1>
<p>Har bir gapni tinglab, 1 dan 5 gacha baholang. Natija faylga saqlanmaydi: kerak bo'lsa, sahifani PDF qilib oling.</p>
<table><tr><th>Nimaga e'tibor</th><th>Matn</th><th>Ovoz</th><th>ms</th><th>Baho va izoh</th></tr>
${body}</table></html>`;
}

/**
 * Speaks difficult sentences with the configured voice, so that people can judge it before visitors hear it:
 *   pnpm voice:test                       the voice from .env
 *   pnpm voice:test --voice <id>          another voice, e.g. to compare two of them
 * Costs what a few hundred spoken characters cost.
 */
async function main(): Promise<void> {
  const { values } = parseArgs({ options: { voice: { type: 'string' }, out: { type: 'string' } } });
  loadEnvFile();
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
  const name = `${textToSpeech.id}-${values.voice ?? 'env'}`.replace(/[^\w.-]+/g, '_');
  const folder = resolve(values.out ?? join('.cache', 'voice-test', name));
  mkdirSync(folder, { recursive: true });

  const rows: Parameters<typeof scoreSheet>[1] = [];
  let failed = 0;
  for (const { id, listenFor, locale, text } of SENTENCES) {
    const start = Date.now();
    try {
      const { audio, contentType } = await textToSpeech.synthesize(
        text,
        locale,
        values.voice ? { voiceId: values.voice } : {},
      );
      const file = `${id}.${contentType.includes('wav') ? 'wav' : 'mp3'}`;
      writeFileSync(join(folder, file), audio);
      const ms = Date.now() - start;
      rows.push({ file, listenFor, text, ms });
      process.stdout.write(`ok    ${id.padEnd(10)} ${ms} ms, ${Math.round(audio.length / 1024)} KB\n`);
    } catch (error) {
      failed += 1;
      // The reason only: a provider's own message could repeat parts of the request.
      console.error(
        `ERROR ${id.padEnd(10)} ${error instanceof ProviderError ? error.reason : (error as Error).name}`,
      );
    }
  }
  if (rows.length > 0) {
    writeFileSync(join(folder, 'index.html'), scoreSheet(name, rows));
    process.stdout.write(`\nListen and judge: ${join(folder, 'index.html')}\n`);
  }
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
