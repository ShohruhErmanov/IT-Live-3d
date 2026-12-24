import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { StaffProfile } from '@itla/shared-types';
import { createToken, hashToken } from '../common/cookies';
import { ENV, type ApiEnv } from '../config/env';
import { Database } from '../database/database.service';
import { hashPassword, verifyPassword } from './password';

@Injectable()
export class AuthService {
  /** Compared with when the e-mail is unknown, so that the time of the answer does not tell which accounts exist. */
  private readonly decoy = hashPassword('no account has this password');

  constructor(
    private readonly db: Database,
    @Inject(ENV) private readonly env: ApiEnv,
  ) {}

  async login(
    email: string,
    password: string,
  ): Promise<{ token: string; expiresAt: Date; profile: StaffProfile }> {
    const user = await this.db.user.findUnique({ where: { email } });
    const valid = await verifyPassword(password, user?.passwordHash ?? (await this.decoy));
    if (!user || !valid || !user.isActive) throw new UnauthorizedException('E-mail or password is wrong');
    const { token, hash } = createToken();
    const expiresAt = new Date(Date.now() + this.env.AUTH_SESSION_TTL_HOURS * 3_600_000);
    await this.db.$transaction([
      this.db.staffSession.create({ data: { userId: user.id, tokenHash: hash, expiresAt } }),
      this.db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
      this.db.auditLog.create({
        data: { actorId: user.id, action: 'staff.login', entityType: 'user', entityId: user.id },
      }),
    ]);
    return { token, expiresAt, profile: { id: user.id, displayName: user.displayName, role: user.role } };
  }

  /** Reads role and state from the database every time: a blocked account is out at once. */
  async authenticate(token: string | null): Promise<StaffProfile> {
    const session =
      token &&
      (await this.db.staffSession.findFirst({
        where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() }, user: { isActive: true } },
        include: { user: true },
      }));
    if (!session) throw new UnauthorizedException('Please log in');
    const { id, displayName, role } = session.user;
    return { id, displayName, role };
  }

  async logout(token: string | null): Promise<void> {
    if (token) await this.db.staffSession.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
}
