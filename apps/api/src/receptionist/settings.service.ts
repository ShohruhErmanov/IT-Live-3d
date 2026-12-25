import { Inject, Injectable } from '@nestjs/common';
import type {
  AssistantMode,
  Locale,
  ProviderStatus,
  ReceptionistConfig,
  ReceptionistSettings,
} from '@itla/shared-types';
import { AI_ADAPTERS, type AiAdapters, type VoiceStyle } from '../ai/ai.types';
import { providerChoice } from '../ai/create-adapters';
import { UsageService } from '../ai/usage.service';
import { ENV, type ApiEnv } from '../config/env';
import { Database } from '../database/database.service';
import { CONSENT_VERSION, consentText } from './consent';

export const voiceStyle = (settings: ReceptionistSettings): VoiceStyle => ({
  voiceId: settings.voiceId,
  speed: settings.voiceSpeed,
  // The middle is the standard of the provider.
  ...(settings.voiceStability !== 0.5 && { stability: settings.voiceStability }),
});

@Injectable()
export class SettingsService {
  constructor(
    private readonly db: Database,
    private readonly usage: UsageService,
    @Inject(AI_ADAPTERS) private readonly ai: AiAdapters,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  async get(): Promise<ReceptionistSettings> {
    const table = this.db.receptionistSettings;
    let row = await table.findUnique({ where: { id: 1 } });
    if (!row) {
      // Several requests can be the first ones; an upsert would let all but one of them fail.
      await table.createMany({ data: [{ id: 1 }], skipDuplicates: true });
      row = await table.findUniqueOrThrow({ where: { id: 1 } });
    }
    const { id: _id, updatedAt: _updatedAt, locales, ...rest } = row;
    return {
      ...rest,
      locales: locales as Locale[],
      defaultLocale: rest.defaultLocale as Locale,
      voiceStability: rest.voiceStability as ReceptionistSettings['voiceStability'],
    };
  }

  async update(settings: ReceptionistSettings): Promise<ReceptionistSettings> {
    await this.db.receptionistSettings.upsert({ where: { id: 1 }, create: settings, update: settings });
    return settings;
  }

  /** `ai` only while a model is configured, switched on and below the daily limit. */
  async mode(settings: ReceptionistSettings): Promise<AssistantMode> {
    if (!this.ai.llm || !settings.aiEnabled) return 'guided';
    return (await this.usage.aiTurnsToday()) < settings.dailyAiTurns ? 'ai' : 'guided';
  }

  /** What a browser may know: no provider names and no instructions. */
  async publicConfig(): Promise<ReceptionistConfig> {
    const settings = await this.get();
    return {
      enabled: settings.enabled,
      mode: await this.mode(settings),
      locales: settings.locales,
      voice: {
        input: settings.voiceEnabled && this.ai.speechToText !== null,
        output: settings.voiceEnabled && this.ai.textToSpeech !== null,
      },
      consent: { version: CONSENT_VERSION, text: consentText(this.env.RETENTION_LEAD_DAYS) },
    };
  }

  providers(): ProviderStatus[] {
    const { llm, embedding, speechToText, textToSpeech } = this.ai;
    const status = (kind: ProviderStatus['kind'], adapter: { id: string } | null): ProviderStatus => ({
      kind,
      ...providerChoice(this.env, kind),
      id: adapter?.id ?? null,
      configured: adapter !== null,
    });
    return [
      status('llm', llm),
      status('embedding', embedding),
      status('speech-to-text', speechToText),
      status('text-to-speech', textToSpeech),
    ];
  }
}
