import { Body, Controller, Headers, Post, Req } from '@nestjs/common';
import { ConsultationRequestSchema, EntityIdSchema } from '@itla/shared-types';
import type { Request } from 'express';
import { z } from 'zod';
import { RateLimiter } from '../common/rate-limiter';
import { ZodPipe } from '../common/zod.pipe';
import { VisitorsService } from '../visitors/visitors.service';
import { LeadsService } from './leads.service';

@Controller('leads')
export class LeadsController {
  constructor(
    private readonly leads: LeadsService,
    private readonly visitors: VisitorsService,
    private readonly limiter: RateLimiter,
  ) {}

  @Post()
  async create(
    @Headers('idempotency-key') key: string,
    @Body(new ZodPipe(ConsultationRequestSchema)) body: z.output<typeof ConsultationRequestSchema>,
    @Req() request: Request,
  ): Promise<{ data: { requestId: string; status: 'received' } }> {
    this.limiter.take('leadIp', request.ip ?? '');
    const visitorId = await this.visitors.identify(request);
    this.limiter.take('lead', visitorId);
    const idempotencyKey = new ZodPipe(EntityIdSchema).transform(key);
    return {
      data: { requestId: await this.leads.create(visitorId, idempotencyKey, body), status: 'received' },
    };
  }
}
