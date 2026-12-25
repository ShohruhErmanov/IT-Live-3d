import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { ProviderCheck, ProviderStatus } from '@itla/shared-types';
import { AI_ADAPTERS, ProviderError, type AiAdapters } from './ai.types';
import { SettingsService, voiceStyle } from '../receptionist/settings.service';
import { UsageService } from './usage.service';

/** One second of silence, 16 kHz mono: enough to see whether the service accepts the key and the format. */
function silence(): Buffer {
  const samples = 16_000;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16_000, 24);
  wav.writeUInt32LE(32_000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  return wav;
}

const OK_SCHEMA = {
  type: 'object',
  properties: { ok: { type: 'boolean' } },
  required: ['ok'],
  additionalProperties: false,
};

/** One small real call to a provider. It says that the connection works, not how good the answers are. */
@Injectable()
export class ProviderCheckService {
  constructor(
    private readonly usage: UsageService,
    private readonly settings: SettingsService,
    @Inject(AI_ADAPTERS) private readonly ai: AiAdapters,
  ) {}

  async check(kind: ProviderStatus['kind']): Promise<ProviderCheck> {
    const start = performance.now();
    try {
      await this.call(kind);
      return { ok: true, ms: Math.round(performance.now() - start) };
    } catch (error) {
      if (error instanceof ProviderError) return { ok: false, reason: error.reason };
      throw error;
    }
  }

  private async call(kind: ProviderStatus['kind']): Promise<unknown> {
    const { llm, embedding, speechToText, textToSpeech } = this.ai;
    if (kind === 'llm' && llm) {
      return this.usage.track('LLM', llm.id, async () => {
        const request = { system: 'Answer with JSON only.', history: [], prompt: 'Set ok to true.' };
        const { output, usage } = await llm.generate({ ...request, schema: OK_SCHEMA });
        return { value: output, ...usage };
      });
    }
    if (kind === 'embedding' && embedding) {
      return this.usage.track('EMBEDDING', embedding.id, async () => {
        const { vectors, tokens } = await embedding.embed(['IT LIVE'], 'query');
        return { value: vectors, inputTokens: tokens };
      });
    }
    if (kind === 'speech-to-text' && speechToText) {
      const wav = silence();
      return this.usage.track('SPEECH_TO_TEXT', speechToText.id, async () => ({
        value: await speechToText.transcribe(wav, 'uz'),
        units: wav.length,
      }));
    }
    if (kind === 'text-to-speech' && textToSpeech) {
      const text = 'Salom';
      const style = voiceStyle(await this.settings.get());
      return this.usage.track('TEXT_TO_SPEECH', textToSpeech.idFor?.(style) ?? textToSpeech.id, async () => ({
        value: await textToSpeech.synthesize(text, 'uz', style),
        units: text.length,
      }));
    }
    throw new ServiceUnavailableException('This provider is not set up');
  }
}
