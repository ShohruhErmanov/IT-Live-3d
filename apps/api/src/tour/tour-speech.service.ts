import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BadGatewayException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import type { Locale, PublicTour, RoomId } from '@itla/shared-types';
import { AI_ADAPTERS, ProviderError, type AiAdapters } from '../ai/ai.types';
import { UsageService } from '../ai/usage.service';
import { ENV, type ApiEnv } from '../config/env';
import { SettingsService, voiceStyle } from '../receptionist/settings.service';
import { RoomsService } from './rooms.service';

export interface Speech {
  audio: Buffer;
  contentType: string;
}

/** Three languages of the whole tour are about 110 files; the rest are older versions of the texts. */
const MAX_FILES = 600;
/** Both providers are asked for this format. */
const CONTENT_TYPE = 'audio/mpeg';

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/**
 * Speaks the explanations of the tour. They are the same for every visitor and contain nothing personal, so each sentence
 * is made once and then served from a file. Only texts of the tour can be spoken: the address names a room and a part,
 * never a text, so nobody can use the paid voice for something else.
 */
@Injectable()
export class TourSpeechService {
  private readonly logger = new Logger(TourSpeechService.name);
  /** Speech that is being made: visitors who arrive meanwhile wait for the same one. */
  private readonly making = new Map<string, Promise<Speech>>();

  constructor(
    private readonly rooms: RoomsService,
    private readonly settings: SettingsService,
    private readonly usage: UsageService,
    @Inject(AI_ADAPTERS) private readonly ai: AiAdapters,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  async tour(): Promise<PublicTour> {
    const [rooms, stops, settings] = await Promise.all([
      this.rooms.texts(),
      this.rooms.stops(),
      this.settings.get(),
    ]);
    const provider = settings.enabled && settings.voiceEnabled ? this.ai.textToSpeech : null;
    const voices = provider && settings.locales.map((locale) => provider.voiceFor(locale));
    return {
      version: hash([rooms, stops, provider?.id, voices, voiceStyle(settings)]).slice(0, 12),
      voice: provider !== null,
      defaultLocale: settings.defaultLocale,
      locales: settings.locales,
      rooms,
      stops,
    };
  }

  async speak(roomId: RoomId, index: number, locale: Locale): Promise<Speech> {
    const settings = await this.settings.get();
    const provider = this.ai.textToSpeech;
    if (!provider || !settings.enabled || !settings.voiceEnabled) {
      throw new ServiceUnavailableException('Voice is not available');
    }
    const text = (await this.rooms.part(roomId, index))[locale];
    const style = voiceStyle(settings);
    const file = join(
      this.env.SPEECH_CACHE_DIR,
      `${hash([provider.id, style.voiceId || provider.voiceFor(locale), style.speed, style.stability, locale, text])}.mp3`,
    );
    const kept = await readFile(file).catch(() => null);
    if (kept) return { audio: kept, contentType: CONTENT_TYPE };

    let speech = this.making.get(file);
    if (!speech) {
      speech = this.usage
        .track('TEXT_TO_SPEECH', provider.id, async () => ({
          value: await provider.synthesize(text, locale, style),
          units: text.length,
        }))
        .then(async (made) => {
          await this.keep(file, made.audio);
          return made;
        })
        .finally(() => this.making.delete(file));
      this.making.set(file, speech);
    }
    try {
      return await speech;
    } catch (error) {
      if (error instanceof ProviderError) throw new BadGatewayException('The speech service did not answer');
      throw error;
    }
  }

  /** A full disk or a read-only folder costs money, but not the voice. */
  private async keep(file: string, audio: Buffer): Promise<void> {
    const folder = this.env.SPEECH_CACHE_DIR;
    try {
      await mkdir(folder, { recursive: true });
      // Written beside and then renamed: nobody ever reads half a file.
      const part = `${file}.${randomUUID()}.part`;
      await writeFile(part, audio);
      await rename(part, file);
      const files = (await readdir(folder)).filter((name) => name.endsWith('.mp3'));
      if (files.length <= MAX_FILES) return;
      const aged = await Promise.all(
        files.map(async (name) => ({
          path: join(folder, name),
          at: (await stat(join(folder, name))).mtimeMs,
        })),
      );
      aged.sort((a, b) => a.at - b.at);
      await Promise.all(aged.slice(0, files.length - MAX_FILES).map(({ path }) => unlink(path)));
    } catch (error) {
      this.logger.warn(`Speech could not be kept: ${error instanceof Error ? error.message : 'unknown'}`);
    }
  }
}
