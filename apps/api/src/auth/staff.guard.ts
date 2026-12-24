import {
  createParamDecorator,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasPermission, type Permission, type StaffProfile } from '@itla/shared-types';
import type { Request } from 'express';
import { readCookie } from '../common/cookies';
import { ENV, type ApiEnv } from '../config/env';
import { AuthService } from './auth.service';

export const STAFF_COOKIE = 'itla_staff';
const PERMISSION = 'staff-permission';
type StaffRequest = Request & { staff?: StaffProfile };

/** The permission a staff route needs. A route without it is closed to everybody. */
export const Allow = (permission: Permission) => SetMetadata(PERMISSION, permission);

export const Staff = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<StaffRequest>().staff,
);

/** Changes are only accepted from pages of the project itself, in addition to the SameSite cookie. */
export function assertOwnOrigin(request: Request, env: ApiEnv): void {
  if (request.method === 'GET') return;
  if (!env.API_CORS_ORIGINS.includes(request.headers.origin ?? ''))
    throw new ForbiddenException('Unknown origin');
}

@Injectable()
export class StaffGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<StaffRequest>();
    assertOwnOrigin(request, this.env);
    request.staff = await this.auth.authenticate(readCookie(request.headers.cookie, STAFF_COOKIE));
    const permission = this.reflector.get<Permission | undefined>(PERMISSION, context.getHandler());
    if (!permission || !hasPermission(request.staff.role, permission)) {
      throw new ForbiddenException('Your role does not allow this');
    }
    return true;
  }
}
