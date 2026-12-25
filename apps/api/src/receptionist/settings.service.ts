import { Inject, Injectable } from '@nestjs/common';
import type {
  AssistantMode,
  ProviderStatus,
  ReceptionistConfig,
  ReceptionistSettings,
} from '@itla/shared-types';
import { AI_ADAPTERS, type AiAdapters, type VoiceStyle } from '../ai/ai.types';
import { providerChoice } from '../ai/create-adapters';
import { UsageService } from '../ai/usage.service';
import { ENV, type ApiEnv } from '../config/env';
import { Database } from '../database/database.service';
import { Prisma } from '../generated/prisma/client';
import { CONSENT_VERSION, consentText } from './consent';

export const voiceStyle = (settings: ReceptionistSettings): VoiceStyle => ({
  voiceId: settings.voiceId,
  speed: settings.voiceSpeed,
  // Standards of the provider are not sent.
  ...(settings.voiceModel && { model: settings.voiceModel }),
  ...(settings.voiceStability !== 0.5 && { stability: settings.voiceStability }),
  ...(settings.voiceSimilarity !== 0.75 && { similarity: settings.voiceSimilarity }),
  ...(settings.voiceStyle !== 0 && { style: settings.voiceStyle }),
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
    const { id: _id, updatedAt: _updatedAt, speechEdition: _edition, ...rest } = await this.row();
    // Only `update` writes the row, after the schema has checked it.
    return rest as ReceptionistSettings;
  }

  async update(settings: ReceptionistSettings): Promise<ReceptionistSettings> {
    const data = { ...settings, greeting: settings.greeting ?? Prisma.DbNull };
    await this.db.receptionistSettings.upsert({ where: { id: 1 }, create: data, update: data });
    return settings;
  }

  /** Part of the key of finished speech. */
  async speechEdition(): Promise<number> {
    return (await this.row()).speechEdition;
  }

  /** Voices do not say a sentence the same way twice. After this every sentence is spoken anew, the old files expire. */
  async renewSpeech(): Promise<void> {
    await this.row();
    await this.db.receptionistSettings.update({
      where: { id: 1 },
      data: { speechEdition: { increment: 1 } },
    });
  }

  private async row() {
    const table = this.db.receptionistSettings;
    const row = await table.findUnique({ where: { id: 1 } });
    if (row) return row;
    // Several requests can be the first ones; an upsert would let all but one of them fail.
    await table.createMany({ data: [{ id: 1 }], skipDuplicates: true });
    return table.findUniqueOrThrow({ where: { id: 1 } });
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

  providers(settings: ReceptionistSettings): ProviderStatus[] {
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
      // The model chosen by the staff, not the one in the environment.
      status(
        'text-to-speech',
        textToSpeech && { id: textToSpeech.idFor?.(voiceStyle(settings)) ?? textToSpeech.id },
      ),
    ];
  }
}
