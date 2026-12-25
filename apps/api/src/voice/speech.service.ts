import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BadGatewayException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { SpeechSchema, type Locale, type ReceptionistSettings } from '@itla/shared-types';
import { AI_ADAPTERS, ProviderError, type AiAdapters, type Speech } from '../ai/ai.types';
import { UsageService } from '../ai/usage.service';
import { ENV, type ApiEnv } from '../config/env';
import { SettingsService, voiceStyle } from '../receptionist/settings.service';
import { speakable } from './speakable';

/** Three languages of the whole tour are about 110 files; the rest are older versions of the texts. */
const MAX_FILES = 600;
const DAY_MS = 86_400_000;
/** Raise it when the same text and settings have to sound different, e.g. after a change in `speakable`. */
const FORMAT = 1;

interface Making {
  speech: Promise<Speech>;
  listeners: number;
  stop: AbortController;
}

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/**
 * The only way to a voice: prepares the text, asks the provider and shares what is being made. Visitors who want the same sentence
 * at the same moment wait for one request; nobody is charged twice.
 */
@Injectable()
export class SpeechService {
  private readonly logger = new Logger(SpeechService.name);
  private readonly making = new Map<string, Making>();

  constructor(
    private readonly settings: SettingsService,
    private readonly usage: UsageService,
    @Inject(AI_ADAPTERS) private readonly ai: AiAdapters,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  /** Everything that changes how the voice sounds; null = there is no voice. */
  async voiceKey(settings: ReceptionistSettings): Promise<string | null> {
    const provider = this.ai.textToSpeech;
    if (!provider || !settings.enabled || !settings.voiceEnabled) return null;
    const voices = settings.locales.map((locale) => provider.voiceFor(locale));
    const edition = await this.settings.speechEdition();
    return hash([FORMAT, provider.id, voices, voiceStyle(settings), settings.pronunciations, edition]);
  }

  /**
   * @param kind `approved`: the same for everybody and without anything personal, so it is kept as a file. `private`: an answer
   *   to a visitor, which is never stored.
   * @param signal the listener has left
   */
  async speak(
    text: string,
    locale: Locale,
    kind: 'approved' | 'private',
    signal?: AbortSignal,
  ): Promise<Speech> {
    const settings = await this.settings.get();
    const voice = await this.voiceKey(settings);
    const provider = this.ai.textToSpeech;
    if (!voice || !provider) throw new ServiceUnavailableException('Voice is not available');
    const spoken = speakable(text, locale, settings.pronunciations);
    const style = voiceStyle(settings);
    const key = hash([voice, provider.voiceFor(locale), locale, spoken]);

    const days = kind === 'approved' ? settings.speechCacheDays : 0;
    const kept = days > 0 ? await this.read(key, days) : null;
    if (kept) return kept;

    let making = this.making.get(key);
    if (!making) {
      const stop = new AbortController();
      const id = provider.idFor?.(style) ?? provider.id;
      const speech = this.usage
        .track('TEXT_TO_SPEECH', id, async () => ({
          value: await provider.synthesize(spoken, locale, style, stop.signal),
          units: spoken.length,
        }))
        .finally(() => this.forget(key, stop));
      making = { speech, listeners: 0, stop };
      this.making.set(key, making);
      // The file is written before anybody gets an answer, so that the next request finds it.
      if (days > 0) {
        making.speech = speech.then(async (made) => {
          await this.keep(key, made);
          return made;
        });
      }
      // Everybody may have left by the time it fails.
      making.speech.catch(() => undefined);
    }
    return this.listen(key, making, signal);
  }

  /** Ends the request to the provider when the last one who waited for it has left. */
  private async listen(key: string, making: Making, signal?: AbortSignal): Promise<Speech> {
    making.listeners += 1;
    let leave!: () => void;
    const left = new Promise<never>((_, reject) => {
      leave = () => {
        making.listeners -= 1;
        if (making.listeners === 0) {
          this.forget(key, making.stop);
          making.stop.abort();
        }
        reject(new DOMException('The listener has left', 'AbortError'));
      };
    });
    if (signal?.aborted) leave();
    signal?.addEventListener('abort', leave, { once: true });
    try {
      return await Promise.race([making.speech, left]);
    } catch (error) {
      if (error instanceof ProviderError) throw new BadGatewayException('The speech service did not answer');
      throw error;
    } finally {
      signal?.removeEventListener('abort', leave);
    }
  }

  private forget(key: string, { signal }: AbortController): void {
    // Somebody else may have asked for the same sentence again since.
    if (this.making.get(key)?.stop.signal === signal) this.making.delete(key);
  }

  // ---- Files -----------------------------------------------------------------------------------------------------------

  private file = (key: string) => join(this.env.SPEECH_CACHE_DIR, `${key}.json`);

  private async read(key: string, days: number): Promise<Speech | null> {
    try {
      const file = this.file(key);
      if (Date.now() - (await stat(file)).mtimeMs > days * DAY_MS) return null;
      const { audio, contentType, timing } = SpeechSchema.parse(JSON.parse(await readFile(file, 'utf8')));
      return { audio: Buffer.from(audio, 'base64'), contentType, timing };
    } catch {
      return null;
    }
  }

  /** A full disk or a read-only folder costs money, but not the voice. */
  private async keep(key: string, speech: Speech): Promise<void> {
    try {
      await mkdir(this.env.SPEECH_CACHE_DIR, { recursive: true });
      // Written beside and then renamed: nobody ever reads half a file.
      const part = join(this.env.SPEECH_CACHE_DIR, `${key}.${randomUUID()}.part`);
      await writeFile(part, JSON.stringify(toJson(speech)));
      await rename(part, this.file(key));
      await this.cleanUp();
    } catch (error) {
      this.logger.warn(`Speech could not be kept: ${error instanceof Error ? error.message : 'unknown'}`);
    }
  }

  /** Deletes what is older than the academy wants to keep it, and the oldest files above the limit. */
  async cleanUp(): Promise<void> {
    const folder = this.env.SPEECH_CACHE_DIR;
    const { speechCacheDays } = await this.settings.get();
    const names = await readdir(folder).catch(() => []);
    const files = await Promise.all(
      names
        .filter((name) => /\.(?:json|mp3|part)$/.test(name))
        .map(async (name) => {
          const path = join(folder, name);
          return { path, at: (await stat(path).catch(() => null))?.mtimeMs ?? Infinity };
        }),
    );
    files.sort((a, b) => b.at - a.at);
    const oldest = Date.now() - speechCacheDays * DAY_MS;
    const old = files.filter(({ at }, i) => i >= MAX_FILES || at < oldest);
    await Promise.all(old.map(({ path }) => unlink(path).catch(() => undefined)));
  }
}

export const toJson = ({ audio, contentType, timing }: Speech) => ({
  contentType,
  audio: audio.toString('base64'),
  timing,
});
