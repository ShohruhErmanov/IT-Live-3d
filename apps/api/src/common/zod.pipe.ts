import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

/** Checks a body, query or path value against a schema of `@itla/shared-types`. Unknown fields are rejected there. */
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const parsed = this.schema.safeParse(value);
    if (parsed.success) return parsed.data;
    throw new BadRequestException({
      message: 'The request is not valid',
      details: parsed.error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), issue: i.message })),
    });
  }
}
