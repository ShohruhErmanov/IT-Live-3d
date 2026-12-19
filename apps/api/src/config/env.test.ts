import { describe, expect, it } from 'vitest';
import { loadEnv } from './env';

describe('loadEnv', () => {
  it('applies safe defaults for local development', () => {
    const env = loadEnv({});
    expect(env.API_PORT).toBe(4000);
    expect(env.API_HOST).toBe('127.0.0.1');
    expect(env.API_CORS_ORIGINS).toEqual(['http://localhost:5180', 'http://localhost:5181']);
  });

  it('rejects an invalid port', () => {
    expect(() => loadEnv({ API_PORT: 'abc' })).toThrow(/API_PORT/);
  });

  it('rejects localhost CORS origins in production', () => {
    expect(() => loadEnv({ NODE_ENV: 'production', API_CORS_ORIGINS: 'http://localhost:5180' })).toThrow(
      /production/,
    );
  });

  it('rejects malformed CORS origins', () => {
    expect(() => loadEnv({ API_CORS_ORIGINS: 'not a url' })).toThrow(/API_CORS_ORIGINS/);
  });
});
