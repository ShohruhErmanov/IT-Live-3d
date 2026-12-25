import {
  BadGatewayException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { AssistantAction, Locale } from '@itla/shared-types';
import { AI_ADAPTERS, ProviderError, type AiAdapters } from '../ai/ai.types';
import { UsageService } from '../ai/usage.service';
import { Database } from '../database/database.service';
import { SettingsService, voiceStyle } from '../receptionist/settings.service';

/** Speech in both directions. Recordings and spoken answers are passed through and never stored. */
@Injectable()
export class VoiceService {
  constructor(
    private readonly db: Database,
    private readonly usage: UsageService,
    private readonly settings: SettingsService,
    @Inject(AI_ADAPTERS) private readonly ai: AiAdapters,
  ) {}

  async transcribe(wav: Buffer, locale: Locale): Promise<string> {
    const provider = await this.enabled(this.ai.speechToText);
    return this.run(() =>
      this.usage.track('SPEECH_TO_TEXT', provider.id, async () => ({
        value: await provider.transcribe(wav, locale),
        units: wav.length,
      })),
    );
  }

  /** Speaks an answer the receptionist really gave; free text would let anybody use the paid voice. */
  async speak(conversationId: string, turnId: string): Promise<{ audio: Buffer; contentType: string }> {
    const provider = await this.enabled(this.ai.textToSpeech);
    const message = await this.db.message.findFirst({
      where: { id: turnId, conversationId, role: 'ASSISTANT' },
    });
    const speech = (message?.actions as AssistantAction[] | undefined)?.find((a) => a.type === 'SPEAK');
    if (!speech) throw new NotFoundException('Answer not found');
    const text = speech.text.replace(/^• /gm, '');
    const style = voiceStyle(await this.settings.get());
    return this.run(() =>
      this.usage.track('TEXT_TO_SPEECH', provider.id, async () => ({
        value: await provider.synthesize(text, speech.locale, style),
        units: text.length,
      })),
    );
  }

  private async enabled<T>(provider: T | null): Promise<T> {
    if (!provider || !(await this.settings.get()).voiceEnabled) {
      throw new ServiceUnavailableException('Voice is not available');
    }
    return provider;
  }

  private async run<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ProviderError) throw new BadGatewayException('The speech service did not answer');
      throw error;
    }
  }
}
