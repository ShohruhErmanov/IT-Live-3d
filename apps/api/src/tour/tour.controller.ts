import { Controller, Get, Param, Query, Req, Res } from '@nestjs/common';
import { LocaleSchema, RoomIdSchema, TOUR_LIMITS, type PublicTour, type RoomId } from '@itla/shared-types';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { RateLimiter } from '../common/rate-limiter';
import { ZodPipe } from '../common/zod.pipe';
import { TourSpeechService } from './tour-speech.service';

const QuerySchema = z.object({ locale: LocaleSchema.default('uz') });
const PartSchema = z.coerce
  .number()
  .int()
  .min(0)
  .max(TOUR_LIMITS.maxParts - 1);

/** The same for everybody and without personal data: needs neither a conversation nor a cookie. */
@Controller('tour')
export class TourController {
  constructor(
    private readonly speech: TourSpeechService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get()
  async tour(): Promise<{ data: PublicTour }> {
    return { data: await this.speech.tour() };
  }

  /** One spoken part. The browser adds the version of the tour to the address, so a changed text gets a new address. */
  @Get(':roomId/speech/:part')
  async part(
    @Param('roomId', new ZodPipe(RoomIdSchema)) roomId: RoomId,
    @Param('part', new ZodPipe(PartSchema)) part: z.output<typeof PartSchema>,
    @Query(new ZodPipe(QuerySchema)) query: z.output<typeof QuerySchema>,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    this.limiter.take('tourSpeechIp', request.ip ?? '');
    const { audio, contentType } = await this.speech.speak(roomId, part, query.locale);
    response
      .status(200)
      .set({ 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400' })
      .send(audio);
  }
}
