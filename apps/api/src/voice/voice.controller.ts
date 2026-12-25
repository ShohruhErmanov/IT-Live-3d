import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post, Req, Res } from '@nestjs/common';
import type { Locale } from '@itla/shared-types';
import type { Request, Response } from 'express';
import { RateLimiter } from '../common/rate-limiter';
import { ConversationsService } from '../conversations/conversations.service';
import { VisitorsService } from '../visitors/visitors.service';
import { sendSpeech } from './send-speech';
import { VoiceService } from './voice.service';
import { assertRecording } from './wav';

@Controller('conversations/:id')
export class VoiceController {
  constructor(
    private readonly voice: VoiceService,
    private readonly conversations: ConversationsService,
    private readonly visitors: VisitorsService,
    private readonly limiter: RateLimiter,
  ) {}

  /** Body: `audio/wav`. Returns the text for the visitor to check; it is sent as a message only by the visitor. */
  @Post('transcriptions')
  @HttpCode(200)
  async transcribe(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<{ data: { text: string } }> {
    const locale = await this.authorize(id, request, 'audio');
    assertRecording(body);
    return { data: { text: await this.voice.transcribe(body, locale) } };
  }

  @Post('messages/:turnId/speech')
  async speech(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('turnId', ParseUUIDPipe) turnId: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    await this.authorize(id, request, 'speech');
    await sendSpeech(request, response, 'no-store', (left) => this.voice.speak(id, turnId, left));
  }

  private async authorize(
    conversationId: string,
    request: Request,
    limit: 'audio' | 'speech',
  ): Promise<Locale> {
    this.limiter.take(`${limit}Ip`, request.ip ?? '');
    const visitorId = await this.visitors.identify(request);
    this.limiter.take(limit, visitorId);
    return (await this.conversations.find(conversationId, visitorId)).locale as Locale;
  }
}
