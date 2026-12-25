import { SpeechTimingSchema, type Locale, type SpeechTiming } from '@itla/shared-types';
import { z } from 'zod';
import {
  ProviderError,
  type Speech,
  type SpeechToTextProvider,
  type TextToSpeechProvider,
  type VoiceStyle,
} from '../ai.types';
import { callProvider } from './http';

const BASE_URL = 'https://api.elevenlabs.io/v1';
/** Models that ElevenLabs lists without Uzbek (documentation read on 25 December 2026). */
const WITHOUT_UZBEK = /^eleven_(?:multilingual|flash|turbo)_v\d/;
export const speaksUzbek = (model: string) => !WITHOUT_UZBEK.test(model);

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
      { timeoutMs: 15_000, retries: 1 },
    );
    const parsed = TranscriptSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ProviderError('invalid-output', 'elevenlabs stt: unexpected answer');
    return parsed.data.text.trim();
  }
}

/** Only formats a browser can play; the raw and telephone formats of ElevenLabs are none. */
export const OUTPUT_FORMATS = [
  'mp3_22050_32',
  'mp3_24000_48',
  'mp3_44100_32',
  'mp3_44100_64',
  'mp3_44100_96',
  'mp3_44100_128',
  'mp3_44100_192',
] as const;
export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

/** The shortest limit per request among the models that speak Uzbek (eleven_v3). */
const MAX_CHARS = 5000;

const LettersSchema = z.object({
  characters: z.array(z.string()),
  character_start_times_seconds: z.array(z.number()),
  character_end_times_seconds: z.array(z.number()),
});
const TimedSpeechSchema = z.object({
  audio_base64: z.string(),
  alignment: LettersSchema.nullish(),
  normalized_alignment: LettersSchema.nullish(),
});

interface ElevenLabsOptions {
  model?: string | undefined;
  outputFormat?: OutputFormat | undefined;
  /** Only for tests. */
  baseUrl?: string;
}

export class ElevenLabsTextToSpeech implements TextToSpeechProvider {
  readonly id: string;
  private readonly model: string;
  private readonly outputFormat: OutputFormat;
  private readonly baseUrl: string;
  /** Models that refused to say when the letters are heard. The documentation does not list them. */
  private readonly withoutTiming = new Set<string>();
  /** Models with a language that they speak but refuse to be told: eleven_v3 and "uz", seen on 25 December 2026. */
  private readonly withoutLanguage = new Set<string>();

  constructor(
    private readonly apiKey: string,
    private readonly voices: Record<Locale, string>,
    { model = 'eleven_v4_turbo', outputFormat = 'mp3_44100_64', baseUrl = BASE_URL }: ElevenLabsOptions = {},
  ) {
    this.model = model;
    this.outputFormat = outputFormat;
    this.baseUrl = baseUrl;
    this.id = `elevenlabs:${model}`;
  }

  voiceFor(locale: Locale): string {
    return this.voices[locale];
  }

  idFor({ model }: VoiceStyle): string {
    return `elevenlabs:${model || this.model}`;
  }

  async synthesize(
    text: string,
    locale: Locale,
    style: VoiceStyle = {},
    signal?: AbortSignal,
  ): Promise<Speech> {
    if (text.length > MAX_CHARS) throw new ProviderError('invalid-request', 'elevenlabs tts: text too long');
    const model = style.model || this.model;
    if (!this.withoutTiming.has(model)) {
      try {
        return readTimed(await this.call('/with-timestamps', text, locale, style, signal));
      } catch (error) {
        if (!(error instanceof ProviderError) || error.reason !== 'invalid-request') throw error;
        // Either this model gives no times, or the request itself is wrong. The plain call shows which.
        const speech = await this.plain(text, locale, style, signal);
        this.withoutTiming.add(model);
        return speech;
      }
    }
    return this.plain(text, locale, style, signal);
  }

  private async plain(...order: [string, Locale, VoiceStyle, AbortSignal | undefined]): Promise<Speech> {
    const response = await this.call('', ...order);
    return checked({
      audio: Buffer.from(await response.arrayBuffer()),
      contentType: 'audio/mpeg',
      timing: null,
    });
  }

  private async call(...order: Parameters<ElevenLabsTextToSpeech['request']>): Promise<Response> {
    try {
      return await this.request(...order);
    } catch (error) {
      const [, , locale, { model }] = order;
      const refused = `${model || this.model}:${locale}`;
      const again = error instanceof ProviderError && error.code.includes('unsupported_language');
      if (!again || this.withoutLanguage.has(refused)) throw error;
      // The model then recognises the language from the text.
      this.withoutLanguage.add(refused);
      return this.request(...order);
    }
  }

  private request(
    path: '' | '/with-timestamps',
    text: string,
    locale: Locale,
    { voiceId, model, speed = 1, stability, similarity, style }: VoiceStyle,
    signal?: AbortSignal,
  ): Promise<Response> {
    // Only what differs from the standard: a model that does not know a setting is then not asked for it.
    const settings = {
      ...(speed !== 1 && { speed }),
      ...(stability !== undefined && { stability }),
      ...(similarity !== undefined && { similarity_boost: similarity }),
      ...(style !== undefined && { style }),
    };
    const voice = encodeURIComponent(voiceId || this.voices[locale]);
    return callProvider(
      'elevenlabs tts',
      `${this.baseUrl}/text-to-speech/${voice}${path}?output_format=${this.outputFormat}`,
      {
        method: 'POST',
        headers: { 'xi-api-key': this.apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          model_id: model || this.model,
          ...(!this.withoutLanguage.has(`${model || this.model}:${locale}`) && { language_code: locale }),
          ...(Object.keys(settings).length > 0 && { voice_settings: settings }),
        }),
        ...(signal && { signal }),
      },
      // The page waits 25 seconds.
      { timeoutMs: 20_000, retries: 2 },
    );
  }
}

async function readTimed(response: Response): Promise<Speech> {
  const parsed = TimedSpeechSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new ProviderError('invalid-output', 'elevenlabs tts: unexpected answer');
  const { audio_base64, alignment, normalized_alignment } = parsed.data;
  return checked({
    audio: Buffer.from(audio_base64, 'base64'),
    contentType: 'audio/mpeg',
    // The normalised text is the one that is heard: "o'n ikki" instead of "12".
    timing: timingOf(normalized_alignment) ?? timingOf(alignment),
  });
}

function checked(speech: Speech): Speech {
  if (speech.audio.length === 0) throw new ProviderError('invalid-output', 'elevenlabs tts: empty audio');
  return speech;
}

/** Times that make no sense are left out: the mouth then follows the sound. */
function timingOf(letters: z.infer<typeof LettersSchema> | null | undefined): SpeechTiming | null {
  if (!letters || letters.characters.length === 0) return null;
  const ms = (seconds: number[]) => seconds.map((s) => Math.round(s * 1000));
  const parsed = SpeechTimingSchema.safeParse({
    letters: letters.characters,
    starts: ms(letters.character_start_times_seconds),
    ends: ms(letters.character_end_times_seconds),
  });
  return parsed.success ? parsed.data : null;
}
