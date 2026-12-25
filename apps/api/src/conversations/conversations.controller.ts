import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, Res } from '@nestjs/common';
import {
  ExplainTourStopRequestSchema,
  SendMessageRequestSchema,
  StartConversationRequestSchema,
  UpdateConversationRequestSchema,
  type AssistantTurn,
  type ConversationEvent,
  type ConversationStarted,
  type ExplainTourStopRequest,
  type Locale,
  type SendMessageRequest,
} from '@itla/shared-types';
import type { Request, Response } from 'express';
import { ErrorLogService } from '../admin/error-log.service';
import { toErrorBody } from '../common/all-exceptions.filter';
import { RateLimiter } from '../common/rate-limiter';
import { ZodPipe } from '../common/zod.pipe';
import { VisitorsService } from '../visitors/visitors.service';
import { ConversationsService } from './conversations.service';

@Controller('conversations')
export class ConversationsController {
  constructor(
    private readonly conversations: ConversationsService,
    private readonly visitors: VisitorsService,
    private readonly limiter: RateLimiter,
    private readonly errors: ErrorLogService,
  ) {}

  @Post()
  async start(
    @Body(new ZodPipe(StartConversationRequestSchema)) body: { locale: Locale },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ data: ConversationStarted }> {
    this.limiter.take('conversationStartIp', request.ip ?? '');
    const visitorId = await this.visitors.identifyOrCreate(request, response, body.locale);
    this.limiter.take('conversationStart', visitorId);
    return { data: await this.conversations.start(visitorId, body.locale) };
  }

  @Patch(':id')
  @HttpCode(204)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(UpdateConversationRequestSchema)) body: { locale: Locale },
    @Req() request: Request,
  ): Promise<void> {
    await this.conversations.setLocale(id, await this.visitors.identify(request), body.locale);
  }

  @Post(':id/tour-stops')
  @HttpCode(200)
  async tourStop(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(ExplainTourStopRequestSchema)) { stopId }: ExplainTourStopRequest,
    @Req() request: Request,
  ): Promise<{ data: AssistantTurn }> {
    this.limiter.take('messageIp', request.ip ?? '');
    const visitorId = await this.visitors.identify(request);
    this.limiter.take('message', visitorId);
    return { data: await this.conversations.explainTourStop(id, visitorId, stopId) };
  }

  /**
   * Answers as JSON, or as server-sent events for `Accept: text/event-stream`: what is being done, then the whole
   * checked answer. Text is never sent piece by piece, because it can only be checked once it is complete (ADR-013).
   */
  @Post(':id/messages')
  @HttpCode(200)
  async message(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(SendMessageRequestSchema)) body: SendMessageRequest,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    this.limiter.take('messageIp', request.ip ?? '');
    const visitorId = await this.visitors.identify(request);
    this.limiter.take('message', visitorId);
    this.limiter.take('messageDay', visitorId);

    if (!request.headers.accept?.includes('text/event-stream')) {
      response.json({ data: await this.conversations.answer(id, visitorId, body) });
      return;
    }

    // Who leaves before the answer is there does not need one: the model call is cancelled.
    const left = new AbortController();
    response.on('close', () => left.abort());
    const send = (event: ConversationEvent) => {
      if (!response.headersSent) {
        response.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Accel-Buffering': 'no',
        });
      }
      response.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    try {
      send({ type: 'turn', turn: await this.conversations.answer(id, visitorId, body, send, left.signal) });
    } catch (error) {
      if (left.signal.aborted) return;
      // Before the first event an error is still a normal HTTP response.
      if (!response.headersSent) throw error;
      send({ type: 'error', error: toErrorBody(error, this.errors).body.error });
    }
    response.end();
  }
}
