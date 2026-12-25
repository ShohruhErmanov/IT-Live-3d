import type { Locale } from '@itla/shared-types';
import { z } from 'zod';
import { ProviderError, type SpeechToTextProvider, type TextToSpeechProvider } from '../ai.types';
import { callProvider } from './http';

const BASE_URL = 'https://api.elevenlabs.io/v1';
const TranscriptSchema = z.object({ text: z.string() });

/**
 * ElevenLabs. Its documentation lists Uzbek for Scribe and for the v3 and v4 voices, not for the older multilingual and
 * flash models. This project has not measured how good the Uzbek result is.
 */
export class ElevenLabsSpeechToText implements SpeechToTextProvider {
  readonly id: string;

  constructor(
    private readonly apiKey: string,
    private readonly model = 'scribe_v3',
  ) {
    this.id = `elevenlabs:${model}`;
  }

  async transcribe(wav: Buffer, locale: Locale): Promise<string> {
    const form = new FormData();
    form.set('model_id', this.model);
    form.set('language_code', locale);
    // Only words: "(laughter)" is nothing the receptionist could answer.
    form.set('tag_audio_events', 'false');
    form.set('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'speech.wav');
    const response = await callProvider(
      'elevenlabs stt',
      `${BASE_URL}/speech-to-text`,
      { method: 'POST', headers: { 'xi-api-key': this.apiKey }, body: form },
      15_000,
    );
    const parsed = TranscriptSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ProviderError('invalid-output', 'elevenlabs stt: unexpected answer');
    return parsed.data.text.trim();
  }
}

export class ElevenLabsTextToSpeech implements TextToSpeechProvider {
  readonly id: string;

  constructor(
    private readonly apiKey: string,
    private readonly voices: Record<Locale, string>,
    private readonly model = 'eleven_v4_turbo',
  ) {
    this.id = `elevenlabs:${model}`;
  }

  async synthesize(text: string, locale: Locale) {
    const response = await callProvider(
      'elevenlabs tts',
      `${BASE_URL}/text-to-speech/${encodeURIComponent(this.voices[locale])}?output_format=mp3_24000_48`,
      {
        method: 'POST',
        headers: { 'xi-api-key': this.apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model_id: this.model, language_code: locale }),
      },
      15_000,
    );
    const audio = Buffer.from(await response.arrayBuffer());
    if (audio.length === 0) throw new ProviderError('invalid-output', 'elevenlabs tts: empty audio');
    return { audio, contentType: 'audio/mpeg' };
  }
}
