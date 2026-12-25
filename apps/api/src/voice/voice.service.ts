import {
  BadGatewayException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SPOKEN_NOTICES, type AssistantAction, type Locale, type NoticeId } from '@itla/shared-types';
import { AI_ADAPTERS, ProviderError, type AiAdapters, type Speech } from '../ai/ai.types';
import { UsageService } from '../ai/usage.service';
import { Database } from '../database/database.service';
import { greetingFor } from '../conversations/phrases';
import { SettingsService } from '../receptionist/settings.service';
import { SpeechService } from './speech.service';

/** Speech in both directions. Recordings and spoken answers to visitors are passed through and never stored. */
@Injectable()
export class VoiceService {
  constructor(
    private readonly db: Database,
    private readonly usage: UsageService,
    private readonly settings: SettingsService,
    private readonly speech: SpeechService,
    @Inject(AI_ADAPTERS) private readonly ai: AiAdapters,
  ) {}

  async transcribe(wav: Buffer, locale: Locale): Promise<string> {
    const provider = this.ai.speechToText;
    if (!provider || !(await this.settings.get()).voiceEnabled) {
      throw new ServiceUnavailableException('Voice is not available');
    }
    try {
      return await this.usage.track('SPEECH_TO_TEXT', provider.id, async () => ({
        value: await provider.transcribe(wav, locale),
        units: wav.length,
      }));
    } catch (error) {
      if (error instanceof ProviderError) throw new BadGatewayException('The speech service did not answer');
      throw error;
    }
  }

  /** Speaks an answer the receptionist really gave; free text would let anybody use the paid voice. */
  async speak(conversationId: string, turnId: string, signal?: AbortSignal): Promise<Speech> {
    const message = await this.db.message.findFirst({
      where: { id: turnId, conversationId, role: 'ASSISTANT' },
    });
    const speech = (message?.actions as AssistantAction[] | undefined)?.find((a) => a.type === 'SPEAK');
    if (!speech) throw new NotFoundException('Answer not found');
    const { text, locale } = speech;
    // The greeting is the same for everybody. Whatever answers a visitor is spoken once and forgotten.
    const isGreeting = text === greetingFor(await this.settings.get(), locale);
    return this.speech.speak(text, locale, isGreeting ? 'approved' : 'private', signal);
  }

  /** Says that something did not work. */
  notice(id: NoticeId, locale: Locale, signal?: AbortSignal): Promise<Speech> {
    return this.speech.speak(SPOKEN_NOTICES[id][locale], locale, 'approved', signal);
  }
}
