import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { LoginRequestSchema, type StaffProfile } from '@itla/shared-types';
import type { CookieOptions, Request, Response } from 'express';
import { hashToken, readCookie } from '../common/cookies';
import { RateLimiter } from '../common/rate-limiter';
import { ZodPipe } from '../common/zod.pipe';
import { ENV, type ApiEnv } from '../config/env';
import { AuthService } from './auth.service';
import { assertOwnOrigin, STAFF_COOKIE } from './staff.guard';

@Controller('admin/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly limiter: RateLimiter,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodPipe(LoginRequestSchema)) body: { email: string; password: string },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ data: StaffProfile }> {
    assertOwnOrigin(request, this.env);
    const account = hashToken(body.email);
    this.limiter.take('loginIp', request.ip ?? '');
    this.limiter.take('login', account);
    const { token, expiresAt, profile } = await this.auth.login(body.email, body.password);
    this.limiter.clear('login', account);
    response.cookie(STAFF_COOKIE, token, { ...this.cookie(), expires: expiresAt });
    return { data: profile };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    assertOwnOrigin(request, this.env);
    await this.auth.logout(readCookie(request.headers.cookie, STAFF_COOKIE));
    response.clearCookie(STAFF_COOKIE, this.cookie());
  }

  @Get('me')
  async me(@Req() request: Request): Promise<{ data: StaffProfile }> {
    return { data: await this.auth.authenticate(readCookie(request.headers.cookie, STAFF_COOKIE)) };
  }

  private cookie(): CookieOptions {
    return { httpOnly: true, sameSite: 'strict', secure: this.env.NODE_ENV === 'production', path: '/api' };
  }
}
