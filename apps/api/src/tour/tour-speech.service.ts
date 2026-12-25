import { createHash } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { Locale, PublicTour, RoomId } from '@itla/shared-types';
import type { Speech } from '../ai/ai.types';
import { SettingsService } from '../receptionist/settings.service';
import { SpeechService } from '../voice/speech.service';
import { RoomsService } from './rooms.service';

/**
 * The tour and its voice. Only texts of the tour can be spoken: the address names a room and a part, never a text, so nobody can
 * use the paid voice for something else.
 */
@Injectable()
export class TourSpeechService {
  constructor(
    private readonly rooms: RoomsService,
    private readonly settings: SettingsService,
    private readonly speech: SpeechService,
  ) {}

  async tour(): Promise<PublicTour> {
    const [rooms, stops, settings] = await Promise.all([
      this.rooms.texts(),
      this.rooms.stops(),
      this.settings.get(),
    ]);
    const voice = settings.tourSpeech === 'text' ? null : await this.speech.voiceKey(settings);
    return {
      version: createHash('sha256')
        .update(JSON.stringify([rooms, stops, voice]))
        .digest('hex')
        .slice(0, 12),
      voice: voice !== null,
      speech: settings.tourSpeech,
      subtitles: settings.subtitles,
      defaultLocale: settings.defaultLocale,
      locales: settings.locales,
      rooms,
      stops,
    };
  }

  async speak(roomId: RoomId, index: number, locale: Locale, signal?: AbortSignal): Promise<Speech> {
    if ((await this.settings.get()).tourSpeech === 'text')
      throw new ServiceUnavailableException('Voice is not available');
    const text = (await this.rooms.part(roomId, index))[locale];
    return this.speech.speak(text, locale, 'approved', signal);
  }
}
