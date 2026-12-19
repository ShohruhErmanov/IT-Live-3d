import { describe, expect, it } from 'vitest';
import { HealthResponseSchema } from '@itla/shared-types';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('returns a response that satisfies the shared contract', () => {
    const body = new HealthController().getHealth();
    expect(HealthResponseSchema.safeParse(body).success).toBe(true);
  });
});
