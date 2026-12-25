import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import { LocaleSchema, NoticeIdSchema, type NoticeId, type ReceptionistConfig } from '@itla/shared-types';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { RateLimiter } from '../common/rate-limiter';
import { ZodPipe } from '../common/zod.pipe';
import { sendSpeech } from '../voice/send-speech';
import { VoiceService } from '../voice/voice.service';
import { SettingsService } from './settings.service';

const QuerySchema = z.object({ locale: LocaleSchema });

@Controller('receptionist')
export class ReceptionistController {
  constructor(
    private readonly settings: SettingsService,
    private readonly voice: VoiceService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get('config')
  async config(): Promise<{ data: ReceptionistConfig }> {
    return { data: await this.settings.publicConfig() };
  }

  /** One of a few fixed sentences, for the moment in which something did not work. */
  @Get('notices/:notice/speech')
  async notice(
    @Param('notice', new ZodPipe(NoticeIdSchema)) notice: NoticeId,
    @Query(new ZodPipe(QuerySchema)) query: z.output<typeof QuerySchema>,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    this.limiter.take('tourSpeechIp', request.ip ?? '');
    await sendSpeech(request, response, 'public, max-age=3600', (left) =>
      this.voice.notice(notice, query.locale, left),
    );
  }
}
