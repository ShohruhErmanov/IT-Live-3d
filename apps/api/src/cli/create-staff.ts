import 'reflect-metadata';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { LoginRequestSchema, STAFF_ROLES, StaffRoleSchema } from '@itla/shared-types';
import { hashPassword, MIN_PASSWORD_LENGTH } from '../auth/password';
import { loadEnv } from '../config/env';
import { loadEnvFile } from '../config/load-env-file';
import { Database } from '../database/database.service';

/** Creates a staff account, or sets a new password for one. The password is typed here and never shown or logged. */
async function main(): Promise<void> {
  if (!process.stdin.isTTY)
    throw new Error('Run this in a terminal: the password has to be typed by a person.');
  loadEnvFile();
  const db = new Database(loadEnv());

  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!hidden) process.stdout.write(chunk as Buffer);
      done();
    },
  });
  const terminal = createInterface({ input: process.stdin, output, terminal: true });
  const askHidden = async (question: string) => {
    process.stdout.write(question);
    hidden = true;
    const answer = await terminal.question('');
    hidden = false;
    process.stdout.write('\n');
    return answer;
  };

  try {
    const email = LoginRequestSchema.shape.email.parse((await terminal.question('E-mail: ')).trim());
    const displayName = (await terminal.question('Name: ')).trim();
    if (!displayName) throw new Error('A name is needed.');
    const role = StaffRoleSchema.parse(
      (await terminal.question(`Role (${STAFF_ROLES.join(', ')}) [OWNER]: `)).trim().toUpperCase() || 'OWNER',
    );
    const password = await askHidden(`Password (at least ${MIN_PASSWORD_LENGTH} characters, not shown): `);
    if (password.length < MIN_PASSWORD_LENGTH) throw new Error('The password is too short.');
    if ((await askHidden('Password again: ')) !== password) throw new Error('The passwords are different.');

    const data = { displayName, role, passwordHash: await hashPassword(password), isActive: true };
    const user = await db.user.upsert({ where: { email }, create: { email, ...data }, update: data });
    // A new password ends all existing logins of the account.
    await db.staffSession.deleteMany({ where: { userId: user.id } });
    await db.auditLog.create({
      data: { action: 'staff.set', entityType: 'user', entityId: user.id, metadata: { role } },
    });
    process.stdout.write(`Saved: ${role}. You can log in to the admin app now.\n`);
  } finally {
    terminal.close();
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
