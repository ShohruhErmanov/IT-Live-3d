import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../auth/password';
import { assertRecording } from '../voice/wav';
import { createToken, hashToken, readCookie } from './cookies';
import { isDatabaseUnavailable } from './database-errors';
import { LIMITS, RateLimiter } from './rate-limiter';

describe('passwords and tokens', () => {
  it('verifies only the right password and salts every hash', async () => {
    const [a, b] = await Promise.all([
      hashPassword('correct horse battery'),
      hashPassword('correct horse battery'),
    ]);
    expect(a).not.toBe(b);
    expect(await verifyPassword('correct horse battery', a)).toBe(true);
    expect(await verifyPassword('correct horse batterz', a)).toBe(false);
    expect(await verifyPassword('', 'not a hash')).toBe(false);
  });

  it('stores only a hash of a token', () => {
    const { token, hash } = createToken();
    expect(hash).toBe(hashToken(token));
    expect(hash).not.toContain(token);
  });

  it('reads the exact cookie', () => {
    expect(readCookie('xitla=1; itla=2; other=3', 'itla')).toBe('2');
    expect(readCookie(undefined, 'itla')).toBeNull();
  });
});

describe('rate limiter', () => {
  it('blocks after the limit and opens again with the next window', () => {
    const limiter = new RateLimiter();
    for (let i = 0; i < LIMITS.login.max; i += 1) limiter.take('login', 'a', 0);
    expect(() => limiter.take('login', 'a', 1)).toThrow(/Too many/);
    expect(() => limiter.take('login', 'b', 1)).not.toThrow();
    expect(() => limiter.take('login', 'a', LIMITS.login.windowMs)).not.toThrow();
  });
});

describe('database errors', () => {
  it('finds a lost connection inside wrapped errors', () => {
    expect(isDatabaseUnavailable({ cause: { code: 'ECONNREFUSED' } })).toBe(true);
    expect(isDatabaseUnavailable({ code: 'P2002' })).toBe(false);
  });
});

function wav(seconds: number, rate = 16_000): Buffer {
  const data = seconds * rate * 2;
  const buffer = Buffer.alloc(44 + data);
  buffer.write('RIFF', 0);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  return buffer;
}

describe('recordings', () => {
  it('accepts what the site records and nothing else', () => {
    expect(() => assertRecording(wav(2))).not.toThrow();
    expect(() => assertRecording(wav(31))).toThrow(/too long/);
    expect(() => assertRecording(wav(1, 48_000))).toThrow(/16 kHz/);
    expect(() => assertRecording(Buffer.from('<html>'.repeat(20)))).toThrow(/WAV/);
    expect(() => assertRecording({})).toThrow(/empty/);
  });
});
