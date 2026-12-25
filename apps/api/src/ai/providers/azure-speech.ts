import type { Locale } from '@itla/shared-types';
import { z } from 'zod';
import {
  ProviderError,
  type Speech,
  type SpeechToTextProvider,
  type TextToSpeechProvider,
  type VoiceStyle,
} from '../ai.types';
import { callProvider } from './http';

/**
 * Azure Speech over its REST interface. Chosen because it documents recognition *and* voices for Uzbek (uz-UZ) next to
 * Russian and English. How good the Uzbek result is has not been measured by this project
 * (docs/PHASE_04_VOICE_AI_SPECIFICATION.md).
 */
const LANGUAGE: Record<Locale, string> = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' };
export const AZURE_VOICES: Record<Locale, string> = {
  uz: 'uz-UZ-MadinaNeural',
  ru: 'ru-RU-SvetlanaNeural',
  en: 'en-US-JennyNeural',
};

const RecognitionSchema = z.object({ RecognitionStatus: z.string(), DisplayText: z.string().optional() });

export class AzureSpeechToText implements SpeechToTextProvider {
  readonly id = 'azure:short-audio';

  constructor(
    private readonly region: string,
    private readonly apiKey: string,
  ) {}

  async transcribe(wav: Buffer, locale: Locale): Promise<string> {
    const response = await callProvider(
      'azure stt',
      `https://${this.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${LANGUAGE[locale]}`,
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': this.apiKey,
          'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
          Accept: 'application/json',
        },
        body: new Uint8Array(wav),
      },
      { timeoutMs: 15_000, retries: 1 },
    );
    const parsed = RecognitionSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success || parsed.data.RecognitionStatus === 'Error') {
      throw new ProviderError('invalid-output', 'azure stt: unexpected answer');
    }
    // NoMatch, InitialSilenceTimeout and BabbleTimeout mean that there was nothing to understand.
    return parsed.data.RecognitionStatus === 'Success' ? (parsed.data.DisplayText ?? '').trim() : '';
  }
}

export class AzureTextToSpeech implements TextToSpeechProvider {
  readonly id = 'azure:neural';

  constructor(
    private readonly region: string,
    private readonly apiKey: string,
    private readonly voices = AZURE_VOICES,
  ) {}

  voiceFor(locale: Locale): string {
    return this.voices[locale];
  }

  async synthesize(
    text: string,
    locale: Locale,
    { voiceId, speed = 1 }: VoiceStyle = {},
    signal?: AbortSignal,
  ): Promise<Speech> {
    const words = speed === 1 ? escapeXml(text) : `<prosody rate="${speed}">${escapeXml(text)}</prosody>`;
    const response = await callProvider(
      'azure tts',
      `https://${this.region}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': this.apiKey,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'academy-receptionist',
        },
        body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${LANGUAGE[locale]}"><voice name="${escapeXml(voiceId || this.voices[locale])}">${words}</voice></speak>`,
        ...(signal && { signal }),
      },
      { timeoutMs: 15_000, retries: 2 },
    );
    const audio = Buffer.from(await response.arrayBuffer());
    if (audio.length === 0) throw new ProviderError('invalid-output', 'azure tts: empty audio');
    return { audio, contentType: 'audio/mpeg', timing: null };
  }
}

const XML: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => XML[c]!);
}
